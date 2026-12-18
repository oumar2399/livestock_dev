/**
 * Reusable UI components
 * ScreenHeader, StatusBadge, StatCard, EmptyState, LoadingState, ErrorState
 */
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  ViewStyle,
  TextStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Radius, Spacing, Typography } from '../constants/config';

// ─── ScreenHeader ─────────────────────────────────────────────────────────────

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  backIcon?: 'chevron-back' | 'menu-outline'; // ← by default, ☰ for the menu
  rightAction?: React.ReactNode;
  /** Subtitle on the title line ("Herd · 12 animals") to save a line. */
  inlineSubtitle?: boolean;
}

export function ScreenHeader({
  title, subtitle, onBack, backIcon = 'chevron-back', rightAction, inlineSubtitle = false,
}: ScreenHeaderProps) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.header, { paddingTop: insets.top + Spacing.sm }]}>
      <View style={styles.headerLeft}>
        {onBack && (
          <TouchableOpacity onPress={onBack} style={styles.backBtn} hitSlop={12}>
            <Ionicons name={backIcon} size={24} color={Colors.text.primary} />
          </TouchableOpacity>
        )}
        {inlineSubtitle ? (
          <Text style={[styles.headerTitle, styles.headerTitleInline]} numberOfLines={1}>
            {title}
            {subtitle ? <Text style={styles.headerInlineSubtitle}>{'  ·  ' + subtitle}</Text> : null}
          </Text>
        ) : (
          <View>
            <Text style={styles.headerTitle}>{title}</Text>
            {subtitle ? <Text style={styles.headerSubtitle}>{subtitle}</Text> : null}
          </View>
        )}
      </View>
      {rightAction && <View style={styles.headerRight}>{rightAction}</View>}
    </View>
  );
}

// ─── StatusBadge ─────────────────────────────────────────────────────────────

interface StatusBadgeProps {
  label: string;
  color: string;
  small?: boolean;
}

export function StatusBadge({ label, color, small }: StatusBadgeProps) {
  return (
    <View style={[styles.badge, { backgroundColor: color + '1A' }]}>
      <View style={[styles.badgeDot, { backgroundColor: color }]} />
      <Text style={[styles.badgeText, { color, fontSize: small ? 10 : 12 }]}>{label}</Text>
    </View>
  );
}

// ─── StatCard ─────────────────────────────────────────────────────────────────

interface StatCardProps {
  label: string;
  value: string | number;
  icon: string;
  color?: string;
  style?: ViewStyle;
}

export function StatCard({ label, value, icon, color = Colors.primary, style }: StatCardProps) {
  return (
    <View style={[styles.statCard, style]}>
      <View style={[styles.statIconBg, { backgroundColor: color + '20' }]}>
        <Ionicons name={icon as any} size={20} color={color} />
      </View>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

// ─── SectionTitle ─────────────────────────────────────────────────────────────

interface SectionTitleProps {
  title: string;
  action?: { label: string; onPress: () => void };
}

export function SectionTitle({ title, action }: SectionTitleProps) {
  return (
    <View style={styles.sectionRow}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action && (
        <TouchableOpacity onPress={action.onPress}>
          <Text style={styles.sectionAction}>{action.label}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

// ─── EmptyState ───────────────────────────────────────────────────────────────

interface EmptyStateProps {
  icon: string;
  title: string;
  message: string;
  action?: { label: string; onPress: () => void };
}

export function EmptyState({ icon, title, message, action }: EmptyStateProps) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIconBg}>
        <Ionicons name={icon as any} size={36} color={Colors.primary} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyMsg}>{message}</Text>
      {action && (
        <TouchableOpacity style={styles.emptyBtn} onPress={action.onPress}>
          <Text style={styles.emptyBtnText}>{action.label}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

// ─── LoadingState ─────────────────────────────────────────────────────────────

export function LoadingState({ message = 'Loading…' }: { message?: string }) {
  return (
    <View style={styles.loading}>
      <ActivityIndicator size="large" color={Colors.primary} />
      <Text style={styles.loadingText}>{message}</Text>
    </View>
  );
}

// ─── ErrorState ───────────────────────────────────────────────────────────────

interface ErrorStateProps {
  message: string;
  onRetry?: () => void;
}

export function ErrorState({ message, onRetry }: ErrorStateProps) {
  return (
    <View style={styles.error}>
      <Ionicons name="alert-circle-outline" size={40} color={Colors.severity.critical} />
      <Text style={styles.errorTitle}>Something went wrong</Text>
      <Text style={styles.errorMsg}>{message}</Text>
      {onRetry && (
        <TouchableOpacity style={styles.retryBtn} onPress={onRetry}>
          <Ionicons name="refresh-outline" size={16} color={Colors.primary} />
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

// ─── Divider ─────────────────────────────────────────────────────────────────

export function Divider({ style }: { style?: ViewStyle }) {
  return <View style={[styles.divider, style]} />;
}

// ─── InfoRow ─────────────────────────────────────────────────────────────────

interface InfoRowProps {
  label: string;
  value: string;
  icon?: string;
  last?: boolean;
}

export function InfoRow({ label, value, icon, last }: InfoRowProps) {
  return (
    <View style={[styles.infoRow, last && styles.infoRowLast]}>
      {icon && <Ionicons name={icon as any} size={18} color={Colors.primary} style={styles.infoIcon} />}
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingBottom: Spacing.md,
    backgroundColor: Colors.bg.primary,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  headerRight: {},
  backBtn: {
    width: 44,
    height: 44,
    marginLeft: -Spacing.sm,
    marginRight: Spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: Colors.text.primary,
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontSize: Typography.sm,
    color: Colors.text.secondary,
    marginTop: 1,
  },
  headerTitleInline: { flexShrink: 1 },
  headerInlineSubtitle: {
    fontSize: Typography.sm,
    fontWeight: '500',
    color: Colors.text.secondary,
    letterSpacing: 0,
  },

  // Badge
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
    gap: 5,
  },
  badgeDot: { width: 6, height: 6, borderRadius: 3 },
  badgeText: { fontWeight: '600' },

  // StatCard
  statCard: {
    backgroundColor: Colors.bg.card,
    borderRadius: Radius.xl,
    padding: Spacing.base,
    alignItems: 'flex-start',
    flex: 1,
    borderWidth: 1,
    borderColor: Colors.border.default,
  },
  statIconBg: {
    width: 36,
    height: 36,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
  },
  statValue: {
    fontSize: Typography['2xl'],
    fontWeight: '700',
    color: Colors.text.primary,
    letterSpacing: -0.5,
  },
  statLabel: {
    fontSize: Typography.sm,
    color: Colors.text.secondary,
    marginTop: 2,
  },

  // Section
  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    fontSize: Typography.md,
    fontWeight: '700',
    color: Colors.text.primary,
  },
  sectionAction: {
    fontSize: Typography.sm,
    color: Colors.primary,
    fontWeight: '600',
  },

  // Empty
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing['2xl'],
  },
  emptyIconBg: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.base,
  },
  emptyTitle: {
    fontSize: Typography.lg,
    fontWeight: '700',
    color: Colors.text.primary,
    marginBottom: Spacing.sm,
  },
  emptyMsg: {
    fontSize: Typography.base,
    color: Colors.text.secondary,
    textAlign: 'center',
    lineHeight: 22,
  },
  emptyBtn: {
    marginTop: Spacing.base,
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: Spacing.xl,
    backgroundColor: Colors.primary,
    borderRadius: Radius.lg,
  },
  emptyBtnText: { color: Colors.onPrimary, fontWeight: '600', fontSize: Typography.base },

  // Loading
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.md },
  loadingText: { color: Colors.text.secondary, fontSize: Typography.base },

  // Error
  error: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing['2xl'] },
  errorTitle: {
    fontSize: Typography.lg,
    fontWeight: '700',
    color: Colors.text.primary,
    marginTop: Spacing.md,
    marginBottom: Spacing.sm,
  },
  errorMsg: { fontSize: Typography.base, color: Colors.text.secondary, textAlign: 'center' },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginTop: Spacing.base,
    minHeight: 44,
    paddingHorizontal: Spacing.lg,
    backgroundColor: Colors.primaryMuted,
    borderRadius: Radius.lg,
  },
  retryText: { color: Colors.primary, fontWeight: '600' },

  // Divider
  divider: { height: 1, backgroundColor: Colors.border.default, marginVertical: Spacing.sm },

  // InfoRow
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border.default,
  },
  infoRowLast: { borderBottomWidth: 0 },
  infoIcon: { marginRight: Spacing.md },
  infoLabel: { flex: 1, fontSize: Typography.sm, color: Colors.text.secondary },
  infoValue: { fontSize: Typography.sm, fontWeight: '600', color: Colors.text.primary },
});