import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import DrawerScreenBase from './DrawerScreenBase';
import { Colors, Spacing, Typography, Radius } from '../../constants/config';
import apiClient from '../../api/client';
import { useAuthStore } from '../../store/authStore';
import { useFarmStore } from '../../store/farmStore';
import FarmCreateModal from '../../components/FarmCreateModal';
import { showApiError } from '../../utils/apiErrors';
import { showDialog } from '../../components/dialog';
import { HeaderAction } from '../../components/AppModal';
import KeyboardAwareForm from '../../components/KeyboardAwareForm';

export default function FarmScreen() {
  const navigation = useNavigation<any>();
  const { farms, currentFarmId, loadFarms, selectFarm } = useFarmStore();
  const currentFarm = farms.find((item) => item.id === currentFarmId) ?? null;
  const canManageFarm = currentFarm?.permissions.includes('manage_farm') ?? false;
  const canCreateFarm = useAuthStore((state) => state.role) === 'admin';

  const [farm, setFarm] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: '', address: '', size_hectares: '' });
  const [saving, setSaving] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);

  useEffect(() => {
    if (!currentFarmId) {
      setFarm(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setEditing(false);
    apiClient
      .get(`/farms/${currentFarmId}`)
      .then(({ data }) => {
        setFarm(data);
        setForm({
          name: data.name ?? '',
          address: data.address ?? '',
          size_hectares: data.size_hectares ? String(data.size_hectares) : '',
        });
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [currentFarmId]);

  const handleSave = async () => {
    if (!currentFarmId) return;
    setSaving(true);
    try {
      await apiClient.put(`/farms/${currentFarmId}`, {
        name: form.name,
        address: form.address,
        size_hectares: form.size_hectares ? parseFloat(form.size_hectares) : null,
      });
      setEditing(false);
      showDialog('Saved', 'The farm was updated.');
      const { data } = await apiClient.get(`/farms/${currentFarmId}`);
      setFarm(data);
      await loadFarms();
    } catch (error) {
      showApiError(error, 'Could not save', 'Unable to update the farm');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DrawerScreenBase
      title="Farm management"
      rightAction={editing ? (
        <HeaderAction action={{ label: 'Save', onPress: handleSave, busy: saving }} />
      ) : (
        <View style={{ flexDirection: 'row', gap: Spacing.xs, alignItems: 'center' }}>
          {!loading && !editing && canManageFarm && (
            <TouchableOpacity onPress={() => setEditing(true)} style={styles.editBtn}>
              <Ionicons name="create-outline" size={20} color={Colors.primary} />
            </TouchableOpacity>
          )}
          {canCreateFarm && (
            <TouchableOpacity onPress={() => setShowCreateModal(true)} style={styles.addBtn}>
              <Ionicons name="add" size={20} color={Colors.onPrimary} />
            </TouchableOpacity>
          )}
        </View>
      )}
    >
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={Colors.primary} />
        </View>
      ) : !farm ? (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconCircle}>
            <Ionicons name="business-outline" size={48} color={Colors.primary} />
          </View>
          <Text style={styles.emptyTitle}>No farm</Text>
          <Text style={styles.emptySub}>
            {canCreateFarm
              ? 'Create a farm, then invite its owner from Users.'
              : 'Farms are created by the administrator. Ask to be invited.'}
          </Text>
          {canCreateFarm && (
            <TouchableOpacity
              style={styles.createFarmBtn}
              onPress={() => setShowCreateModal(true)}
              activeOpacity={0.8}
            >
              <Ionicons name="add-circle-outline" size={20} color={Colors.onPrimary} />
              <Text style={styles.createFarmBtnText}>Create a farm</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <KeyboardAwareForm contentContainerStyle={styles.content}>
          {/* Onboarding Quicklink Banner */}
          <TouchableOpacity
            style={styles.onboardingBanner}
            onPress={() => navigation.navigate('FarmOnboarding')}
            activeOpacity={0.85}
          >
            <View style={styles.bannerIconCircle}>
              <Ionicons name="checkbox-outline" size={22} color={Colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.bannerTitle}>Setup guide</Text>
              <Text style={styles.bannerSubtitle}>
                Check the setup steps (animals, collars, zones)
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={Colors.text.muted} />
          </TouchableOpacity>

          <View style={styles.card}>
            <View style={styles.farmIcon}>
              <Ionicons name="home" size={32} color={Colors.primary} />
            </View>

            {editing ? (
              <>
                {[
                  { label: 'Farm name', key: 'name' },
                  { label: 'Address / Location', key: 'address' },
                  { label: 'Area (ha)', key: 'size_hectares', numeric: true },
                ].map(({ label, key, numeric }) => (
                  <View key={key} style={styles.field}>
                    <Text style={styles.fieldLabel}>{label}</Text>
                    <TextInput
                      style={styles.input}
                      value={form[key as keyof typeof form]}
                      onChangeText={(v) => setForm((p) => ({ ...p, [key]: v }))}
                      keyboardType={numeric ? 'decimal-pad' : 'default'}
                      placeholderTextColor={Colors.text.muted}
                    />
                  </View>
                ))}
                <TouchableOpacity style={styles.saveBtn} onPress={handleSave} disabled={saving}>
                  {saving ? <ActivityIndicator color={Colors.onPrimary} /> : <Text style={styles.saveBtnText}>Save</Text>}
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.cancelBtn}
                  onPress={() => setEditing(false)}
                  disabled={saving}
                >
                  <Text style={styles.cancelText}>Cancel</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                {[
                  { label: 'Name', value: farm?.name, icon: 'home-outline' },
                  { label: 'Address', value: farm?.address, icon: 'location-outline' },
                  {
                    label: 'Area',
                    value: farm?.size_hectares ? `${farm.size_hectares} ha` : '-',
                    icon: 'resize-outline',
                  },
                  {
                    label: 'Role on this farm',
                    value: farm?.membership_role ? String(farm.membership_role).toUpperCase() : 'MEMBER',
                    icon: 'shield-checkmark-outline',
                  },
                  {
                    label: 'Created on',
                    value: farm?.created_at
                      ? new Date(farm.created_at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
                      : '-',
                    icon: 'calendar-outline',
                  },
                ].map(({ label, value, icon }) => (
                  <View key={label} style={styles.infoRow}>
                    <Ionicons name={icon as any} size={16} color={Colors.text.muted} />
                    <Text style={styles.infoLabel}>{label}</Text>
                    <Text style={styles.infoValue}>{value ?? '-'}</Text>
                  </View>
                ))}
              </>
            )}
          </View>
        </KeyboardAwareForm>
      )}

      {/* Farm creation modal */}
      <FarmCreateModal
        visible={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onSuccess={async (newFarm) => {
          await loadFarms();
          await selectFarm(newFarm.id);
          navigation.navigate('FarmOnboarding');
        }}
      />
    </DrawerScreenBase>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.base },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xl,
  },
  emptyIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.primary + '18',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.base,
  },
  emptyTitle: {
    fontSize: Typography.lg,
    fontWeight: '700',
    color: Colors.text.primary,
    marginBottom: Spacing.xs,
    textAlign: 'center',
  },
  emptySub: {
    fontSize: Typography.base,
    color: Colors.text.secondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: Spacing.lg,
  },
  createFarmBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.xl,
    minHeight: 48,
    borderRadius: 14,
  },
  createFarmBtnText: {
    color: Colors.onPrimary,
    fontSize: Typography.base,
    fontWeight: '600',
  },
  onboardingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    backgroundColor: Colors.primaryMuted,
    borderColor: Colors.primary + '30',
    borderWidth: 1,
    borderRadius: 18,
    padding: Spacing.base,
    marginBottom: Spacing.base,
  },
  bannerIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: Colors.bg.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerTitle: {
    fontSize: Typography.base,
    fontWeight: '600',
    color: Colors.text.primary,
  },
  bannerSubtitle: {
    fontSize: Typography.sm,
    color: Colors.text.secondary,
    marginTop: 2,
  },
  card: {
    backgroundColor: Colors.bg.card,
    borderRadius: 18,
    padding: Spacing.base,
    borderWidth: 1,
    borderColor: Colors.border.default,
  },
  farmIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: Spacing.base,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 48,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.bg.elevated,
  },
  infoLabel: { flex: 1, fontSize: Typography.base, color: Colors.text.secondary },
  infoValue: { fontSize: Typography.base, fontWeight: '600', color: Colors.text.primary },
  editBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colors.bg.card,
    borderWidth: 1,
    borderColor: Colors.border.default,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  field: { marginBottom: Spacing.md },
  fieldLabel: { fontSize: Typography.sm, fontWeight: '600', color: Colors.text.secondary, marginBottom: 6 },
  input: {
    minHeight: 48,
    backgroundColor: Colors.bg.input,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border.default,
    paddingHorizontal: 14,
    paddingVertical: Spacing.sm,
    color: Colors.text.primary,
    fontSize: Typography.base,
  },
  saveBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 14,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: Spacing.lg,
  },
  saveBtnText: { color: Colors.onPrimary, fontSize: Typography.base, fontWeight: '600' },
  cancelBtn: {
    alignItems: 'center', justifyContent: 'center', minHeight: 48, marginTop: Spacing.sm,
    borderRadius: 14, borderWidth: 1, borderColor: Colors.border.default, backgroundColor: Colors.bg.card,
  },
  cancelText: { color: Colors.text.primary, fontSize: Typography.base, fontWeight: '600' },
});
