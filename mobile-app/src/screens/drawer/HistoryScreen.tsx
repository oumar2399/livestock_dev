import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, FlatList, ScrollView, StyleSheet, Text,
  TouchableOpacity, View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { format, subDays } from 'date-fns';

import DrawerScreenBase from './DrawerScreenBase';
import { Colors, Radius, Spacing, Typography } from '../../constants/config';
import { useAnimals } from '../../hooks/useAnimals';
import { useAnimalTimeline } from '../../hooks/useHistory';
import { TimelineEventType, TimelineItem } from '../../types';
import { eventVisual } from '../../utils/timelineVisuals';
import SearchablePicker, { animalOption } from '../../components/SearchablePicker';

type Period = 7 | 30 | 0;

const EVENT_FILTERS: { value: TimelineEventType | null; label: string }[] = [
  { value: null, label: 'All' },
  { value: 'alert', label: 'Alerts' },
  { value: 'daily_summary', label: 'Summaries' },
  { value: 'prediction_feedback', label: 'Predictions' },
  { value: 'alert_feedback', label: 'Feedback' },
];

export default function HistoryScreen() {
  const animalsQuery = useAnimals({ page_size: 100 });
  const animals = useMemo(() => animalsQuery.data?.animals ?? [], [animalsQuery.data?.animals]);
  const [animalId, setAnimalId] = useState<number | null>(null);
  const [period, setPeriod] = useState<Period>(30);
  const [eventType, setEventType] = useState<TimelineEventType | null>(null);

  useEffect(() => {
    if (animalId === null && animals.length > 0) setAnimalId(animals[0].id);
    if (animalId !== null && animals.length > 0 && !animals.some((animal) => animal.id === animalId)) {
      setAnimalId(animals[0].id);
    }
  }, [animalId, animals]);

  const filters = useMemo(() => ({
    date_from: period ? format(subDays(new Date(), period), 'yyyy-MM-dd') : undefined,
    date_to: format(new Date(), 'yyyy-MM-dd'),
    event_type: eventType ? [eventType] : undefined,
    limit: 30,
  }), [eventType, period]);

  const timeline = useAnimalTimeline(animalId, filters);
  const events = timeline.data?.pages.flatMap((page) => page.items) ?? [];
  const selectedAnimal = animals.find((animal) => animal.id === animalId);

  const renderEvent = ({ item }: { item: TimelineItem }) => {
    const visual = eventVisual(item.event_type);
    return (
      <View style={styles.eventRow}>
        <View style={[styles.eventIcon, { backgroundColor: visual.color + '20' }]}>
          <Ionicons name={visual.icon as any} size={18} color={visual.color} />
        </View>
        <View style={styles.eventBody}>
          <View style={styles.eventHeading}>
            <Text style={styles.eventTitle} numberOfLines={2}>{item.title}</Text>
            <Text style={styles.eventTime}>{format(new Date(item.occurred_at), 'MMM d, HH:mm')}</Text>
          </View>
          {item.summary ? <Text style={styles.eventSummary}>{item.summary}</Text> : null}
        </View>
      </View>
    );
  };

  return (
    <DrawerScreenBase title="Animal History" subtitle={selectedAnimal?.name}>
      <View style={styles.screen}>
        {/* Animal: searchable by name, ear tag or ID */}
        <View style={styles.animalPicker}>
          <SearchablePicker
            label="Animal"
            placeholder="Select an animal"
            searchPlaceholder="Search by name, ear tag or ID"
            emptyText="No animal matches"
            options={animals.map(animalOption)}
            value={animalId}
            onChange={(value) => { if (value !== null) setAnimalId(Number(value)); }}
          />
        </View>

        <View style={styles.filters}>
          <View style={styles.segment}>
            {([7, 30, 0] as Period[]).map((value) => (
              <TouchableOpacity key={value} style={[styles.segmentButton, period === value && styles.segmentActive]}
                onPress={() => setPeriod(value)}>
                <Text style={[styles.segmentText, period === value && styles.activeText]}>{value === 0 ? 'All' : value + 'd'}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.eventFilters}>
            {EVENT_FILTERS.map((filter) => {
              const selected = eventType === filter.value;
              return (
                <TouchableOpacity key={filter.label} style={[styles.filterButton, selected && styles.activeButton]}
                  onPress={() => setEventType(filter.value)}>
                  <Text style={[styles.filterText, selected && styles.activeText]}>{filter.label}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {animalsQuery.isLoading || timeline.isLoading ? (
          <View style={styles.state}><ActivityIndicator size="large" color={Colors.primary} /></View>
        ) : animals.length === 0 ? (
          <View style={styles.state}><Text style={styles.stateText}>No animals available for this farm.</Text></View>
        ) : timeline.isError ? (
          <View style={styles.state}>
            <Text style={styles.stateText}>Unable to load history.</Text>
            <TouchableOpacity onPress={() => timeline.refetch()}><Text style={styles.retry}>Retry</Text></TouchableOpacity>
          </View>
        ) : (
          <FlatList
            data={events}
            keyExtractor={(item) => item.id}
            renderItem={renderEvent}
            contentContainerStyle={events.length ? styles.list : styles.emptyList}
            ListEmptyComponent={<Text style={styles.stateText}>No events for this period.</Text>}
            onEndReached={() => {
              if (timeline.hasNextPage && !timeline.isFetchingNextPage) timeline.fetchNextPage();
            }}
            onEndReachedThreshold={0.4}
            ListFooterComponent={timeline.isFetchingNextPage ? <ActivityIndicator color={Colors.primary} /> : null}
          />
        )}
      </View>
    </DrawerScreenBase>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  animalPicker: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm },
  activeButton: { borderColor: Colors.primary, backgroundColor: Colors.primaryMuted },
  activeText: { color: Colors.primaryDark },
  filters: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: Colors.border.default, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md, gap: Spacing.sm },
  segment: { alignSelf: 'flex-start', flexDirection: 'row', backgroundColor: Colors.bg.elevated, borderRadius: 12, padding: 3, gap: 3 },
  segmentButton: { minWidth: 56, height: 34, paddingHorizontal: Spacing.sm, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  segmentActive: {
    backgroundColor: Colors.bg.card,
    shadowColor: Colors.text.primary, shadowOpacity: 0.12, shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 }, elevation: 2,
  },
  segmentText: { color: Colors.text.secondary, fontSize: Typography.sm, fontWeight: '600' },
  eventFilters: { gap: Spacing.sm },
  filterButton: { height: 36, justifyContent: 'center', paddingHorizontal: 14, borderRadius: Radius.full, borderWidth: 1, borderColor: Colors.border.default, backgroundColor: Colors.bg.card },
  filterText: { color: Colors.text.secondary, fontSize: Typography.sm, fontWeight: '600' },
  list: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xl },
  emptyList: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  eventRow: { flexDirection: 'row', gap: Spacing.md, paddingVertical: 14, borderBottomWidth: 1, borderColor: Colors.bg.elevated },
  eventIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  eventBody: { flex: 1 },
  eventHeading: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm },
  eventTitle: { flex: 1, color: Colors.text.primary, fontSize: Typography.base, fontWeight: '600' },
  eventTime: { color: Colors.text.muted, fontSize: Typography.xs },
  eventSummary: { marginTop: Spacing.xs, color: Colors.text.secondary, fontSize: Typography.sm, lineHeight: 19 },
  state: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.md, padding: Spacing.xl },
  stateText: { color: Colors.text.secondary, fontSize: Typography.base, textAlign: 'center' },
  retry: { color: Colors.primary, fontWeight: '700' },
});
