/**
 * DashboardScreen - Vue d'ensemble troupeau & Centre d'attention opérationnel (Needs Attention)
 * Intègre les règles de rigueur scientifique et de transparence terrain :
 * - Section "Needs Attention" groupant franchissements geofence, anomalies, colliers silencieux (>30m) et batteries critiques (<15%)
 * - Boutons d'action directs : Locate (centrage carte), Acknowledge (acquittement), View Animal
 * - Bannissement du "All Good" aveugle : affiche le ratio de fraîcheur honnête "X/Y reporting recently"
 * - Séparation stricte de la fraîcheur des données
 */
import React, { useMemo, useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors, Spacing, Radius, Typography } from '../constants/config';
import { useAnimals } from '../hooks/useAnimals';
import { useActiveAlerts, useAcknowledgeAlert } from '../hooks/useAlerts';
import { useTelemetryLatest } from '../hooks/useTelemetry';
import { useFarmDevices } from '../hooks/useDevices';
import { useFarmStore } from '../store/farmStore';
import {
  StatCard,
  SectionTitle,
  EmptyState,
  LoadingState,
  ErrorState,
} from '../components/ui';
import { Alert, Animal, TelemetryLatest } from '../types';
import {
  alertSeverityColor,
  activityStateLabel,
  activityStateColor,
  timeAgo,
  animalStatusColor,
  evaluateFreshness,
  animalCollarStatus,
  animalStatusLabel,
  CollarStatus,
  isRecentUpdate,
  formatBattery,
} from '../utils/helpers';

// ─── Modèle unifié pour les éléments "Needs Attention" ────────────────────────

interface AttentionItem {
  id: string;
  category: 'geofence' | 'health' | 'silent' | 'battery';
  severity: 'critical' | 'warning' | 'info';
  title: string;
  description: string;
  animalId?: number;
  animalName: string;
  deviceId?: string;
  alertId?: number;
  hasGpsLocation: boolean;
  timeLabel?: string;
}

// ─── Sous-composant : Carte "Needs Attention" ─────────────────────────────────

function AttentionCard({
  item,
  onLocate,
  onAcknowledge,
  onViewAnimal,
  isAcknowledging,
}: {
  item: AttentionItem;
  onLocate: () => void;
  onAcknowledge?: () => void;
  onViewAnimal: () => void;
  isAcknowledging?: boolean;
}) {
  const sevColor = item.severity === 'critical'
    ? Colors.severity.critical
    : item.severity === 'warning'
      ? Colors.severity.warning
      : Colors.severity.info;

  const iconName = item.category === 'geofence'
    ? 'navigate-circle-outline'
    : item.category === 'silent'
      ? 'cloud-offline-outline'
      : item.category === 'battery'
        ? 'battery-dead-outline'
        : 'fitness-outline';

  return (
    <View style={[styles.attentionCard, { borderColor: sevColor + '40' }]}>
      <View style={styles.attentionHeader}>
        <View style={[styles.attentionIconWrap, { backgroundColor: sevColor + '18' }]}>
          <Ionicons name={iconName as any} size={20} color={sevColor} />
        </View>

        <View style={styles.attentionTitleBox}>
          <View style={styles.attentionBadgeRow}>
            <View style={[styles.categoryBadge, { backgroundColor: sevColor + '20' }]}>
              <Text style={[styles.categoryBadgeText, { color: sevColor }]}>
                {item.category.toUpperCase()}
              </Text>
            </View>
            {item.timeLabel ? (
              <Text style={styles.attentionTime}>{item.timeLabel}</Text>
            ) : null}
          </View>
          <Text style={styles.attentionTitle} numberOfLines={1}>{item.title}</Text>
        </View>
      </View>

      <Text style={styles.attentionDesc}>{item.description}</Text>

      {/* Barre d'actions rapides directes */}
      <View style={styles.actionRow}>
        {item.hasGpsLocation && (
          <TouchableOpacity
            style={[styles.actionBtn, styles.locateBtn]}
            onPress={onLocate}
            activeOpacity={0.7}
          >
            <Ionicons name="map-outline" size={14} color={Colors.onPrimary} />
            <Text style={styles.locateBtnText}>Locate</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={styles.actionBtnSecondary}
          onPress={onViewAnimal}
          activeOpacity={0.7}
        >
          <Ionicons name="paw-outline" size={14} color={Colors.text.primary} />
          <Text style={styles.actionBtnSecondaryText}>View Animal</Text>
        </TouchableOpacity>

        {item.alertId && onAcknowledge && (
          <TouchableOpacity
            style={styles.actionBtnOutline}
            onPress={onAcknowledge}
            disabled={isAcknowledging}
            activeOpacity={0.7}
          >
            {isAcknowledging ? (
              <ActivityIndicator size="small" color={Colors.primary} />
            ) : (
              <>
                <Ionicons name="checkmark-done-outline" size={14} color={Colors.primary} />
                <Text style={styles.actionBtnOutlineText}>Acknowledge</Text>
              </>
            )}
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

// ─── Sous-composant : Ligne animal dans la liste rapide ───────────────────────

function AnimalRow({ animal, telemetry, collar }: { animal: Animal; telemetry?: TelemetryLatest; collar: CollarStatus }) {
  const navigation = useNavigation<any>();
  const statusColor = animalStatusColor(animal.status);

  const freshness = evaluateFreshness({
    telemetryTime: telemetry?.last_update,
    positionTime: telemetry?.position_time,
    latitude: telemetry?.latitude,
    longitude: telemetry?.longitude,
    deviceStatus: telemetry?.device_status,
    battery: telemetry?.battery,
  });

  const activityState = telemetry && telemetry.behavior_eligible !== false
    ? (telemetry.activity_state ?? (telemetry.activity < 0.5 ? 'Resting' : 'Active'))
    : null;
  const behaviorColor = activityStateColor(activityState as any);

  return (
    <TouchableOpacity
      style={styles.animalRow}
      onPress={() => navigation.navigate('Animals', {
        screen: 'AnimalDetail',
        params: { animalId: animal.id },
      })}
      activeOpacity={0.7}
    >
      <View style={[styles.animalAvatar, { backgroundColor: statusColor + '20' }]}>
        <Text style={[styles.animalAvatarText, { color: statusColor }]}>
          {animal.name[0].toUpperCase()}
        </Text>
      </View>

      <View style={styles.animalInfo}>
        <Text style={styles.animalName}>{animal.name}</Text>
        <Text style={styles.animalMeta}>
          {animal.official_id ?? '–'} · {animal.breed ?? animal.species}
        </Text>
        <Text style={styles.animalMeta}>
          Animal: {animalStatusLabel(animal.status)} · <Text style={{ color: collar.color }}>{collar.label}</Text>
        </Text>
      </View>

      <View style={styles.animalRight}>
        <View style={[styles.freshnessTag, { backgroundColor: freshness.telemetryFreshness === 'recent' ? Colors.status.healthy + '18' : Colors.status.offline + '18' }]}>
          <Text style={[styles.freshnessText, { color: freshness.telemetryFreshness === 'recent' ? Colors.status.healthy : Colors.text.muted }]}>
            {freshness.telemetryLabel}
          </Text>
        </View>

        {activityState && (
          <Text style={[styles.behaviorMini, { color: behaviorColor }]}>
            Behaviour: {activityStateLabel(activityState as any)}
          </Text>
        )}
      </View>

      <Ionicons name="chevron-forward" size={16} color={Colors.text.muted} />
    </TouchableOpacity>
  );
}

// ─── Screen principal ─────────────────────────────────────────────────────────

export default function DashboardScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const farmName = useFarmStore(
    (state) => state.farms.find((farm) => farm.id === state.currentFarmId)?.name,
  );
  const [clockTick, setClockTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setClockTick((value) => value + 1), 30_000);
    return () => clearInterval(timer);
  }, []);

  const animalsQuery = useAnimals({ page_size: 100 }, undefined, true);
  const alertsQuery = useActiveAlerts();
  const telemetryQuery = useTelemetryLatest({ limit: 100 }, undefined, true);
  const { data: devices } = useFarmDevices();
  const acknowledgeMutation = useAcknowledgeAlert();

  const isRefreshing =
    animalsQuery.isRefetching || alertsQuery.isRefetching || telemetryQuery.isRefetching;

  const onRefresh = () => {
    animalsQuery.refetch();
    alertsQuery.refetch();
    telemetryQuery.refetch();
  };

  const animals = animalsQuery.data?.animals ?? [];
  const alerts = alertsQuery.data?.alerts ?? [];
  const telemetryList = telemetryQuery.data ?? [];
  const telemetryMap = useMemo(
    () => new Map(telemetryList.map((t) => [t.animal_id, t])),
    [telemetryList],
  );

  // ── Fraîcheur globale du troupeau ──────────────────────────────────────────
  const totalAnimals = animalsQuery.data?.total ?? animals.length;
  const reportingRecentlyCount = useMemo(() => {
    let count = 0;
    for (const t of telemetryList) {
      if (isRecentUpdate(t.last_update, 5)) {
        count++;
      }
    }
    return count;
  }, [telemetryList, clockTick]);

  // ── Construction du Centre d'Attention ("Needs Attention") ─────────────────
  const attentionItems = useMemo(() => {
    const items: AttentionItem[] = [];

    // 1. Alertes actives serveur (Geofence, Santé, Batterie)
    for (const alert of alerts) {
      const animalTelem = telemetryMap.get(alert.animal_id);
      const hasGps = animalTelem?.latitude != null && animalTelem?.longitude != null;

      let cat: AttentionItem['category'] = 'health';
      if (alert.type === 'geofence') cat = 'geofence';
      else if (alert.type === 'battery') cat = 'battery';

      items.push({
        id: `alert-${alert.id}`,
        category: cat,
        severity: alert.severity,
        title: alert.title ?? 'Alert',
        description: alert.message ?? `${alert.animal_name ?? 'Animal'} requires attention.`,
        animalId: alert.animal_id,
        animalName: alert.animal_name ?? 'Animal',
        alertId: alert.id,
        hasGpsLocation: hasGps,
        timeLabel: timeAgo(alert.triggered_at),
      });
    }

    // 2. Silent collars: the server's "offline" indicator (same rule as Devices / Herd),
    //    for active animals with an assigned collar.
    for (const animal of animals) {
      if (animal.status === 'active' && animal.assigned_device) {
        const telem = telemetryMap.get(animal.id);
        const device = devices?.find((item) => item.id === animal.assigned_device);

        if (device?.health?.offline) {
          const hasExistingSilentAlert = items.some(
            (it) => it.animalId === animal.id && it.category === 'silent'
          );
          if (!hasExistingSilentAlert) {
            const hasGps = telem?.latitude != null && telem?.longitude != null;
            items.push({
              id: `silent-${animal.id}`,
              category: 'silent',
              severity: 'warning',
              title: `Silent Collar (${animal.assigned_device})`,
              description: telem?.last_update
                ? `No telemetry received for ${timeAgo(telem.last_update)}.`
                : 'Collar has not transmitted any telemetry yet.',
              animalId: animal.id,
              animalName: animal.name,
              deviceId: animal.assigned_device,
              hasGpsLocation: hasGps,
              timeLabel: telem?.last_update ? timeAgo(telem.last_update) : 'No signal',
            });
          }
        }
      }
    }

    // 3. Low battery: the server's indicator (≤ 25 %, the M5 reports 0/25/50/75/100 %).
    for (const animal of animals) {
      const telem = telemetryMap.get(animal.id);
      const device = animal.assigned_device ? devices?.find((item) => item.id === animal.assigned_device) : undefined;
      if (device?.health?.needs_attention.includes('low_battery')) {
        const alreadyCovered = items.some(
          (it) => it.animalId === animal.id && it.category === 'battery'
        );
        if (!alreadyCovered) {
          const hasGps = telem?.latitude != null && telem?.longitude != null;
          items.push({
            id: `bat-${animal.id}`,
            category: 'battery',
            severity: 'warning',
            title: `Low Battery (${formatBattery(device.battery_capacity)})`,
            description: `${animal.name}'s collar (${animal.assigned_device ?? 'unknown'}) needs recharging.`,
            animalId: animal.id,
            animalName: animal.name,
            deviceId: animal.assigned_device ?? undefined,
            hasGpsLocation: hasGps,
            timeLabel: formatBattery(device.battery_capacity),
          });
        }
      }
    }

    // Trier : critical en premier, puis warning
    return items.sort((a, b) => {
      const order = { critical: 0, warning: 1, info: 2 };
      return order[a.severity] - order[b.severity];
    });
  }, [alerts, animals, telemetryMap, devices, clockTick]);

  const activeBreachesCount = useMemo(
    () => alerts.filter((a) => a.type === 'geofence').length,
    [alerts],
  );

  const unresolvedCount = alertsQuery.data?.unresolved_count ?? alerts.length;

  if ((animalsQuery.isLoading && !animalsQuery.data) || (telemetryQuery.isLoading && !telemetryQuery.data)) {
    return <LoadingState message="Loading operational dashboard..." />;
  }

  if (animalsQuery.isError || telemetryQuery.isError || alertsQuery.isError) {
    return <ErrorState message="Failed to load dashboard data" onRetry={onRefresh} />;
  }

  return (
    <View style={[styles.screen, { backgroundColor: Colors.bg.primary }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + Spacing.sm }]}>
        <View style={styles.headerTextBox}>
          <Text style={styles.headerGreeting}>Pastoral Overview 👋</Text>
          {farmName ? (
            <View style={styles.headerFarmRow}>
              <Ionicons
                name="business-outline"
                size={Typography.xl}
                color={Colors.primary}
                style={styles.headerFarmIcon}
              />
              <Text style={styles.headerTitle} numberOfLines={1} ellipsizeMode="tail">
                {farmName}
              </Text>
            </View>
          ) : (
            <Text style={styles.headerTitle}>Dashboard</Text>
          )}
        </View>
        <TouchableOpacity
          style={styles.alertsBtn}
          onPress={() => navigation.navigate('Alerts')}
          activeOpacity={0.7}
        >
          <Ionicons name="notifications-outline" size={22} color={Colors.text.primary} />
          {unresolvedCount > 0 && (
            <View style={styles.notifBadge}>
              <Text style={styles.notifBadgeText}>{unresolvedCount}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={onRefresh}
            tintColor={Colors.primary}
          />
        }
      >
        {/* ── Bannière de configuration initiale si cheptel vide ───────── */}
        {totalAnimals === 0 && (
          <TouchableOpacity
            style={styles.onboardingCtaCard}
            onPress={() => navigation.navigate('FarmOnboarding')}
            activeOpacity={0.85}
          >
            <View style={styles.onboardingCtaIcon}>
              <Ionicons name="sparkles" size={24} color={Colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.onboardingCtaTitle}>Setup guide</Text>
              <Text style={styles.onboardingCtaSub}>
                Configure your farm: register your first animals, assign collars and delimit your zones.
              </Text>
            </View>
            <Ionicons name="arrow-forward-circle" size={26} color={Colors.primary} />
          </TouchableOpacity>
        )}

        {/* ── Stats Grid Honnête ────────────────────── */}
        <View style={styles.statsGrid}>
          <View style={styles.statsRow}>
            <StatCard
              label="Total Herd"
              value={totalAnimals}
              icon="paw-outline"
              color={Colors.primary}
              style={styles.statFlex}
            />
            <View style={styles.statGap} />
            <StatCard
              label="Reporting Recently"
              value={`${reportingRecentlyCount}/${totalAnimals}`}
              icon="radio-outline"
              color={reportingRecentlyCount === totalAnimals && totalAnimals > 0 ? Colors.status.healthy : Colors.status.warning}
              style={styles.statFlex}
            />
          </View>
          <View style={[styles.statsRow, { marginTop: Spacing.sm }]}>
            <StatCard
              label="Needs Attention"
              value={attentionItems.length}
              icon="alert-circle-outline"
              color={attentionItems.length > 0 ? Colors.severity.critical : Colors.text.muted}
              style={styles.statFlex}
            />
            <View style={styles.statGap} />
            <StatCard
              label="Geofence Breaches"
              value={activeBreachesCount}
              icon="navigate-outline"
              color={activeBreachesCount > 0 ? Colors.severity.critical : Colors.text.muted}
              style={styles.statFlex}
            />
          </View>
        </View>

        {/* ── Centre d'Attention ("Needs Attention") ───────── */}
        <View style={styles.section}>
          <SectionTitle
            title={`Needs Attention ${attentionItems.length > 0 ? `(${attentionItems.length})` : ''}`}
            action={attentionItems.length > 0 ? { label: 'View Alerts', onPress: () => navigation.navigate('Alerts') } : undefined}
          />

          {attentionItems.length === 0 ? (
            /* État transparent et vérifiable "All Clear" */
            <View style={styles.allClearCard}>
              <View style={styles.allClearIconCircle}>
                <Ionicons name="checkmark-sharp" size={24} color={Colors.status.healthy} />
              </View>
              <View style={styles.allClearContent}>
                <Text style={styles.allClearTitle}>No active issues detected</Text>
                <Text style={styles.allClearSubtitle}>
                  {reportingRecentlyCount} of {totalAnimals} animals reporting recently (under 5 min)
                </Text>
                {totalAnimals > reportingRecentlyCount && (
                  <Text style={styles.allClearNotice}>
                    {totalAnimals - reportingRecentlyCount} collar(s) currently silent or unassigned
                  </Text>
                )}
              </View>
            </View>
          ) : (
            attentionItems.map((item) => (
              <AttentionCard
                key={item.id}
                item={item}
                onLocate={() => {
                  if (item.animalId) {
                    navigation.navigate('Map', { focusAnimalId: item.animalId, showTrack: true });
                  }
                }}
                onViewAnimal={() => {
                  if (item.animalId) {
                    navigation.navigate('Animals', {
                      screen: 'AnimalDetail',
                      params: { animalId: item.animalId },
                    });
                  }
                }}
                onAcknowledge={item.alertId ? () => acknowledgeMutation.mutate(item.alertId!) : undefined}
                isAcknowledging={acknowledgeMutation.isPending && acknowledgeMutation.variables === item.alertId}
              />
            ))
          )}
        </View>

        {/* ── Troupeau Récent ──────────────────────── */}
        <View style={styles.section}>
          <SectionTitle
            title="Recent Herd Activity"
            action={{ label: 'View All', onPress: () => navigation.navigate('Animals') }}
          />
          {animals.length === 0 ? (
            <EmptyState
              icon="paw-outline"
              title="No Animals"
              message="Add your first animals to monitor the herd."
            />
          ) : (
            <View style={styles.animalsList}>
              {animals.slice(0, 5).map((animal) => (
                <AnimalRow
                  key={animal.id}
                  animal={animal}
                  telemetry={telemetryMap.get(animal.id)}
                  collar={animalCollarStatus(animal.assigned_device, devices, telemetryMap.get(animal.id)?.device_status)}
                />
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  screen: { flex: 1 },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  headerGreeting: { fontSize: Typography.sm, color: Colors.text.secondary, fontWeight: '500' },
  headerTextBox: { flex: 1, minWidth: 0, marginRight: Spacing.sm },
  headerFarmRow: { flexDirection: 'row', alignItems: 'center' },
  headerFarmIcon: { marginRight: Spacing.xs },
  headerTitle: {
    flexShrink: 1,
    fontSize: Typography['2xl'],
    fontWeight: '700',
    color: Colors.text.primary,
    letterSpacing: -0.3,
  },
  alertsBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: Colors.bg.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border.default,
  },
  notifBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: Colors.severity.critical,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  notifBadgeText: { color: Colors.onPrimary, fontSize: 10, fontWeight: '700' },

  scrollContent: { paddingBottom: Spacing['3xl'] },

  statsGrid: { paddingHorizontal: Spacing.lg, marginBottom: Spacing.xs },
  statsRow: { flexDirection: 'row' },
  statFlex: { flex: 1 },
  statGap: { width: Spacing.md },

  section: { paddingHorizontal: Spacing.lg, marginTop: Spacing.lg },

  // ── "All Clear" transparent card ──
  allClearCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.bg.card,
    borderRadius: 18,
    padding: Spacing.base,
    gap: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.status.healthy + '30',
  },
  allClearIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.status.healthy + '18',
    alignItems: 'center',
    justifyContent: 'center',
  },
  allClearContent: { flex: 1 },
  allClearTitle: {
    color: Colors.status.healthy,
    fontWeight: '700',
    fontSize: Typography.base,
  },
  allClearSubtitle: {
    color: Colors.text.primary,
    fontWeight: '500',
    fontSize: Typography.sm,
    marginTop: 2,
  },
  allClearNotice: {
    color: Colors.text.secondary,
    fontSize: Typography.sm,
    marginTop: 2,
  },

  // ── "Needs Attention" card ──
  attentionCard: {
    backgroundColor: Colors.bg.card,
    borderRadius: 18,
    padding: Spacing.base,
    marginBottom: Spacing.md,
    borderWidth: 1,
  },
  attentionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
  },
  attentionIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attentionTitleBox: { flex: 1 },
  attentionBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  categoryBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  categoryBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  attentionTime: {
    fontSize: Typography.xs,
    color: Colors.text.muted,
  },
  attentionTitle: {
    fontSize: Typography.md - 1,
    fontWeight: '600',
    color: Colors.text.primary,
  },
  attentionDesc: {
    fontSize: Typography.sm,
    color: Colors.text.secondary,
    marginTop: Spacing.sm,
    marginBottom: Spacing.md,
    lineHeight: 19,
  },

  // Actions
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flexWrap: 'wrap',
    marginTop: 2,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 36,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    gap: 6,
  },
  locateBtn: {
    backgroundColor: Colors.primary,
  },
  locateBtnText: {
    color: Colors.onPrimary,
    fontSize: Typography.sm,
    fontWeight: '600',
  },
  actionBtnSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 36,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    backgroundColor: Colors.bg.card,
    gap: 6,
    borderWidth: 1,
    borderColor: Colors.border.default,
  },
  actionBtnSecondaryText: {
    color: Colors.text.primary,
    fontSize: Typography.sm,
    fontWeight: '600',
  },
  actionBtnOutline: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 36,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    backgroundColor: Colors.primaryMuted,
    gap: 6,
  },
  actionBtnOutlineText: {
    color: Colors.primaryDark,
    fontSize: Typography.sm,
    fontWeight: '600',
  },

  // Troupeau
  animalsList: {
    backgroundColor: Colors.bg.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border.default,
    overflow: 'hidden',
  },
  animalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.base,
    borderBottomWidth: 1,
    borderBottomColor: Colors.bg.elevated,
    gap: Spacing.md,
  },
  animalAvatar: {
    width: 40,
    height: 40,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  animalAvatarText: { fontWeight: '700', fontSize: Typography.md },
  animalInfo: { flex: 1 },
  animalName: {
    fontSize: Typography.base,
    fontWeight: '600',
    color: Colors.text.primary,
  },
  animalMeta: { fontSize: Typography.sm - 1, color: Colors.text.muted, marginTop: 2 },
  animalRight: { alignItems: 'flex-end', gap: 4 },
  freshnessTag: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  freshnessText: { fontSize: Typography.xs, fontWeight: '600' },
  behaviorMini: { fontSize: Typography.xs, fontWeight: '600' },

  onboardingCtaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    backgroundColor: Colors.primaryMuted,
    borderColor: Colors.primary + '40',
    borderWidth: 1,
    borderRadius: 18,
    padding: Spacing.base,
    marginBottom: Spacing.base,
  },
  onboardingCtaIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: Colors.bg.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  onboardingCtaTitle: {
    fontSize: Typography.base,
    fontWeight: '700',
    color: Colors.text.primary,
    marginBottom: 3,
  },
  onboardingCtaSub: {
    fontSize: Typography.sm,
    color: Colors.text.secondary,
    lineHeight: 18,
  },
});
