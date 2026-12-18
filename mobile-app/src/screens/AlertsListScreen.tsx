/**
 * AlertsListScreen - Gestion alerts
 * Filtres : active/résolues, sévérité (info/warning/critical)
 * Actions : Acquitter, Résoudre
 * Polling 15s - GET /alerts
 */
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, DrawerActions } from '@react-navigation/native';
import { format, parseISO } from 'date-fns';
import { enUS } from 'date-fns/locale';

import { useAlerts, useAcknowledgeAlert, useResolveAlert } from '../hooks/useAlerts';
import { useSubmitAlertFeedback } from '../hooks/useFeedback';
import { useFarmStore } from '../store/farmStore';
import { Colors, Radius, Spacing, Typography } from '../constants/config';
import { Alert, AlertSeverity, AlertType, AlertFeedbackVerdict } from '../types';
import {
  alertSeverityColor,
  alertSeverityLabel,
  alertTypeIcon,
  alertTypeLabel,
  isAlertActive,
  isAlertAcknowledged,
  timeAgo,
  formatDateTime,
  dangerZonePresence,
} from '../utils/helpers';
import {
  ScreenHeader,
  LoadingState,
  ErrorState,
  EmptyState,
} from '../components/ui';
import { showDialog } from '../components/dialog';

// ─── Filtres ──────────────────────────────────────────────────────────────────

type StatusFilter = 'active' | 'resolved' | 'all';

const STATUS_OPTIONS: { label: string; value: StatusFilter }[] = [
  { label: 'Active', value: 'active' },
  { label: 'All', value: 'all' },
  { label: 'Resolved', value: 'resolved' },
];

const SEVERITY_OPTIONS: { label: string; value: AlertSeverity | 'all' }[] = [
  { label: 'All', value: 'all' },
  { label: 'Critical', value: 'critical' },
  { label: 'Warning', value: 'warning' },
  { label: 'Info', value: 'info' },
];

// ─── Carte alerte ─────────────────────────────────────────────────────────────

interface AlertCardProps {
  alert: Alert;
  onAcknowledge: (id: number) => void;
  onResolve: (id: number) => void;
  isProcessing: boolean;
  canManage: boolean;    // manage_alerts: owner, farmer, admin
  canFeedback: boolean;  // give_feedback: owner, farmer, admin (not the vet)
}

function AlertCard({ alert, onAcknowledge, onResolve, isProcessing, canManage, canFeedback }: AlertCardProps) {
  const severityColor = alertSeverityColor(alert.severity);
  const isActive = isAlertActive(alert);
  const isAcked = isAlertAcknowledged(alert);
  const [expanded, setExpanded] = useState(false);
  const [feedbackVerdict, setFeedbackVerdict] = useState<AlertFeedbackVerdict | null>(null);
  const submitFeedbackMutation = useSubmitAlertFeedback();

  return (
    <View style={[styles.alertCard, isActive && { borderColor: severityColor + '40' }, !isActive && styles.alertCardResolved]}>
      {/* Header alerte */}
      <TouchableOpacity
        style={styles.alertHeader}
        onPress={() => setExpanded(!expanded)}
        activeOpacity={0.8}
      >
        {/* Icône type */}
        <View style={[styles.alertIconBg, { backgroundColor: severityColor + '20' }]}>
          <Ionicons name={alertTypeIcon(alert.type) as any} size={20} color={severityColor} />
        </View>

        <View style={styles.alertMeta}>
          <View style={styles.alertTopRow}>
            <Text style={styles.alertTitle} numberOfLines={expanded ? undefined : 1}>
              {alert.title}
            </Text>
            <View style={[styles.severityBadge, { backgroundColor: severityColor + '1A', borderColor: severityColor + '1A' }]}>
              <Text style={[styles.severityText, { color: severityColor }]}>
                {alertSeverityLabel(alert.severity)}
              </Text>
            </View>
          </View>

          <Text style={styles.alertAnimal}>
            {alert.animal_name ?? 'Unknown'} · {alertTypeLabel(alert.type)}
          </Text>
          <Text style={styles.alertTime}>{timeAgo(alert.triggered_at)}</Text>
        </View>

        <Ionicons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={16}
          color={Colors.text.muted}
        />
      </TouchableOpacity>

      {/* Détails dépliables */}
      {expanded && (
        <View style={styles.alertBody}>
          {alert.message && (
            <Text style={styles.alertMessage}>{alert.message}</Text>
          )}
          <View style={styles.alertTimes}>
            <View style={styles.alertTimeRow}>
              <Ionicons name="alert-circle-outline" size={13} color={Colors.text.muted} />
              <Text style={styles.alertTimeText}>
                Triggered : {formatDateTime(alert.triggered_at)}
              </Text>
            </View>
            {dangerZonePresence(alert).map((line) => (
              <View key={line} style={styles.alertTimeRow}>
                <Ionicons name="location-outline" size={13} color={Colors.severity.critical} />
                <Text style={[styles.alertTimeText, { color: Colors.severity.critical }]}>{line}</Text>
              </View>
            ))}
            {alert.acknowledged_at && (
              <View style={styles.alertTimeRow}>
                <Ionicons name="eye-outline" size={13} color={Colors.primary} />
                <Text style={[styles.alertTimeText, { color: Colors.primary }]}>
                  Acknowledged : {formatDateTime(alert.acknowledged_at)}
                </Text>
              </View>
            )}
            {alert.resolved_at && (
              <View style={styles.alertTimeRow}>
                <Ionicons name="checkmark-circle-outline" size={13} color={Colors.status.healthy} />
                <Text style={[styles.alertTimeText, { color: Colors.status.healthy }]}>
                  Resolved : {formatDateTime(alert.resolved_at)}
                </Text>
              </View>
            )}
          </View>

          {/* Section Feedback pour alertes de déviation ou santé */}
          {canFeedback && (alert.type === 'activity_deviation_low' || alert.type === 'activity_deviation_high' || alert.type === 'health') && (
            <View style={styles.feedbackSection}>
              <Text style={styles.feedbackSectionTitle}>Field Feedback :</Text>
              {feedbackVerdict ? (
                <View style={styles.feedbackBadge}>
                  <Ionicons
                    name={feedbackVerdict === 'confirmed_issue' ? 'checkmark-circle' : 'close-circle'}
                    size={16}
                    color={feedbackVerdict === 'confirmed_issue' ? Colors.status.healthy : Colors.status.warning}
                  />
                  <Text style={[styles.feedbackBadgeText, { color: feedbackVerdict === 'confirmed_issue' ? Colors.status.healthy : Colors.status.warning }]}>
                    {feedbackVerdict === 'confirmed_issue' ? 'Confirmed Issue 👍' : 'False Alarm 🟠'}
                  </Text>
                </View>
              ) : (
                <View style={styles.feedbackBtnRow}>
                  <TouchableOpacity
                    style={[styles.feedbackBtn, styles.feedbackBtnConfirm]}
                    disabled={submitFeedbackMutation.isPending}
                    onPress={() => {
                      submitFeedbackMutation.mutate(
                        { alertId: alert.id, payload: { verdict: 'confirmed_issue' } },
                        { onSuccess: () => setFeedbackVerdict('confirmed_issue') }
                      );
                    }}
                  >
                    <Ionicons name="thumbs-up-outline" size={14} color={Colors.status.healthy} />
                    <Text style={styles.feedbackBtnConfirmText}>Confirmed Issue 👍</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.feedbackBtn, styles.feedbackBtnFalse]}
                    disabled={submitFeedbackMutation.isPending}
                    onPress={() => {
                      submitFeedbackMutation.mutate(
                        { alertId: alert.id, payload: { verdict: 'false_alarm' } },
                        { onSuccess: () => setFeedbackVerdict('false_alarm') }
                      );
                    }}
                  >
                    <Ionicons name="thumbs-down-outline" size={14} color={Colors.status.warning} />
                    <Text style={styles.feedbackBtnFalseText}>False Alarm 🟠</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}

          {/* Actions - seulement si alerte active, pour qui gère les alertes */}
          {isActive && canManage && (
            <View style={styles.alertActions}>
              {!isAcked && (
                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={() => onAcknowledge(alert.id)}
                  disabled={isProcessing}
                >
                  <Ionicons name="eye-outline" size={16} color={Colors.text.primary} />
                  <Text style={styles.actionBtnText}>Acknowledge</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[styles.actionBtn, styles.actionBtnPrimary]}
                onPress={() => onResolve(alert.id)}
                disabled={isProcessing}
              >
                <Ionicons name="checkmark-outline" size={16} color={Colors.onPrimary} />
                <Text style={[styles.actionBtnText, { color: Colors.onPrimary }]}>Resolve</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function AlertsListScreen() {
  const navigation = useNavigation<any>();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [severityFilter, setSeverityFilter] = useState<AlertSeverity | 'all'>('all');

  const permissions = useFarmStore((state) =>
    state.farms.find((farm) => farm.id === state.currentFarmId)?.permissions ?? []);
  const canManageAlerts = permissions.includes('manage_alerts');
  const canGiveFeedback = permissions.includes('give_feedback');

  const { mutate: acknowledge, isPending: isAcking } = useAcknowledgeAlert();
  const { mutate: resolve, isPending: isResolving } = useResolveAlert();
  const isProcessing = isAcking || isResolving;

  const queryParams = {
    resolved: statusFilter === 'all' ? undefined : statusFilter === 'resolved',
    severity: severityFilter !== 'all' ? severityFilter : undefined,
    limit: 100,
  };

  const { data, isLoading, isError, refetch, isRefetching } = useAlerts(queryParams);

  const alerts = data?.alerts ?? [];
  const unresolvedCount = data?.unresolved_count ?? 0;

  const handleAcknowledge = (id: number) => {
    acknowledge(id);
  };

  const handleResolve = (id: number) => {
    showDialog(
      'Resolve Alert',
      'Confirm that this issue is resolved?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Resolve',
          style: 'destructive',
          onPress: () => resolve(id),
        },
      ],
    );
  };

  if (isLoading && !data) return <LoadingState message="Loading alerts…" />;
  if (isError && !data) return <ErrorState message="Can't load alerts" onRetry={refetch} />;

  return (
    // ScreenHeader already adds the top safe area: no second inset here.
    <View style={styles.screen}>
      {/* The only header of the Alerts tab (the tab header is hidden), with the menu button. */}
      <ScreenHeader
        title="Alerts"
        subtitle={unresolvedCount > 0 ? `${unresolvedCount} unresolved` : 'All clear'}
        onBack={() => navigation.dispatch(DrawerActions.openDrawer())}
        backIcon="menu-outline"
      />

      {/* Filtres statut */}
      <View style={styles.statusTabs}>
        {STATUS_OPTIONS.map((opt) => (
          <TouchableOpacity
            key={opt.value}
            style={[styles.statusTab, statusFilter === opt.value && styles.statusTabActive]}
            onPress={() => setStatusFilter(opt.value)}
          >
            <Text style={[styles.statusTabText, statusFilter === opt.value && styles.statusTabTextActive]}>
              {opt.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Filtres sévérité */}
      <View style={styles.severityRow}>
        {SEVERITY_OPTIONS.map((opt) => {
          const color = opt.value !== 'all' ? alertSeverityColor(opt.value) : Colors.text.secondary;
          const active = severityFilter === opt.value;
          return (
            <TouchableOpacity
              key={opt.value}
              style={[
                styles.severityChip,
                active && { backgroundColor: color + '20', borderColor: color },
              ]}
              onPress={() => setSeverityFilter(opt.value)}
            >
              {opt.value !== 'all' && (
                <View style={[styles.severityDot, { backgroundColor: color }]} />
              )}
              <Text style={[styles.severityChipText, active && { color }]}>
                {opt.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Liste alerts */}
      <FlatList
        data={alerts}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={[
          styles.list,
          alerts.length === 0 && styles.listEmpty,
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={refetch}
            tintColor={Colors.primary}
          />
        }
        renderItem={({ item }) => (
          <AlertCard
            alert={item}
            onAcknowledge={handleAcknowledge}
            onResolve={handleResolve}
            isProcessing={isProcessing}
            canManage={canManageAlerts}
            canFeedback={canGiveFeedback}
          />
        )}
        ItemSeparatorComponent={() => <View style={{ height: Spacing.md }} />}
        ListEmptyComponent={
          <EmptyState
            icon="notifications-outline"
            title="No alerts"
            message={
              statusFilter === 'active'
                ? 'All good, no active alerts!'
                : 'No alerts in this category'
            }
          />
        }
      />
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg.primary },

  statusTabs: {
    flexDirection: 'row',
    marginHorizontal: Spacing.lg,
    backgroundColor: Colors.bg.elevated,
    borderRadius: 14,
    padding: 4,
    gap: 4,
    marginBottom: Spacing.md,
  },
  statusTab: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
  statusTabActive: {
    backgroundColor: Colors.bg.card,
    shadowColor: Colors.text.primary, shadowOpacity: 0.12, shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 }, elevation: 2,
  },
  statusTabText: { fontSize: Typography.sm + 1, color: Colors.text.secondary, fontWeight: '600' },
  statusTabTextActive: { color: Colors.text.primary },

  severityRow: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  severityChip: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 36,
    paddingHorizontal: 14,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border.default,
    backgroundColor: Colors.bg.card,
    gap: 6,
  },
  severityDot: { width: 8, height: 8, borderRadius: 4 },
  severityChipText: { fontSize: Typography.sm, color: Colors.text.secondary, fontWeight: '600' },

  list: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing['2xl'] },
  listEmpty: { flex: 1 },

  // Alert card
  alertCard: {
    backgroundColor: Colors.bg.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border.default,
    overflow: 'hidden',
  },
  alertCardResolved: { opacity: 0.65 },
  alertHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: Spacing.base,
    gap: Spacing.md,
  },
  alertIconBg: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  alertMeta: { flex: 1 },
  alertTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    marginBottom: 3,
  },
  alertTitle: {
    flex: 1,
    fontSize: Typography.base + 1,
    fontWeight: '600',
    color: Colors.text.primary,
    lineHeight: 21,
  },
  severityBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
    borderWidth: 1,
    flexShrink: 0,
  },
  severityText: { fontSize: Typography.xs, fontWeight: '700', letterSpacing: 0.4 },
  alertAnimal: { fontSize: Typography.sm, color: Colors.text.secondary, marginBottom: 2 },
  alertTime: { fontSize: Typography.xs, color: Colors.text.muted },

  alertBody: {
    paddingHorizontal: Spacing.base,
    paddingBottom: Spacing.base,
    borderTopWidth: 1,
    borderTopColor: Colors.bg.elevated,
    paddingTop: Spacing.md,
  },
  alertMessage: {
    fontSize: Typography.sm,
    color: Colors.text.secondary,
    lineHeight: 20,
    marginBottom: Spacing.sm,
  },
  alertTimes: { gap: 4, marginBottom: Spacing.sm },
  alertTimeRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  alertTimeText: { fontSize: Typography.xs, color: Colors.text.muted },

  alertActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: Spacing.md,
    borderRadius: 12,
    backgroundColor: Colors.bg.card,
    borderWidth: 1,
    borderColor: Colors.border.default,
  },
  actionBtnPrimary: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  actionBtnText: { fontSize: Typography.sm + 1, color: Colors.text.primary, fontWeight: '600' },

  // Feedback section for anomaly alerts
  feedbackSection: {
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border.default,
  },
  feedbackSectionTitle: {
    fontSize: Typography.xs,
    fontWeight: '600',
    color: Colors.text.muted,
    marginBottom: 6,
  },
  feedbackBtnRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  feedbackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.md,
    minHeight: 40,
    borderRadius: 12,
    borderWidth: 1,
  },
  feedbackBtnConfirm: {
    backgroundColor: Colors.status.healthy + '15',
    borderColor: Colors.status.healthy + '50',
  },
  feedbackBtnConfirmText: {
    fontSize: Typography.xs,
    fontWeight: '600',
    color: Colors.status.healthy,
  },
  feedbackBtnFalse: {
    backgroundColor: Colors.status.warning + '15',
    borderColor: Colors.status.warning + '50',
  },
  feedbackBtnFalseText: {
    fontSize: Typography.xs,
    fontWeight: '600',
    color: Colors.status.warning,
  },
  feedbackBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  feedbackBadgeText: {
    fontSize: Typography.xs,
    fontWeight: '700',
  },
});
