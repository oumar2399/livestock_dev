import React from 'react';
import {
  ActivityIndicator, Linking, ScrollView, StyleSheet, Text,
  TouchableOpacity, View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';

import DrawerScreenBase from './DrawerScreenBase';
import { Colors, Config, Radius, Spacing, Typography } from '../../constants/config';
import { useDailyJobRuns, useRunDailyJobs, useSystemStatus } from '../../hooks/useSystemStatus';
import { useAuthStore } from '../../store/authStore';
import { showDialog } from '../../components/dialog';

function StatusRow({ label, value, state }: {
  label: string;
  value: string;
  state?: 'good' | 'warning' | 'bad';
}) {
  const color = state === 'good'
    ? Colors.status.healthy
    : state === 'bad'
      ? Colors.status.critical
      : state === 'warning'
        ? Colors.status.warning
        : Colors.text.secondary;
  return (
    <View style={styles.statusRow}>
      <Text style={styles.statusLabel}>{label}</Text>
      <View style={styles.statusValueWrap}>
        {state && <View style={[styles.statusDot, { backgroundColor: color }]} />}
        <Text style={[styles.statusValue, { color }]} numberOfLines={1}>{value}</Text>
      </View>
    </View>
  );
}

export default function AppServSettings() {
  const role = useAuthStore((state) => state.role);
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const isAdmin = role === 'admin';
  const statusQuery = useSystemStatus(isAdmin);
  const jobsQuery = useDailyJobRuns(isAdmin);
  const runJobs = useRunDailyJobs();
  const system = statusQuery.data;

  const refresh = () => {
    statusQuery.refetch();
    jobsQuery.refetch();
  };

  const confirmRun = () => {
    showDialog('Run daily pipeline', 'Run the pipeline for yesterday in the target timezone?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Run',
        onPress: async () => {
          try {
            await runJobs.mutateAsync(undefined);
            showDialog('Pipeline completed', 'The execution was added to the history.');
          } catch (error) {
            showDialog('Pipeline failed', error instanceof Error ? error.message : 'Unable to run the pipeline.');
          }
        },
      },
    ]);
  };

  const confirmLogout = () => {
    showDialog('Logout', 'Do you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: logout },
    ]);
  };

  return (
    <DrawerScreenBase
      title="App & Server"
      subtitle={user?.email}
      rightAction={isAdmin ? (
        <TouchableOpacity style={styles.iconButton} onPress={refresh} accessibilityLabel="Refresh status">
          <Ionicons name="refresh" size={21} color={Colors.primary} />
        </TouchableOpacity>
      ) : undefined}
    >
      <ScrollView contentContainerStyle={styles.content}>
        {/* Nothing on this screen changes a setting: values come from the app build and the
            server configuration. Only the admin actions (daily pipeline) do something. */}
        <View style={styles.readOnlyNotice} accessibilityRole="text">
          <Ionicons name="lock-closed-outline" size={18} color={Colors.text.secondary} />
          <Text style={styles.readOnlyText}>
            {isAdmin ? 'Settings are read-only. Admin actions below.' : 'Settings are read-only.'}
          </Text>
        </View>

        {isAdmin && (
          <>
            <Text style={styles.sectionLabel}>SYSTEM STATUS</Text>
            {statusQuery.isLoading ? (
              <ActivityIndicator color={Colors.primary} style={styles.loader} />
            ) : statusQuery.isError || !system ? (
              <TouchableOpacity style={styles.errorRow} onPress={() => statusQuery.refetch()}>
                <Ionicons name="cloud-offline-outline" size={20} color={Colors.status.critical} />
                <Text style={styles.errorText}>Status unavailable. Tap to retry.</Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.group}>
                <StatusRow label="Overall" value={system.status}
                  state={system.status === 'healthy' ? 'good' : system.status === 'unhealthy' ? 'bad' : 'warning'} />
                <StatusRow label="Database"
                  value={system.database.latency_ms === null ? system.database.status : system.database.status + ' · ' + system.database.latency_ms.toFixed(1) + ' ms'}
                  state={system.database.status === 'up' ? 'good' : 'bad'} />
                <StatusRow label="ML model" value={system.model.status}
                  state={system.model.status === 'loaded' ? 'good' : 'bad'} />
                <StatusRow label="Schema" value={system.schema.revision ?? 'unknown'}
                  state={system.schema.revision ? 'good' : 'warning'} />
                <StatusRow label="Scheduler" value={system.scheduler.running ? 'running' : system.scheduler.enabled ? 'stopped' : 'disabled'}
                  state={system.scheduler.running ? 'good' : system.scheduler.enabled ? 'bad' : 'warning'} />
                <StatusRow label="Target timezone" value={system.target_timezone} />
              </View>
            )}

            <View style={styles.sectionHeading}>
              <Text style={styles.sectionLabel}>DAILY PIPELINE</Text>
              <TouchableOpacity style={[styles.runButton, runJobs.isPending && styles.disabled]}
                onPress={confirmRun} disabled={runJobs.isPending}>
                {runJobs.isPending
                  ? <ActivityIndicator size="small" color={Colors.onPrimary} />
                  : <Ionicons name="play" size={14} color={Colors.onPrimary} />}
                <Text style={styles.runText}>Run</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.group}>
              {jobsQuery.isLoading ? (
                <ActivityIndicator color={Colors.primary} style={styles.loader} />
              ) : (jobsQuery.data?.runs.length ?? 0) === 0 ? (
                <Text style={styles.emptyText}>No recorded executions.</Text>
              ) : jobsQuery.data?.runs.slice(0, 10).map((run) => {
                const color = run.status === 'success'
                  ? Colors.status.healthy
                  : run.status === 'failed'
                    ? Colors.status.critical
                    : Colors.status.warning;
                return (
                  <View key={run.id} style={styles.jobRow}>
                    <View style={[styles.jobIcon, { backgroundColor: color + '20' }]}>
                      <Ionicons name={run.status === 'success' ? 'checkmark' : run.status === 'failed' ? 'close' : 'hourglass-outline'}
                        size={17} color={color} />
                    </View>
                    <View style={styles.jobBody}>
                      <Text style={styles.jobTitle}>{run.target_date} · {run.trigger_source}</Text>
                      <Text style={styles.jobMeta}>{format(new Date(run.started_at), 'MMM d, HH:mm')} · {run.timezone_name}</Text>
                      {run.error_message ? <Text style={styles.jobError} numberOfLines={2}>{run.error_message}</Text> : null}
                    </View>
                    <Text style={[styles.jobStatus, { color }]}>{run.status}</Text>
                  </View>
                );
              })}
            </View>
          </>
        )}

        <Text style={styles.sectionLabel}>CONNECTION</Text>
        <View style={styles.group}>
          <StatusRow label="API server" value={Config.API_BASE_URL} />
          <TouchableOpacity style={styles.linkRow}
            onPress={() => Linking.openURL(Config.API_BASE_URL.replace('/api/v1', '') + '/docs')}>
            <Ionicons name="document-text-outline" size={18} color={Colors.primary} />
            <Text style={styles.linkText}>Open API documentation</Text>
            <Ionicons name="open-outline" size={17} color={Colors.text.muted} />
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionLabel}>APPLICATION</Text>
        <View style={styles.group}>
          <StatusRow label="Version" value="1.0.0" />
          <StatusRow label="Backend" value="FastAPI + PostgreSQL" />
          <StatusRow label="Map refresh" value={Config.MAP_REFRESH_INTERVAL / 1000 + ' seconds'} />
        </View>

        <TouchableOpacity style={styles.logoutButton} onPress={confirmLogout}>
          <Ionicons name="log-out-outline" size={19} color={Colors.status.critical} />
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>
      </ScrollView>
    </DrawerScreenBase>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.base, paddingBottom: Spacing['3xl'] },
  readOnlyNotice: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: Spacing.base,
    borderRadius: 14, borderWidth: 1, borderColor: Colors.severity.info + '30', backgroundColor: Colors.severity.info + '0F',
  },
  readOnlyText: { flex: 1, color: Colors.text.secondary, fontSize: Typography.sm, fontWeight: '600' },
  sectionLabel: { fontSize: Typography.xs, fontWeight: '700', color: Colors.text.muted, letterSpacing: 0.5, marginTop: Spacing.lg, marginBottom: Spacing.sm, marginLeft: Spacing.xs },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: Spacing.lg },
  group: { borderRadius: 16, borderWidth: 1, borderColor: Colors.border.default, backgroundColor: Colors.bg.card, overflow: 'hidden' },
  statusRow: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.md, paddingHorizontal: Spacing.base, borderBottomWidth: 1, borderColor: Colors.bg.elevated },
  statusLabel: { color: Colors.text.secondary, fontSize: Typography.sm },
  statusValueWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: Spacing.xs },
  statusValue: { maxWidth: '80%', textAlign: 'right', color: Colors.text.primary, fontSize: Typography.sm, fontWeight: '600' },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  iconButton: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  loader: { margin: Spacing.lg },
  errorRow: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: Spacing.md, borderRadius: 14, borderWidth: 1, borderColor: Colors.status.critical + '40', backgroundColor: Colors.status.critical + '0D' },
  errorText: { color: Colors.text.secondary, fontSize: Typography.sm },
  runButton: { height: 36, minWidth: 72, paddingHorizontal: Spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.xs, borderRadius: Radius.md, backgroundColor: Colors.primary },
  runText: { color: Colors.onPrimary, fontSize: Typography.sm, fontWeight: '600' },
  disabled: { opacity: 0.6 },
  jobRow: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: Spacing.md, padding: Spacing.md, borderBottomWidth: 1, borderColor: Colors.bg.elevated },
  jobIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  jobBody: { flex: 1 },
  jobTitle: { color: Colors.text.primary, fontSize: Typography.base, fontWeight: '600' },
  jobMeta: { color: Colors.text.secondary, fontSize: Typography.sm, marginTop: 2 },
  jobError: { color: Colors.status.critical, fontSize: Typography.xs, marginTop: 3 },
  jobStatus: { fontSize: Typography.xs, fontWeight: '700' },
  emptyText: { color: Colors.text.muted, fontSize: Typography.sm, padding: Spacing.md, textAlign: 'center' },
  linkRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingHorizontal: Spacing.base },
  linkText: { flex: 1, color: Colors.text.primary, fontSize: Typography.base, fontWeight: '500' },
  logoutButton: { height: 48, marginTop: Spacing.xl, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, borderRadius: 14, borderWidth: 1, borderColor: Colors.status.critical + '40', backgroundColor: Colors.status.critical + '0D' },
  logoutText: { color: Colors.status.critical, fontSize: Typography.base, fontWeight: '600' },
});
