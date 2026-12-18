/**
 * ProfileScreen - User profile management
 * Displays user info, allows editing name/phone/password
 * Displays the selected farm role; membership changes belong to Users.
 * While editing, Save is in the header (top right) and at the bottom.
 */
import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, TextInput,
  TouchableOpacity, ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useAuthStore } from '../store/authStore';
import { useFarmStore } from '../store/farmStore';
import { selectedFarmRole } from '../utils/selectedFarmRole';
import { Colors, Radius, Spacing, Typography } from '../constants/config';
import apiClient from '../api/client';
import { showApiError } from '../utils/apiErrors';
import { showDialog } from '../components/dialog';
import { HeaderAction } from '../components/AppModal';
import KeyboardAwareForm from '../components/KeyboardAwareForm';

// ─── Role config ──────────────────────────────────────────────────────────────

const ROLE_LABELS: Record<string, string> = {
  farmer: 'Farmer',
  owner:  'Farm Owner',
  vet:    'Veterinarian',
  admin:  'Administrator',
};

const ROLE_COLORS: Record<string, string> = {
  farmer: Colors.primary,
  owner:  Colors.severity.info,
  vet:    Colors.accent.purple,
  admin:  Colors.severity.critical,
};

const ROLE_ICONS: Record<string, string> = {
  farmer: 'leaf-outline',
  owner:  'briefcase-outline',
  vet:    'medkit-outline',
  admin:  'shield-outline',
};

// ─── Sub-components ───────────────────────────────────────────────────────────

function SectionTitle({ title }: { title: string }) {
  return <Text style={styles.sectionTitle}>{title}</Text>;
}

function InfoRow({
  icon, label, value, last,
}: {
  icon: string; label: string; value: string; last?: boolean;
}) {
  return (
    <View style={[styles.infoRow, last && { borderBottomWidth: 0 }]}>
      <View style={styles.infoIconBg}>
        <Ionicons name={icon as any} size={16} color={Colors.primary} />
      </View>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue} numberOfLines={1}>{value || '—'}</Text>
    </View>
  );
}

function EditableField({
  label, value, onChangeText, placeholder, secureTextEntry, keyboardType,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  keyboardType?: 'default' | 'email-address' | 'phone-pad';
}) {
  return (
    <View style={styles.fieldContainer}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={Colors.text.muted}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType ?? 'default'}
        autoCapitalize="none"
      />
    </View>
  );
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function ProfileScreen() {
  const { role, logout } = useAuthStore();
  const navigation = useNavigation();
  const farmState = useFarmStore();
  const currentRole = selectedFarmRole(role, farmState);
  const currentFarm = farmState.farms.find(farm => farm.id === farmState.currentFarmId);

  const [editing, setEditing]   = useState(false);
  const [saving, setSaving]     = useState(false);
  const [loading, setLoading]   = useState(true);

  // Full profile from API (more complete than store)
  const [profile, setProfile] = useState<any>(null);

  // Edit form state
  const [form, setForm] = useState({
    name:             '',
    phone:            '',
    currentPassword:  '',
    newPassword:      '',
    confirmPassword:  '',
  });

  // Load full profile on mount
  useEffect(() => {
    apiClient.get('/auth/me')
      .then(({ data }) => {
        setProfile(data);
        setForm(f => ({
          ...f,
          name:  data.name  ?? '',
          phone: data.phone ?? '',
        }));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const set = (key: keyof typeof form) => (value: string) =>
    setForm(prev => ({ ...prev, [key]: value }));

  const handleSave = async () => {
    // Validate password change if requested
    if (form.newPassword) {
      if (!form.currentPassword) {
        showDialog('Required field', 'Enter your current password.');
        return;
      }
      if (form.newPassword.length < 6) {
        showDialog('Password too short', 'New password must be at least 6 characters.');
        return;
      }
      if (form.newPassword !== form.confirmPassword) {
        showDialog('Passwords do not match', 'Enter the same new password twice.');
        return;
      }
    }

    setSaving(true);
    try {
      const payload: any = {
        name:  form.name.trim()  || null,
        phone: form.phone.trim() || null,
      };
      if (form.newPassword) {
        payload.password = form.newPassword;
        payload.current_password = form.currentPassword;
      }

      const { data } = await apiClient.put('/auth/me', payload);

      // Update local store with new info
      setProfile(data);
      setForm(f => ({
        ...f,
        name:            data.name  ?? '',
        phone:           data.phone ?? '',
        currentPassword: '',
        newPassword:     '',
        confirmPassword: '',
      }));

      setEditing(false);
      showDialog('Success', 'Profile updated successfully.');
    } catch (err: unknown) {
      showApiError(err, 'Could not save', 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = () => {
    showDialog('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: logout },
    ]);
  };

  const cancelEdit = () => {
    // Reset form to current profile values
    setForm({
      name:            profile?.name  ?? '',
      phone:           profile?.phone ?? '',
      currentPassword: '',
      newPassword:     '',
      confirmPassword: '',
    });
    setEditing(false);
  };

  const roleColor = ROLE_COLORS[currentRole ?? ''] ?? Colors.text.muted;
  const roleLabel = currentRole ? ROLE_LABELS[currentRole] : 'No farm role';
  const roleIcon  = ROLE_ICONS[currentRole ?? ''] ?? 'person-outline';
  const roleContext = currentRole === 'admin' ? 'Platform administrator'
    : farmState.isLoading ? 'Loading farm access'
    : farmState.error ? 'Farm access unavailable'
    : currentRole ? currentFarm?.name : 'No farm selected';

  // Initials for avatar
  const initials = (profile?.name ?? profile?.email ?? '?')
    .split(' ')
    .map((w: string) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  // The tab header shows Save while the form is open; it always runs the latest handleSave.
  const saveRef = useRef(handleSave);
  saveRef.current = handleSave;
  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: editing
        ? () => (
          <View style={styles.headerAction}>
            <HeaderAction action={{ label: 'Save', onPress: () => { void saveRef.current(); }, busy: saving }} />
          </View>
        )
        : undefined,
    });
  }, [navigation, editing, saving]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={Colors.primary} size="large" />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <KeyboardAwareForm
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >

        {/* ── Avatar + role badge ──────────────────────────────────── */}
        <View style={styles.heroSection}>
          <View style={[styles.avatar, { borderColor: roleColor + '60' }]}>
            <Text style={[styles.avatarInitials, { color: roleColor }]}>{initials}</Text>
          </View>

          <Text style={styles.heroName}>{profile?.name ?? 'No name set'}</Text>
          <Text style={styles.heroEmail}>{profile?.email}</Text>

          <View style={[styles.roleBadge, { backgroundColor: roleColor + '20', borderColor: roleColor + '40' }]}>
            <Ionicons name={roleIcon as any} size={14} color={roleColor} />
            <Text style={[styles.roleText, { color: roleColor }]}>{roleLabel}</Text>
          </View>

          {/* Role info note */}
          <Text style={styles.roleNote}>
            {roleContext}
          </Text>
        </View>

        {/* ── Account info (read-only) ─────────────────────────────── */}
        {!editing && (
          <>
            <SectionTitle title="Account Information" />
            <View style={styles.card}>
              <InfoRow icon="person-outline"   label="Full name" value={profile?.name ?? ''} />
              <InfoRow icon="mail-outline"      label="Email"     value={profile?.email ?? ''} />
              <InfoRow icon="call-outline"      label="Phone"     value={profile?.phone ?? ''} />
              <InfoRow
                icon="calendar-outline"
                label="Member since"
                value={profile?.created_at
                  ? new Date(profile.created_at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
                  : ''}
              />
              <InfoRow
                icon="time-outline"
                label="Last login"
                value={profile?.last_login
                  ? new Date(profile.last_login).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })
                  : 'Never'}
                last
              />
            </View>

            {/* Edit button */}
            <TouchableOpacity style={styles.editBtn} onPress={() => setEditing(true)}>
              <Ionicons name="create-outline" size={18} color={Colors.onPrimary} />
              <Text style={styles.editBtnText}>Edit Profile</Text>
            </TouchableOpacity>
          </>
        )}

        {/* ── Edit form ────────────────────────────────────────────── */}
        {editing && (
          <>
            <SectionTitle title="Edit Profile" />
            <View style={styles.card}>
              <View style={styles.cardInner}>
                <EditableField
                  label="Full name"
                  value={form.name}
                  onChangeText={set('name')}
                  placeholder="Your full name"
                  keyboardType="default"
                />
                <EditableField
                  label="Phone number"
                  value={form.phone}
                  onChangeText={set('phone')}
                  placeholder="+1 234 567 8900"
                  keyboardType="phone-pad"
                />
              </View>
            </View>

            <SectionTitle title="Change Password" />
            <Text style={styles.passwordNote}>Leave blank to keep your current password.</Text>
            <View style={styles.card}>
              <View style={styles.cardInner}>
                <EditableField
                  label="New password"
                  value={form.newPassword}
                  onChangeText={set('newPassword')}
                  placeholder="Min. 6 characters"
                  secureTextEntry
                />
                <EditableField
                  label="Confirm new password"
                  value={form.confirmPassword}
                  onChangeText={set('confirmPassword')}
                  placeholder="Repeat new password"
                  secureTextEntry
                />
              </View>
            </View>

            {/* Save / Cancel */}
            <TouchableOpacity
              style={[styles.saveBtn, saving && { opacity: 0.6 }]}
              onPress={handleSave}
              disabled={saving}
            >
              {saving
                ? <ActivityIndicator color={Colors.onPrimary} size="small" />
                : <>
                    <Ionicons name="checkmark-circle-outline" size={18} color={Colors.onPrimary} />
                    <Text style={styles.saveBtnText}>Save Changes</Text>
                  </>
              }
            </TouchableOpacity>

            <TouchableOpacity style={styles.cancelBtn} onPress={cancelEdit}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
          </>
        )}

        {/* ── Danger zone ──────────────────────────────────────────── */}
        <SectionTitle title="Session" />
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={18} color={Colors.severity.critical} />
          <Text style={styles.logoutBtnText}>Sign Out</Text>
        </TouchableOpacity>

      </KeyboardAwareForm>
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  screen:  { flex: 1, backgroundColor: Colors.bg.primary },
  headerAction: { marginRight: Spacing.base },
  center:  { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.bg.primary },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.base, paddingBottom: 60 },

  // Hero
  heroSection: {
    alignItems: 'center',
    paddingVertical: Spacing.xl,
    backgroundColor: Colors.bg.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border.default,
  },
  avatar: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: Colors.primaryMuted,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 3, marginBottom: Spacing.md,
  },
  avatarInitials: {
    fontSize: Typography['2xl'], fontWeight: '700',
  },
  heroName: {
    fontSize: Typography.xl, fontWeight: '700',
    color: Colors.text.primary, marginBottom: 4,
  },
  heroEmail: {
    fontSize: Typography.sm + 1, color: Colors.text.secondary,
    marginBottom: Spacing.md,
  },
  roleBadge: {
    maxWidth: '100%',
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 14, paddingVertical: 6,
    borderRadius: Radius.full, borderWidth: 1,
    marginBottom: Spacing.sm,
  },
  roleText:  { fontSize: Typography.sm, fontWeight: '600', flexShrink: 1 },
  roleNote:  {
    fontSize: Typography.sm, color: Colors.text.secondary,
    textAlign: 'center', paddingHorizontal: Spacing.xl,
  },

  // Section title
  sectionTitle: {
    fontSize: Typography.xs, fontWeight: '700', color: Colors.text.muted,
    textTransform: 'uppercase', letterSpacing: 0.5,
    marginTop: Spacing.xl, marginBottom: Spacing.sm, marginLeft: Spacing.xs,
  },

  // Info card
  card: {
    backgroundColor: Colors.bg.card, borderRadius: 18,
    borderWidth: 1, borderColor: Colors.border.default, overflow: 'hidden',
  },
  cardInner: { padding: Spacing.base, gap: Spacing.md },
  infoRow: {
    flexDirection: 'row', alignItems: 'center',
    minHeight: 52, paddingHorizontal: Spacing.base, paddingVertical: Spacing.md, gap: Spacing.md,
    borderBottomWidth: 1, borderBottomColor: Colors.bg.elevated,
  },
  infoIconBg: {
    width: 34, height: 34, borderRadius: 10,
    backgroundColor: Colors.primaryMuted,
    alignItems: 'center', justifyContent: 'center',
  },
  infoLabel: { flex: 1, fontSize: Typography.base, color: Colors.text.secondary },
  infoValue: { fontSize: Typography.base, fontWeight: '600', color: Colors.text.primary, maxWidth: '50%', textAlign: 'right' },

  // Edit form
  fieldContainer:  { gap: 6 },
  fieldLabel:      { fontSize: Typography.sm, color: Colors.text.secondary, fontWeight: '600' },
  input: {
    minHeight: 48,
    backgroundColor: Colors.bg.input, borderWidth: 1,
    borderColor: Colors.border.default, borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: Spacing.sm + 2,
    color: Colors.text.primary, fontSize: Typography.base,
  },
  passwordNote: { fontSize: Typography.sm, color: Colors.text.secondary, marginBottom: Spacing.sm },

  // Buttons
  editBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: Spacing.sm, backgroundColor: Colors.primary,
    minHeight: 48, borderRadius: 14, marginTop: Spacing.base,
  },
  editBtnText:  { color: Colors.onPrimary, fontWeight: '600', fontSize: Typography.base },

  saveBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: Spacing.sm, backgroundColor: Colors.primary,
    minHeight: 48, borderRadius: 14, marginTop: Spacing.base,
  },
  saveBtnText:  { color: Colors.onPrimary, fontWeight: '600', fontSize: Typography.base },

  cancelBtn: {
    alignItems: 'center', justifyContent: 'center', minHeight: 48,
    borderRadius: 14, marginTop: Spacing.sm,
    borderWidth: 1, borderColor: Colors.border.default, backgroundColor: Colors.bg.card,
  },
  cancelBtnText: { color: Colors.text.primary, fontWeight: '600', fontSize: Typography.base },

  logoutBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: Spacing.sm, minHeight: 48, borderRadius: 14,
    borderWidth: 1, borderColor: Colors.severity.critical + '50',
    backgroundColor: Colors.severity.critical + '10',
    marginTop: Spacing.sm,
  },
  logoutBtnText: { color: Colors.severity.critical, fontWeight: '600', fontSize: Typography.base },
});
