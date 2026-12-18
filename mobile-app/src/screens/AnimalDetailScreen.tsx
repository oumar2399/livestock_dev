/**
 * AnimalDetailScreen - Full animal profile
 * General info + GPS position + activity chart + daily time budget
 */
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { useRoute, useNavigation, RouteProp } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { LineChart, PieChart } from 'react-native-gifted-charts';
import { format, parseISO } from 'date-fns';
import { useQueryClient } from '@tanstack/react-query';

import { AnimalsStackParamList, ActivityState, TelemetryRecord } from '../types';
import { useAnimal } from '../hooks/useAnimals';
import { useFarmDevices } from '../hooks/useDevices';
import { useAuthStore } from '../store/authStore';
import TransferAnimalModal from '../components/TransferAnimalModal';
import { useTelemetryHistory, useTelemetryLatest } from '../hooks/useTelemetry';
import { useSubmitPredictionFeedback } from '../hooks/useFeedback';
import { useActivitySummary, ActivityBudgetItem } from '../hooks/useActivity';
import { useAnimalLocation } from '../hooks/useLocations';
import { useFarmStore } from '../store/farmStore';
import { Colors, Radius, Spacing, Typography } from '../constants/config';
import apiClient from '../api/client';
import {
  animalStatusColor,
  animalStatusLabel,
  animalAge,
  animalSexLabel,
  formatWeight,
  formatDate,
  formatTemperature,
  formatDeviceTemperature,
  formatBattery,
  evaluateFreshness,
  animalCollarStatus,
  activityStateColor,
  activityStateLabel,
  batteryColor,
  batteryIcon,
  timeAgo,
  formatCoords,
  isRecentUpdate,
  confidenceColor,
} from '../utils/helpers';
import {
  ScreenHeader,
  LoadingState,
  ErrorState,
  EmptyState,
  InfoRow,
  StatusBadge,
} from '../components/ui';
import { showApiError } from '../utils/apiErrors';
import { isGone } from '../api/queryPolicy';
import { showDialog } from '../components/dialog';
import AppModal, { ModalButton } from '../components/AppModal';
import { BEHAVIOR_CORRECTIONS, CorrectionCode, correctionLabel } from '../utils/feedbackLabels';

// ─── Constants ────────────────────────────────────────────────────────────────

const PERIOD_OPTIONS = [
  { label: '6h',  hours: 6   },
  { label: '24h', hours: 24  },
  { label: '7d',  hours: 168 },
];

const BUDGET_COLORS = {
  Active:  Colors.status.healthy,   // green — matches config.ts
  Resting: Colors.severity.info,   // blue  — matches config.ts
};

const BUDGET_LABELS = {
  Active:  'Active',
  Resting: 'Resting',
};

// ─── Activity Chart ───────────────────────────────────────────────────────────

function ActivityChart({ records }: { records: TelemetryRecord[] }) {
  if (!records.length) {
    return (
      <View style={styles.noDataChart}>
        <Ionicons name="bar-chart-outline" size={32} color={Colors.text.muted} />
        <Text style={styles.noDataText}>No data available</Text>
      </View>
    );
  }

  const step = Math.ceil(records.length / 5);

  const chartData = records.map((r, i) => ({
    value: parseFloat(r.activity.toFixed(3)),
    label: i % step === 0 ? format(new Date(r.time), 'HH:mm') : '',
    labelTextStyle: { color: Colors.text.muted, fontSize: 9 },
  }));

  return (
    <LineChart
      data={chartData}
      height={130}
      curved
      areaChart
      color={Colors.primary}
      startFillColor={Colors.primary + '50'}
      endFillColor={Colors.primary + '05'}
      thickness={2}
      hideDataPoints
      xAxisColor={Colors.border.default}
      yAxisColor={Colors.border.default}
      yAxisTextStyle={{ color: Colors.text.muted, fontSize: 9 }}
      rulesColor={Colors.border.default}
      rulesType="dashed"
      noOfSections={4}
      initialSpacing={0}
      endSpacing={8}
      adjustToWidth
    />
  );
}

// ─── Daily Time Budget (Pie Chart) ────────────────────────────────────────────

function ActivityBudgetChart({ animalId }: { animalId: number }) {
  const { data, isLoading, isError, error } = useActivitySummary(animalId);

  if (isLoading) {
    return (
      <View style={styles.chartLoading}>
        <Text style={styles.chartLoadingText}>Loading budget…</Text>
      </View>
    );
  }

  if (isError || !data) {
    return (
      <View style={styles.noDataChart}>
        <Ionicons name="pie-chart-outline" size={32} color={Colors.text.muted} />
        <Text style={styles.noDataText}>No data for today</Text>
      </View>
    );
  }

  const pieData = (
    Object.entries(data.budget) as [keyof typeof BUDGET_COLORS, ActivityBudgetItem][]
  )
    .filter(([, item]) => item.percentage > 0)
    .map(([state, item]) => ({
      value: item.percentage,
      color: BUDGET_COLORS[state],
      text: '',
    }));

  return (
    <View>
      {/* Pie */}
      <View style={{ alignItems: 'center' }}>
        <PieChart
          data={pieData}
          donut
          radius={90}
          innerRadius={55}
          innerCircleColor={Colors.bg.card}
        />
      </View>

      {/* Legend */}
      <View style={styles.budgetLegend}>
        {(
          Object.entries(data.budget) as [keyof typeof BUDGET_COLORS, ActivityBudgetItem][]
        ).map(([state, item]) => (
          <View key={state} style={styles.budgetLegendRow}>
            <View style={styles.budgetLegendLeft}>
              <View style={[styles.dot, { backgroundColor: BUDGET_COLORS[state] }]} />
              <Text style={styles.budgetLabel}>{BUDGET_LABELS[state]}</Text>
            </View>
            <Text style={styles.budgetMinutes}>{item.minutes} min</Text>
            <Text style={[styles.budgetPct, { color: BUDGET_COLORS[state] }]}>
              {item.percentage}%
            </Text>
          </View>
        ))}
      </View>

      {/* Meta */}
      <Text style={styles.budgetMeta}>
        {data.total_records} records · {data.duration_hours}h coverage
      </Text>
    </View>
  );
}

// ─── Screen ───────────────────────────────────────────────────────────────────

type RouteProps = RouteProp<AnimalsStackParamList, 'AnimalDetail'>;

export default function AnimalDetailScreen() {
  const route      = useRoute<RouteProps>();
  const navigation = useNavigation<any>();
  const queryClient = useQueryClient();
  const { animalId } = route.params;
  const currentFarm = useFarmStore((state) =>
    state.farms.find((farm) => farm.id === state.currentFarmId),
  );
  const canEditAnimals = currentFarm?.permissions.includes('edit_animals') ?? false;
  // Behaviour feedback confirms the model: owner and farmer (not the vet, whose
  // conclusion is the case status).
  const canGiveFeedback = currentFarm?.permissions.includes('give_feedback') ?? false;
  // Transfers between farms are done by the platform admin only.
  const isAdmin = useAuthStore((state) => state.role) === 'admin';
  const allFarms = useFarmStore((state) => state.farms);
  const [showTransfer, setShowTransfer] = useState(false);

  const [historyHours, setHistoryHours] = useState(24);
  const [showCorrectionModal, setShowCorrectionModal] = useState(false);
  const [selectedCorrection, setSelectedCorrection] = useState<CorrectionCode>('resting');
  const [submittedVerdict, setSubmittedVerdict] = useState<'correct' | 'incorrect' | null>(null);
  const [submittedCorrection, setSubmittedCorrection] = useState<string | null>(null);
  const [submittedTime, setSubmittedTime] = useState<string | null>(null);

  const submitFeedbackMutation = useSubmitPredictionFeedback();

  const handleDelete = (animalName: string) => {
    showDialog(
      'Delete Animal',
      `Delete ${animalName}? All its data (telemetry, alerts) will be permanently deleted.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiClient.delete(`/animals/${animalId}`);
              queryClient.invalidateQueries({ queryKey: ['animals'] });
              // Go back to the existing list: navigate() would push a new one and keep this
              // deleted animal's screen mounted (and polling) underneath.
              navigation.popTo('AnimalsList');
            } catch (error) {
              showApiError(error, 'Could not delete', 'Failed to delete the animal');
            }
          },
        },
      ]
    );
  };

  const animalQuery  = useAnimal(animalId);
  const historyQuery = useTelemetryHistory(animalId, historyHours);
  const positionQuery = useTelemetryLatest({ animal_id: animalId, limit: 1 });
  const devicesQuery = useFarmDevices();
  const locationQuery = useAnimalLocation(animalId);
  const position = positionQuery.data?.[0];
  const location = locationQuery.data;

  const animal      = animalQuery.data;
  const history = historyQuery.data ?? [];
  const records = history.filter((record) => record.behavior_eligible !== false);
  const newest = history[history.length - 1];
  const latestRecord = newest?.behavior_eligible === false ? undefined : newest;

  console.log('=== DEBUG ===');
  console.log('records count:', records.length);
  console.log('latestRecord:', latestRecord);
  console.log('historyQuery status:', historyQuery.status);
  console.log('historyQuery error:', historyQuery.error);

  useEffect(() => {
    // Reset feedback state whenever a new telemetry record arrives
    setSubmittedVerdict(null);
    setSubmittedCorrection(null);
  }, [latestRecord?.time]);

  const onRefresh = () => {
    setSubmittedVerdict(null);
    setSubmittedCorrection(null);
    animalQuery.refetch();
    historyQuery.refetch();
    positionQuery.refetch();
    locationQuery.refetch();
  };

  if (animalQuery.isLoading) return <LoadingState message="Loading animal profile…" />;
  if (isGone(animalQuery.error)) {
    // Deleted, transferred or no longer readable: nothing to retry, offer the way back.
    return (
      <EmptyState
        icon="alert-circle-outline"
        title="This animal no longer exists"
        message="It may have been deleted or moved to another farm."
        action={{ label: 'Back to the herd', onPress: () => navigation.popTo('AnimalsList') }}
      />
    );
  }
  if (animalQuery.isError || !animal) {
    return <ErrorState message="Animal not found" onRetry={() => animalQuery.refetch()} />;
  }

  const statusColor  = animalStatusColor(animal.status);
  const freshness    = evaluateFreshness({
    telemetryTime: latestRecord?.time ?? animal.last_update,
    positionTime: position?.position_time,
    latitude: position?.latitude,
    longitude: position?.longitude,
    satellites: latestRecord?.satellites,
    deviceStatus: position?.device_status ?? 'unknown',
    battery: latestRecord?.battery,
  });
  const currentState = latestRecord?.activity_state as ActivityState | null;
  // Collar (device) status, shown separately from the animal's own status.
  const collar = animalCollarStatus(animal.assigned_device, devicesQuery.data, position?.device_status);

  // Search backwards for the most recent record that has NOT been annotated yet
  const unannotatedRecord = [...records].reverse().find(
    (r) => !r.has_feedback && !(submittedVerdict && submittedTime === r.time)
  );

  // Target record for feedback (prioritize unannotated, fall back to newest)
  const targetFeedbackRecord = unannotatedRecord ?? latestRecord;

  const isTargetAnnotated = Boolean(
    targetFeedbackRecord?.has_feedback ||
    (submittedVerdict && submittedTime === targetFeedbackRecord?.time)
  );
  const activeVerdict = targetFeedbackRecord?.feedback_verdict || (submittedTime === targetFeedbackRecord?.time ? submittedVerdict : null);
  const activeCorrection = targetFeedbackRecord?.feedback_correction || (submittedTime === targetFeedbackRecord?.time ? submittedCorrection : null);
  const formattedRecordTime = targetFeedbackRecord?.time
    ? format(parseISO(targetFeedbackRecord.time), 'dd/MM/yyyy HH:mm:ss')
    : '–';

  // Sends the stable code (e.g. "grazing"), never the displayed label.
  const submitCorrection = () => {
    if (!targetFeedbackRecord) return;
    submitFeedbackMutation.mutate(
      {
        animal_id: animal.id,
        telemetry_time: targetFeedbackRecord.time,
        verdict: 'incorrect',
        correction: selectedCorrection,
      },
      {
        onSuccess: () => {
          setSubmittedVerdict('incorrect');
          setSubmittedCorrection(selectedCorrection);
          setSubmittedTime(targetFeedbackRecord.time);
          setShowCorrectionModal(false);
          queryClient.invalidateQueries({ queryKey: ['telemetry'] });
        },
      }
    );
  };

  return (
    // ScreenHeader already adds the top safe area: no second inset here.
    <View style={styles.screen}>
      <ScreenHeader
        title={animal.name}
        subtitle={`${animal.official_id ? `#${animal.official_id} · ` : ''}${animal.breed ?? animal.species}`}
        onBack={() => navigation.goBack()}
        rightAction={canEditAnimals ? (
          <TouchableOpacity
            style={styles.editBtn}
            onPress={() => navigation.navigate('AnimalForm', { animalId: animal.id })}
          >
            <Ionicons name="create-outline" size={20} color={Colors.text.primary} />
          </TouchableOpacity>
        ) : undefined}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={animalQuery.isRefetching}
            onRefresh={onRefresh}
            tintColor={Colors.primary}
          />
        }
      >
        {/* ── Hero ─────────────────────────────────── */}
        <View style={styles.heroCard}>
          <View style={[styles.heroAvatar, { backgroundColor: statusColor + '20' }]}>
            <Text style={[styles.heroAvatarText, { color: statusColor }]}>
              {animal.name[0].toUpperCase()}
            </Text>
          </View>
          <View style={styles.heroInfo}>
            <Text style={styles.heroName}>{animal.name}</Text>
            <View style={styles.heroBadges}>
              <StatusBadge label={`Animal: ${animalStatusLabel(animal.status)}`} color={statusColor} />
              <StatusBadge label={collar.label} color={collar.color} />
              <StatusBadge label={freshness.telemetryLabel} color={freshness.telemetryColor} />
              {freshness.telemetryFreshness === 'recent' && currentState && (
                <StatusBadge
                  label={latestRecord?.predicted_behavior
                    ? `Behaviour: ${latestRecord.predicted_behavior} (${(latestRecord.behavior_confidence! * 100).toFixed(0)}%)`
                    : `Behaviour: ${activityStateLabel(currentState)}`}
                  color={latestRecord?.behavior_confidence
                    ? confidenceColor(latestRecord.behavior_confidence)
                    : activityStateColor(currentState)}
                />
              )}
            </View>
          </View>
          {latestRecord && (
            <View style={styles.heroBattery}>
              <Ionicons
                name={batteryIcon(latestRecord.battery) as any}
                size={20}
                color={freshness.batteryColor}
              />
              <Text style={[styles.heroBatteryText, { color: freshness.batteryColor }]}>
                {freshness.batteryLabel}
              </Text>
            </View>
          )}
        </View>

        {/* ── AI Behavior Feedback Card ─────────────── */}
        {targetFeedbackRecord && canGiveFeedback && (
          <View style={styles.feedbackCard}>
            <View style={styles.feedbackHeader}>
              <Ionicons name="sparkles-outline" size={16} color={Colors.primary} />
              <Text style={styles.feedbackTitle}>Field Behavior Feedback</Text>
            </View>

            <Text style={styles.feedbackSub}>
              Predicted: <Text style={{ fontWeight: '700', color: Colors.text.primary }}>{targetFeedbackRecord.predicted_behavior ?? targetFeedbackRecord.activity_state ?? 'Active'}</Text>
              {'  '}·{'  '}
              Reading of <Text style={{ fontWeight: '700', color: Colors.text.primary }}>{formattedRecordTime}</Text>
            </Text>

            {isTargetAnnotated ? (
              <View style={styles.feedbackConfirmedContainer}>
                <View style={styles.feedbackConfirmed}>
                  <Ionicons name="checkmark-circle" size={18} color={Colors.status.healthy} />
                  <Text style={styles.feedbackConfirmedText}>
                    Feedback saved ({activeVerdict === 'correct' ? 'Confirmed 👍' : `Correction: ${correctionLabel(activeCorrection)}`})
                  </Text>
                </View>
                <Text style={styles.feedbackWaitText}>
                  All available telemetry records annotated. Waiting for new data...
                </Text>
              </View>
            ) : (
              <View style={styles.feedbackActions}>
                <TouchableOpacity
                  style={[styles.feedbackBtn, styles.feedbackBtnSuccess]}
                  disabled={submitFeedbackMutation.isPending}
                  onPress={() => {
                    submitFeedbackMutation.mutate(
                      {
                        animal_id: animal.id,
                        telemetry_time: targetFeedbackRecord.time,
                        verdict: 'correct',
                      },
                      {
                        onSuccess: () => {
                          setSubmittedVerdict('correct');
                          setSubmittedTime(targetFeedbackRecord.time);
                          queryClient.invalidateQueries({ queryKey: ['telemetry'] });
                        },
                      }
                    );
                  }}
                >
                  <Ionicons name="thumbs-up-outline" size={16} color={Colors.status.healthy} />
                  <Text style={styles.feedbackBtnTextSuccess}>Confirm 👍</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.feedbackBtn, styles.feedbackBtnDanger]}
                  disabled={submitFeedbackMutation.isPending}
                  onPress={() => setShowCorrectionModal(true)}
                >
                  <Ionicons name="thumbs-down-outline" size={16} color={Colors.severity.critical} />
                  <Text style={styles.feedbackBtnTextDanger}>Incorrect 👎</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}

        {/* ── GPS Position ─────────────────────────── */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="location-outline" size={18} color={Colors.primary} />
            <Text style={styles.cardTitle}>GPS Position</Text>
            <View style={{ marginLeft: 'auto' }}>
              <StatusBadge
                label={
                  location?.freshness === 'recent'
                    ? 'Recent (<5m)'
                    : location?.freshness === 'stale'
                    ? 'Stale (<30m)'
                    : freshness.gpsLabel
                }
                color={
                  location?.freshness === 'recent'
                    ? Colors.status.healthy
                    : location?.freshness === 'stale'
                    ? Colors.status.warning
                    : freshness.gpsColor
                }
              />
            </View>
          </View>

          {location && (!location.position_is_animal || location.device_status === 'lost') && (
            <View style={styles.lostCollarBanner}>
              <Ionicons name="warning-outline" size={16} color={Colors.status.warning} />
              <Text style={styles.lostCollarText}>
                {location.device_status === 'lost'
                  ? 'Collar reported lost — position of the equipment only, not the animal.'
                  : 'Equipment only — position is not guaranteed to be the animal’s.'}
              </Text>
            </View>
          )}

          <Text style={styles.coordText}>
            {formatCoords(
              location?.latitude ?? position?.latitude ?? null,
              location?.longitude ?? position?.longitude ?? null,
            )}
          </Text>

          <View style={styles.gpsTimestamps}>
            <View style={styles.gpsMetaRow}>
              <Text style={styles.gpsMetaLabel}>Position fix:</Text>
              <Text style={styles.gpsMetaValue}>
                {location?.position_time
                  ? `${format(parseISO(location.position_time), 'dd/MM/yyyy HH:mm')} (${timeAgo(location.position_time)})`
                  : position?.position_time
                  ? `${timeAgo(position.position_time)}`
                  : 'No position'}
              </Text>
            </View>
            <View style={styles.gpsMetaRow}>
              <Text style={styles.gpsMetaLabel}>Last telemetry:</Text>
              <Text style={styles.gpsMetaValue}>
                {latestRecord?.time
                  ? `${format(parseISO(latestRecord.time), 'dd/MM/yyyy HH:mm')} (${timeAgo(latestRecord.time)})`
                  : animal.last_update
                  ? timeAgo(animal.last_update)
                  : 'No data received'}
              </Text>
            </View>
          </View>

          {(location?.latitude != null || position?.latitude != null) && (
            <TouchableOpacity
              style={styles.locateMapBtn}
              onPress={() => navigation.navigate('Map', { focusAnimalId: animal.id, showTrack: true })}
              activeOpacity={0.7}
            >
              <Ionicons name="navigate-outline" size={16} color={Colors.onPrimary} />
              <Text style={styles.locateMapBtnText}>Locate & show the track on the map</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* ── Information ─────────────────────────── */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="information-circle-outline" size={18} color={Colors.primary} />
            <Text style={styles.cardTitle}>Information</Text>
          </View>
          <InfoRow label="Identifier"    value={animal.official_id ?? '–'}               icon="barcode-outline"       />
          <InfoRow label="Species"       value={animal.species}                           icon="paw-outline"           />
          <InfoRow label="Breed"         value={animal.breed ?? '–'}                     icon="leaf-outline"          />
          <InfoRow label="Gender"        value={animalSexLabel(animal.sex)}               icon="male-female-outline"   />
          <InfoRow label="Age"           value={animalAge(animal.birth_date)}             icon="calendar-outline"      />
          <InfoRow label="Weight"        value={formatWeight(animal.weight)}              icon="scale-outline"         />
          <InfoRow label="Animal status" value={animalStatusLabel(animal.status)}         icon="heart-outline"         />
          <InfoRow label="Device"        value={animal.assigned_device ?? 'Not assigned'} icon="hardware-chip-outline" />
          <InfoRow label="Collar status" value={collar.label}                             icon="pulse-outline"         />
          <InfoRow label="Registered on" value={formatDate(animal.created_at)}            icon="time-outline"          last />
        </View>

        {isAdmin && (
          <TouchableOpacity style={styles.transferBtn} onPress={() => setShowTransfer(true)}>
            <Ionicons name="swap-horizontal-outline" size={18} color={Colors.primary} />
            <Text style={styles.transferBtnText}>Transfer to another farm</Text>
          </TouchableOpacity>
        )}
        {isAdmin && (
          <TransferAnimalModal
            visible={showTransfer}
            animal={animal}
            farms={allFarms}
            onClose={() => setShowTransfer(false)}
            onTransferred={() => {
              setShowTransfer(false);
              // Every view of this animal (herd, map, alerts, devices) changes farm.
              void queryClient.invalidateQueries();
              navigation.popTo('AnimalsList');
            }}
          />
        )}

        {/* ── Activity Chart ───────────────────────── */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="pulse-outline" size={18} color={Colors.primary} />
            <Text style={styles.cardTitle}>Activity</Text>
            <View style={styles.periodSelector}>
              {PERIOD_OPTIONS.map((opt) => (
                <TouchableOpacity
                  key={opt.hours}
                  style={[styles.periodBtn, historyHours === opt.hours && styles.periodBtnActive]}
                  onPress={() => setHistoryHours(opt.hours)}
                >
                  <Text style={[styles.periodText, historyHours === opt.hours && styles.periodTextActive]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          {historyQuery.isLoading ? (
            <View style={styles.chartLoading}>
              <Text style={styles.chartLoadingText}>Loading data…</Text>
            </View>
          ) : (
            <ActivityChart records={records} />
          )}
        </View>

        {/* ── Daily Time Budget ────────────────────── */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="pie-chart-outline" size={18} color={Colors.primary} />
            <Text style={styles.cardTitle}>Daily Time Budget</Text>
          </View>
          <ActivityBudgetChart animalId={animalId} />
        </View>

        {/* ── Latest Sensor Reading ────────────────── */}
        {latestRecord && (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Ionicons name="hardware-chip-outline" size={18} color={Colors.primary} />
              <Text style={styles.cardTitle}>Latest Sensor Reading</Text>
            </View>
            <InfoRow label="Raw Activity" value={`${latestRecord.activity.toFixed(3)} g`}  icon="pulse-outline"       />
            {latestRecord?.predicted_behavior && (
              <InfoRow
                label="ML Prediction"
                value={`${latestRecord.predicted_behavior} (${(latestRecord.behavior_confidence! * 100).toFixed(1)}%)`}
                icon="analytics-outline"
              />
            )}
            {latestRecord.temperature != null && (
              <InfoRow label="Device Enclosure Temp" value={formatDeviceTemperature(latestRecord.temperature)} icon="thermometer-outline" />
            )}
            {latestRecord.speed != null && latestRecord.speed >= 0 && (
              <InfoRow label="GPS Speed"  value={`${latestRecord.speed.toFixed(1)} km/h`}  icon="speedometer-outline" />
            )}
            {latestRecord.satellites != null && (
              <InfoRow label="Satellites" value={String(latestRecord.satellites)}           icon="planet-outline"      />
            )}
            <InfoRow label="Battery"      value={freshness.batteryLabel}                    icon="battery-half-outline" last />
          </View>
        )}

        {/* ── Delete ───────────────────────────────── */}
        {canEditAnimals && (
          <TouchableOpacity
            style={styles.deleteBtn}
            onPress={() => handleDelete(animal.name)}
          >
            <Ionicons name="trash-outline" size={18} color={Colors.severity.critical} />
            <Text style={styles.deleteBtnText}>Delete this animal</Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      {/* ── Behavior Correction Modal ───────────────── */}
      <AppModal
        visible={showCorrectionModal}
        title="Specify Real Behavior"
        subtitle={`What was ${animal.name} actually doing?`}
        onClose={() => setShowCorrectionModal(false)}
        primaryAction={{ label: 'Submit', onPress: submitCorrection, busy: submitFeedbackMutation.isPending }}
        footer={(
          <>
            <ModalButton label="Cancel" kind="secondary" onPress={() => setShowCorrectionModal(false)} />
            <ModalButton label="Submit" onPress={submitCorrection} busy={submitFeedbackMutation.isPending} />
          </>
        )}
      >
        {BEHAVIOR_CORRECTIONS.map((opt) => (
          <TouchableOpacity
            key={opt.code}
            accessibilityRole="radio"
            accessibilityState={{ checked: selectedCorrection === opt.code }}
            style={[
              styles.optionRow,
              selectedCorrection === opt.code && styles.optionRowSelected,
            ]}
            onPress={() => setSelectedCorrection(opt.code)}
          >
            <Ionicons
              name={selectedCorrection === opt.code ? 'radio-button-on' : 'radio-button-off'}
              size={18}
              color={selectedCorrection === opt.code ? Colors.primary : Colors.text.muted}
            />
            <Text
              style={[
                styles.optionText,
                selectedCorrection === opt.code && styles.optionTextSelected,
              ]}
            >
              {opt.label}
            </Text>
          </TouchableOpacity>
        ))}
      </AppModal>
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  transferBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.xs,
    minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: Colors.border.default,
    backgroundColor: Colors.bg.card,
    marginHorizontal: Spacing.lg, marginBottom: Spacing.md,
  },
  transferBtnText: { color: Colors.text.primary, fontWeight: '600', fontSize: Typography.base },
  screen:  { flex: 1, backgroundColor: Colors.bg.primary },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.xs, paddingBottom: Spacing['3xl'], gap: Spacing.base },

  // Hero
  heroCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: Colors.bg.card, borderRadius: 18,
    padding: Spacing.base, gap: 14,
    borderWidth: 1, borderColor: Colors.border.default,
  },
  heroAvatar:     { width: 60, height: 60, borderRadius: Radius.full, alignItems: 'center', justifyContent: 'center' },
  heroAvatarText: { fontWeight: '700', fontSize: 22 },
  heroInfo:       { flex: 1 },
  heroName:       { fontSize: Typography.xl, lineHeight: 30, fontWeight: '700', color: Colors.text.primary, marginBottom: Spacing.xs },
  heroBadges:     { flexDirection: 'row', gap: Spacing.xs, flexWrap: 'wrap' },
  heroBattery:    { alignItems: 'center', gap: 2 },
  heroBatteryText: { fontSize: Typography.xs, fontWeight: '700' },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.primary, marginLeft: 'auto' },

  // Card
  card: {
    backgroundColor: Colors.bg.card, borderRadius: 18,
    padding: Spacing.base, borderWidth: 1, borderColor: Colors.border.default,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginBottom: Spacing.md },
  cardTitle:  { fontSize: Typography.base + 1, fontWeight: '600', color: Colors.text.primary, flex: 1 },

  // GPS
  coordText: { fontSize: Typography.base, color: Colors.text.secondary, fontFamily: 'monospace', marginBottom: 4 },
  coordMeta: { fontSize: Typography.xs, color: Colors.text.muted },

  // Chart shared
  noDataChart:      { height: 120, alignItems: 'center', justifyContent: 'center', gap: Spacing.sm },
  noDataText:       { fontSize: Typography.sm, color: Colors.text.muted },
  chartLoading:     { height: 120, alignItems: 'center', justifyContent: 'center' },
  chartLoadingText: { color: Colors.text.muted, fontSize: Typography.sm },

  // Period selector
  periodSelector:  { flexDirection: 'row', backgroundColor: Colors.bg.elevated, borderRadius: Radius.full, padding: 3 },
  periodBtn:       { paddingHorizontal: 10, minHeight: 28, justifyContent: 'center', borderRadius: Radius.full },
  periodBtnActive: { backgroundColor: Colors.primary },
  periodText:      { fontSize: Typography.xs, color: Colors.text.secondary, fontWeight: '600' },
  periodTextActive: { color: Colors.onPrimary },

  // Budget Temps
  budgetLegend:    { gap: Spacing.sm, marginTop: Spacing.sm },
  budgetLegendRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  budgetLegendLeft: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
  dot:             { width: 8, height: 8, borderRadius: 4 },
  budgetLabel:     { fontSize: Typography.sm, color: Colors.text.secondary },
  budgetMinutes:   { fontSize: Typography.sm, color: Colors.text.muted, width: 55, textAlign: 'right' },
  budgetPct:       { width: 40, fontSize: Typography.sm, fontWeight: '700', textAlign: 'right' },
  budgetMeta:      { fontSize: Typography.xs, color: Colors.text.muted, textAlign: 'center', marginTop: Spacing.sm },

  // Edit / Delete
  editBtn: {
    width: 44, height: 44, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center',
  },
  deleteBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: Spacing.sm, marginTop: Spacing.md, minHeight: 48,
    borderRadius: 14, borderWidth: 1,
    borderColor: Colors.severity.critical + '50',
    backgroundColor: Colors.severity.critical + '10',
  },
  deleteBtnText: { color: Colors.severity.critical, fontSize: Typography.sm, fontWeight: '600' },

  // Feedback Card
  feedbackCard: {
    backgroundColor: Colors.primaryMuted, borderRadius: 18,
    padding: Spacing.base, gap: Spacing.sm,
  },
  feedbackHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  feedbackTitle: { fontSize: Typography.base + 1, fontWeight: '600', color: Colors.text.primary },
  feedbackSub: { fontSize: Typography.sm + 1, lineHeight: 20, color: Colors.text.secondary },
  feedbackActions: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.xs },
  feedbackBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 6, minHeight: 44, borderRadius: 12, borderWidth: 1,
  },
  feedbackBtnSuccess: { backgroundColor: Colors.bg.card, borderColor: Colors.bg.card },
  feedbackBtnDanger: { backgroundColor: Colors.bg.card, borderColor: Colors.bg.card },
  feedbackBtnTextSuccess: { color: Colors.primaryDark, fontSize: Typography.sm + 1, fontWeight: '600' },
  feedbackBtnTextDanger: { color: Colors.severity.critical, fontSize: Typography.sm + 1, fontWeight: '600' },
  feedbackConfirmed: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, marginTop: Spacing.xs },
  feedbackConfirmedText: { fontSize: Typography.xs, color: Colors.status.healthy, fontWeight: '600' },
  feedbackConfirmedContainer: { gap: 4, marginTop: Spacing.xs },
  feedbackWaitText: { fontSize: Typography.xs, color: Colors.text.muted, fontStyle: 'italic' },

  // Correction options
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, minHeight: 44, paddingVertical: Spacing.sm },
  optionRowSelected: { backgroundColor: Colors.primaryMuted, borderRadius: Radius.md, paddingHorizontal: Spacing.sm },
  optionText: { fontSize: Typography.base, color: Colors.text.primary },
  optionTextSelected: { color: Colors.primary, fontWeight: '700' },

  // GPS card enhancements (Lot B)
  lostCollarBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.status.warning + '18',
    padding: Spacing.sm,
    borderRadius: Radius.md,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.status.warning + '40',
  },
  lostCollarText: {
    flex: 1,
    fontSize: Typography.xs,
    color: Colors.status.warning,
    fontWeight: '600',
  },
  gpsTimestamps: {
    marginTop: Spacing.xs,
    marginBottom: Spacing.sm,
    gap: 4,
  },
  gpsMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  gpsMetaLabel: {
    fontSize: Typography.xs,
    color: Colors.text.muted,
  },
  gpsMetaValue: {
    fontSize: Typography.xs,
    color: Colors.text.primary,
    fontWeight: '500',
  },
  locateMapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
    minHeight: 48,
    paddingHorizontal: Spacing.base,
    borderRadius: 14,
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  locateMapBtnText: {
    color: Colors.onPrimary,
    fontSize: Typography.base,
    fontWeight: '600',
  },
});
