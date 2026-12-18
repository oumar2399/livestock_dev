import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DrawerScreenBase from './DrawerScreenBase';
import { Colors, Spacing, Typography, Radius } from '../../constants/config';
import { useAuthStore } from '../../store/authStore';
import { useFarmStore } from '../../store/farmStore';
import {
  useFarmVeterinaryCases,
  useVeterinaryCaseDetail,
  useCreateVeterinaryCase,
  useUpdateVeterinaryCase,
  useAddCaseEntry,
} from '../../hooks/useVeterinary';
import { useAnimals } from '../../hooks/useAnimals';
import { VeterinaryCase, VeterinaryEntry } from '../../api/veterinary';
import { selectedFarmRole } from '../../utils/selectedFarmRole';
import { entryTypeLabel } from '../../utils/veterinaryLabels';
import { showApiError } from '../../utils/apiErrors';
import { formatDate, formatDateTime } from '../../utils/helpers';
import { showDialog } from '../../components/dialog';
import AppModal, { ModalButton } from '../../components/AppModal';
import SearchablePicker, { animalOption } from '../../components/SearchablePicker';

const ROLE_LABELS: Record<string, string> = {
  owner: 'Owner', farmer: 'Farmer', vet: 'Veterinarian', admin: 'Admin',
};

// ─── VetOptionsScreen ─────────────────────────────────────────────────────────
export default function VetOptionsScreen() {
  const role = useAuthStore((state) => state.role);
  const farmState = useFarmStore();
  const currentFarmId = farmState.currentFarmId;
  // Same source as Profile / Drawer: the role in the selected farm (platform admin aside).
  const farmRole = selectedFarmRole(role, farmState);
  const farmName = farmState.farms.find((farm) => farm.id === currentFarmId)?.name ?? 'no farm';
  // Shown under the title: the role this screen used to decide what you may do.
  const roleLine = 'Your role in ' + farmName + ': ' + (farmRole ? ROLE_LABELS[farmRole] : 'none');
  // Vet (and admin): full veterinary write. Owner and farmer: read the cases and add
  // observation notes only (they apply the treatments day to day).
  const isVetOrAdmin = farmRole === 'vet' || farmRole === 'admin';
  const canObserve = farmRole === 'owner' || farmRole === 'farmer';

  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);
  const [selectedCaseId, setSelectedCaseId] = useState<number | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showAddEntryModal, setShowAddEntryModal] = useState(false);

  // Form states - Create case
  const [selectedAnimalId, setSelectedAnimalId] = useState<number | null>(null);
  const [caseTitle, setCaseTitle] = useState('');
  const [initialEntryType, setInitialEntryType] = useState<
    'observation' | 'intervention' | 'follow_up' | 'assessment' | 'note'
  >('observation');
  const [initialContent, setInitialContent] = useState('');

  // Form states - Add entry
  const [newEntryType, setNewEntryType] = useState<
    'observation' | 'intervention' | 'follow_up' | 'assessment' | 'note'
  >('observation');
  const [newContent, setNewContent] = useState('');

  // Queries
  const { data: casesData, isLoading, refetch } = useFarmVeterinaryCases({
    status: statusFilter,
  });
  const { data: animalsList } = useAnimals();
  const { data: caseDetail, isLoading: isDetailLoading } = useVeterinaryCaseDetail(
    selectedCaseId ?? undefined,
  );

  // Mutations
  // After a transfer the receiving farm sees the previous farm's cases, read-only.
  const caseReadOnly = !!caseDetail && caseDetail.farm_id !== currentFarmId;
  const createCaseMutation = useCreateVeterinaryCase();
  const updateCaseMutation = useUpdateVeterinaryCase();
  const addEntryMutation = useAddCaseEntry();

  // A form opens empty after Cancel / close or a successful save; a failed save keeps the text.
  const resetCreateForm = () => {
    setSelectedAnimalId(null);
    setCaseTitle('');
    setInitialEntryType('observation');
    setInitialContent('');
  };

  const resetEntryForm = () => {
    setNewEntryType('observation');
    setNewContent('');
  };

  const closeCreateModal = () => {
    setShowCreateModal(false);
    resetCreateForm();
  };

  const closeAddEntryModal = () => {
    setShowAddEntryModal(false);
    resetEntryForm();
  };

  const handleCreateCase = async () => {
    if (!selectedAnimalId || !caseTitle.trim()) {
      showDialog('Required fields', 'Please select an animal and enter a title.');
      return;
    }

    try {
      await createCaseMutation.mutateAsync({
        animal_id: selectedAnimalId,
        title: caseTitle.trim(),
        initial_entry: initialContent.trim()
          ? {
              entry_type: initialEntryType,
              content: initialContent.trim(),
            }
          : undefined,
      });
      closeCreateModal();
      refetch();
    } catch (err: any) {
      showApiError(err, 'Could not create case', 'Unable to create the case.');
    }
  };

  const handleAddEntry = async () => {
    if (!selectedCaseId || !newContent.trim()) {
      showDialog('Required field', 'Please enter the note content.');
      return;
    }

    try {
      await addEntryMutation.mutateAsync({
        caseId: selectedCaseId,
        payload: {
          // Non-vets may only add observations; the server enforces it too.
          entry_type: isVetOrAdmin ? newEntryType : 'observation',
          content: newContent.trim(),
        },
      });
      closeAddEntryModal();
    } catch (err: any) {
      showApiError(err, 'Could not add note', 'Unable to add the entry.');
    }
  };

  const handleStatusChange = async (newStatus: 'provisional' | 'confirmed' | 'ruled_out' | 'closed') => {
    if (!selectedCaseId) return;
    try {
      await updateCaseMutation.mutateAsync({
        caseId: selectedCaseId,
        payload: { status: newStatus },
      });
    } catch (err: any) {
      showApiError(err, 'Could not change status', 'Unable to change the status.');
    }
  };

  if (!isVetOrAdmin && !canObserve) {
    return (
      <DrawerScreenBase title="Veterinary Records" subtitle={roleLine}>
        <View style={styles.restrictedContainer}>
          <Ionicons name="lock-closed-outline" size={48} color={Colors.text.muted} />
          <Text style={styles.restrictedTitle}>Restricted access</Text>
          <Text style={styles.restrictedDesc}>
            Clinical records are available to the farm's members only.
          </Text>
        </View>
      </DrawerScreenBase>
    );
  }

  const cases = casesData?.cases || [];

  return (
    <DrawerScreenBase title="Veterinary Follow-up" subtitle={roleLine}>
      <View style={styles.container}>
        {/* Header avec action de création si VET/ADMIN */}
        <View style={styles.topBar}>
          <Text style={styles.headerSubtitle}>
            {cases.length} clinical case{cases.length === 1 ? '' : 's'}
          </Text>
          {isVetOrAdmin && (
            <TouchableOpacity
              style={styles.createButton}
              onPress={() => setShowCreateModal(true)}
            >
              <Ionicons name="add" size={18} color={Colors.onPrimary} />
              <Text style={styles.createButtonText}>New case</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Filtres de statut */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterBar}
          contentContainerStyle={styles.filterScroll}
        >
          {[
            { label: 'All', value: undefined },
            { label: 'Provisional', value: 'provisional' },
            { label: 'Confirmed', value: 'confirmed' },
            { label: 'Ruled out', value: 'ruled_out' },
            { label: 'Closed', value: 'closed' },
          ].map((f) => {
            const isSelected = statusFilter === f.value;
            return (
              <TouchableOpacity
                key={f.label}
                style={[styles.filterChip, isSelected && styles.filterChipSelected]}
                onPress={() => setStatusFilter(f.value)}
              >
                <Text style={[styles.filterText, isSelected && styles.filterTextSelected]}>
                  {f.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Liste des dossiers */}
        {isLoading ? (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color={Colors.primary} />
          </View>
        ) : cases.length === 0 ? (
          <View style={styles.centerContainer}>
            <Ionicons name="medical-outline" size={48} color={Colors.text.muted} />
            <Text style={styles.emptyText}>No veterinary cases found</Text>
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.caseList}>
            {cases.map((c) => (
              <TouchableOpacity
                key={c.id}
                style={styles.caseCard}
                onPress={() => setSelectedCaseId(c.id)}
              >
                <View style={styles.caseHeader}>
                  <View style={styles.caseTitleRow}>
                    <Ionicons name="document-text-outline" size={18} color={Colors.primary} />
                    <Text style={styles.caseTitle} numberOfLines={2}>{c.title}</Text>
                  </View>
                  <View
                    style={[
                      styles.statusBadge,
                      c.status === 'confirmed' && styles.statusConfirmed,
                      c.status === 'closed' && styles.statusClosed,
                      c.status === 'ruled_out' && styles.statusRuledOut,
                    ]}
                  >
                    <Text style={styles.statusText}>{c.status.toUpperCase()}</Text>
                  </View>
                </View>

                <View style={styles.caseMetaRow}>
                  <Text style={styles.caseAnimal}>
                    Animal: {c.animal_name || `#${c.animal_id}`}
                  </Text>
                  <Text style={styles.caseEntries}>
                    {c.entries_count} note{c.entries_count === 1 ? '' : 's'}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        {/* Case details; the add-entry modal is nested so iOS can show it on top */}
        <AppModal
          visible={selectedCaseId !== null}
          title={caseDetail?.title || 'Clinical case'}
          onClose={() => setSelectedCaseId(null)}
        >
          {isDetailLoading || !caseDetail ? (
            <View style={styles.centerContainer}>
              <ActivityIndicator size="small" color={Colors.primary} />
            </View>
          ) : (
            <View style={styles.detailScroll}>
              {/* Status & actions */}
              <View style={styles.detailInfoBox}>
                <Text style={styles.detailAnimalName}>
                  Animal: {caseDetail.animal_name || `#${caseDetail.animal_id}`}
                </Text>
                <Text style={styles.detailOpener}>
                  Opened by: {caseDetail.opener_name || `User #${caseDetail.opened_by}`}
                </Text>
                {caseReadOnly && (
                  <Text style={styles.detailOpener}>Opened by a previous farm — read only. Open a new case to continue.</Text>
                )}
                <Text style={styles.detailDate}>
                  Date: {formatDate(caseDetail.opened_at)}
                </Text>

                {isVetOrAdmin && !caseReadOnly && (
                  <View style={styles.statusButtonsRow}>
                    <Text style={styles.statusLabel}>Change status:</Text>
                    {(['provisional', 'confirmed', 'ruled_out', 'closed'] as const).map(
                      (st) => (
                        <TouchableOpacity
                          key={st}
                          style={[
                            styles.stButton,
                            caseDetail.status === st && styles.stButtonActive,
                          ]}
                          onPress={() => handleStatusChange(st)}
                        >
                          <Text
                            style={[
                              styles.stButtonText,
                              caseDetail.status === st && styles.stButtonTextActive,
                            ]}
                          >
                            {st}
                          </Text>
                        </TouchableOpacity>
                      ),
                    )}
                  </View>
                )}
              </View>

              {/* Case journal */}
              <View style={styles.journalHeader}>
                <Text style={styles.journalTitle}>Case journal</Text>
                {(isVetOrAdmin || canObserve) && !caseReadOnly && (
                  <TouchableOpacity
                    style={styles.addEntryBtn}
                    onPress={() => setShowAddEntryModal(true)}
                  >
                    <Ionicons name="add-circle-outline" size={16} color={Colors.primary} />
                    <Text style={styles.addEntryBtnText}>{isVetOrAdmin ? 'Add note' : 'Add observation'}</Text>
                  </TouchableOpacity>
                )}
              </View>

              {caseDetail.entries.length === 0 ? (
                <Text style={styles.emptyEntries}>No notes recorded.</Text>
              ) : (
                caseDetail.entries.map((entry) => (
                  <View key={entry.id} style={styles.entryCard}>
                    <View style={styles.entryHeader}>
                      <Text style={styles.entryType}>
                        {entryTypeLabel(entry.entry_type)}
                      </Text>
                      <Text style={styles.entryDate}>
                        {formatDateTime(entry.occurred_at)}
                      </Text>
                    </View>
                    <Text style={styles.entryContent}>{entry.content}</Text>
                    {entry.author_name && (
                      <Text style={styles.entryAuthor}>Dr. {entry.author_name}</Text>
                    )}
                  </View>
                ))
              )}
            </View>
          )}

          {/* Add a note / intervention */}
          <AppModal
            visible={showAddEntryModal}
            title={isVetOrAdmin ? 'Add a Clinical Note' : 'Add an Observation'}
            onClose={closeAddEntryModal}
            primaryAction={{ label: 'Save', onPress: handleAddEntry, busy: addEntryMutation.isPending }}
            footer={(
              <>
                <ModalButton label="Cancel" kind="secondary" onPress={closeAddEntryModal} />
                <ModalButton label="Save" onPress={handleAddEntry} busy={addEntryMutation.isPending} />
              </>
            )}
          >
            {isVetOrAdmin && <Text style={styles.inputLabel}>Entry type</Text>}
            {isVetOrAdmin && <View style={styles.entryTypeRow}>
              {(['observation', 'intervention', 'follow_up', 'note'] as const).map(
                (t) => {
                  const isSelected = newEntryType === t;
                  return (
                    <TouchableOpacity
                      key={t}
                      style={[styles.entryTypeChip, isSelected && styles.entryTypeChipSelected]}
                      onPress={() => setNewEntryType(t)}
                    >
                      <Text
                        style={[
                          styles.entryTypeText,
                          isSelected && styles.entryTypeTextSelected,
                        ]}
                      >
                        {t}
                      </Text>
                    </TouchableOpacity>
                  );
                },
              )}
            </View>}

            <Text style={styles.inputLabel}>Note content</Text>
            <TextInput
              style={[styles.textInput, styles.textArea]}
              placeholder="Observation details, treatment given, recommendations..."
              placeholderTextColor={Colors.text.muted}
              multiline
              numberOfLines={4}
              value={newContent}
              onChangeText={setNewContent}
            />
          </AppModal>
        </AppModal>

        {/* New case */}
        <AppModal
          visible={showCreateModal}
          title="New Clinical Case"
          onClose={closeCreateModal}
          primaryAction={{ label: 'Create', onPress: handleCreateCase, busy: createCaseMutation.isPending }}
          footer={(
            <>
              <ModalButton label="Cancel" kind="secondary" onPress={closeCreateModal} />
              <ModalButton label="Create case" onPress={handleCreateCase} busy={createCaseMutation.isPending} />
            </>
          )}
        >
          {/* Animal: searchable by name, ear tag or ID */}
          <Text style={styles.inputLabel}>Animal</Text>
          <SearchablePicker
            label="Animal"
            placeholder="Select an animal"
            searchPlaceholder="Search by name, ear tag or ID"
            emptyText="No animal matches"
            options={(animalsList?.animals || []).map(animalOption)}
            value={selectedAnimalId}
            onChange={(value) => setSelectedAnimalId(value === null ? null : Number(value))}
          />

          {/* Title */}
          <Text style={styles.inputLabel}>Case title</Text>
          <TextInput
            style={styles.textInput}
            placeholder="E.g. hoof examination, suspected cough..."
            placeholderTextColor={Colors.text.muted}
            value={caseTitle}
            onChangeText={setCaseTitle}
          />

          {/* Initial note */}
          <Text style={styles.inputLabel}>Initial observation (optional)</Text>
          <TextInput
            style={[styles.textInput, styles.textArea]}
            placeholder="Clinical observations made by the practitioner..."
            placeholderTextColor={Colors.text.muted}
            multiline
            numberOfLines={3}
            value={initialContent}
            onChangeText={setInitialContent}
          />
        </AppModal>
      </View>
    </DrawerScreenBase>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg.primary },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  headerSubtitle: {
    fontSize: Typography.sm,
    color: Colors.text.secondary,
    fontWeight: '600',
  },
  createButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.md,
    minHeight: 40,
    borderRadius: 12,
    gap: 6,
  },
  createButtonText: {
    fontSize: Typography.sm,
    color: Colors.onPrimary,
    fontWeight: '600',
  },
  // A horizontal ScrollView grows to fill the column unless told not to (chips became tall boxes).
  filterBar: {
    flexGrow: 0,
    flexShrink: 0,
  },
  filterScroll: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
    paddingBottom: Spacing.sm,
    alignItems: 'center',
  },
  filterChip: {
    height: 36,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: Radius.full,
    backgroundColor: Colors.bg.card,
    borderWidth: 1,
    borderColor: Colors.border.default,
  },
  filterChipSelected: {
    backgroundColor: Colors.primaryMuted,
    borderColor: Colors.primary,
  },
  filterText: {
    fontSize: Typography.sm,
    color: Colors.text.secondary,
    fontWeight: '600',
  },
  filterTextSelected: {
    color: Colors.primaryDark,
  },
  caseList: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.base,
    gap: Spacing.md,
  },
  caseCard: {
    backgroundColor: Colors.bg.card,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border.default,
    gap: Spacing.sm,
  },
  caseHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  caseTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    flex: 1,
  },
  caseTitle: {
    flexShrink: 1,
    fontSize: Typography.base + 1,
    fontWeight: '600',
    color: Colors.text.primary,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
    backgroundColor: Colors.severity.warning + '1F',
  },
  statusConfirmed: {
    backgroundColor: Colors.primary + '1F',
  },
  statusClosed: {
    backgroundColor: Colors.text.muted + '1F',
  },
  statusRuledOut: {
    backgroundColor: Colors.severity.critical + '1F',
  },
  statusText: {
    fontSize: Typography.xs,
    fontWeight: '600',
    color: Colors.text.primary,
  },
  caseMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  caseAnimal: {
    fontSize: Typography.sm,
    color: Colors.text.secondary,
  },
  caseEntries: {
    fontSize: Typography.sm,
    color: Colors.text.muted,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
    gap: Spacing.sm,
  },
  emptyText: {
    fontSize: Typography.base,
    color: Colors.text.secondary,
  },
  restrictedContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  restrictedTitle: {
    fontSize: Typography.lg,
    fontWeight: '700',
    color: Colors.text.primary,
  },
  restrictedDesc: {
    fontSize: Typography.base,
    color: Colors.text.secondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  // Modal styles
  detailScroll: {
    gap: Spacing.md,
  },
  detailInfoBox: {
    backgroundColor: Colors.bg.primary,
    padding: Spacing.md,
    borderRadius: 12,
    gap: 4,
  },
  detailAnimalName: {
    fontSize: Typography.base,
    fontWeight: '600',
    color: Colors.text.primary,
  },
  detailOpener: {
    fontSize: Typography.sm,
    color: Colors.text.secondary,
  },
  detailDate: {
    fontSize: Typography.sm,
    color: Colors.text.muted,
  },
  statusButtonsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    alignItems: 'center',
    marginTop: 6,
  },
  statusLabel: {
    fontSize: Typography.xs,
    color: Colors.text.muted,
    marginRight: 4,
  },
  stButton: {
    paddingHorizontal: Spacing.md,
    minHeight: 32,
    justifyContent: 'center',
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border.default,
    backgroundColor: Colors.bg.card,
  },
  stButtonActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  stButtonText: {
    fontSize: Typography.sm,
    color: Colors.text.secondary,
  },
  stButtonTextActive: {
    color: Colors.onPrimary,
    fontWeight: '700',
  },
  journalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.xs,
  },
  journalTitle: {
    fontSize: Typography.base,
    fontWeight: '600',
    color: Colors.text.primary,
  },
  addEntryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 36,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.full,
    backgroundColor: Colors.primaryMuted,
  },
  addEntryBtnText: {
    fontSize: Typography.sm,
    color: Colors.primary,
    fontWeight: '600',
  },
  emptyEntries: {
    fontSize: Typography.sm,
    color: Colors.text.muted,
    fontStyle: 'italic',
  },
  entryCard: {
    backgroundColor: Colors.bg.primary,
    borderRadius: 12,
    padding: Spacing.md,
    gap: 4,
  },
  entryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  entryType: {
    fontSize: Typography.xs,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  entryDate: {
    fontSize: Typography.xs,
    color: Colors.text.muted,
  },
  entryContent: {
    fontSize: Typography.sm,
    color: Colors.text.primary,
    lineHeight: 19,
  },
  entryAuthor: {
    fontSize: Typography.xs,
    color: Colors.text.secondary,
    fontStyle: 'italic',
    textAlign: 'right',
  },
  // Inputs and labels follow FarmCreateModal / AnimalFormScreen.
  inputLabel: {
    fontSize: Typography.sm,
    fontWeight: '600',
    color: Colors.text.secondary,
    marginTop: Spacing.sm,
    marginBottom: 2,
  },
  textInput: {
    minHeight: 48,
    backgroundColor: Colors.bg.input,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: Spacing.sm + 2,
    color: Colors.text.primary,
    fontSize: Typography.base,
    borderWidth: 1,
    borderColor: Colors.border.default,
  },
  textArea: {
    minHeight: 100,
    maxHeight: 160,
    textAlignVertical: 'top',
  },
  entryTypeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginVertical: Spacing.xs,
  },
  entryTypeChip: {
    paddingHorizontal: 14,
    minHeight: 36,
    justifyContent: 'center',
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border.default,
    backgroundColor: Colors.bg.card,
  },
  entryTypeChipSelected: {
    backgroundColor: Colors.primaryMuted,
    borderColor: Colors.primary,
    borderWidth: 1,
  },
  entryTypeText: {
    fontSize: Typography.sm,
    color: Colors.text.secondary,
  },
  entryTypeTextSelected: {
    color: Colors.primaryDark,
    fontWeight: '700',
  },
  // Footer buttons follow FarmCreateModal.
});