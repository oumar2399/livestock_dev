/**
 * DrawerNavigator - Menu latéral
 * Architecture :
 *   DrawerNavigator (overlay)
 *   └── AppStack (NativeStack)
 *       ├── HomeTabs (BottomTabs) ← écran principal avec tabs
 *       ├── Farm, FarmOnboarding, Users, Devices...← écrans secondaires sans tabs
 *
 * Le drawer reste accessible depuis tous les écrans via
 * DrawerActions.openDrawer() ou swipe depuis la gauche.
 */
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import {
  createDrawerNavigator,
  DrawerContentComponentProps,
} from '@react-navigation/drawer';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { pushAnimation, useReducedMotion } from '../hooks/useReducedMotion';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors, Spacing, Typography, Radius } from '../constants/config';
import { useAuthStore } from '../store/authStore';
import { useFarmStore } from '../store/farmStore';
import { selectedFarmRole } from '../utils/selectedFarmRole';

import MainNavigator from './MainNavigator';
import FarmScreen from '../screens/drawer/FarmScreen';
import FarmOnboardingScreen from '../screens/drawer/FarmOnboardingScreen';
import UsersScreen from '../screens/drawer/UsersScreen';
import DevicesScreen from '../screens/drawer/DevicesScreen';
import DeviceDetailScreen from '../screens/drawer/DeviceDetailScreen';
import GeofenceScreen from '../screens/drawer/GeofenceScreen';
import ReportsScreen from '../screens/drawer/ReportsScreen';
import FarmReportsScreen from '../screens/drawer/FarmReportsScreen';
import VetOptionsScreen from '../screens/drawer/VetOptionsScreen';
import SettingsScreen from '../screens/drawer/SettingsScreen';
import AIAssistantScreen from '../screens/drawer/AIAssistantScreen';
import MarketplaceScreen from '../screens/drawer/MarketplaceScreen';
import HistoryScreen from '../screens/drawer/HistoryScreen';
import VideoMonitoring from '../screens/drawer/VideoMonitoring';
import AppServSettings from '../screens/drawer/AppServSettings';
import FarmCreateModal from '../components/FarmCreateModal';
import { showDialog } from '../components/dialog';

// ─── AppStack ─────────────────────────────────────────────────────────────────
// Stack qui contient HomeTabs + tous les écrans secondaires.
// Étant dans le DrawerNavigator, le drawer reste accessible partout.

const AppStack = createNativeStackNavigator();

function AppStackNavigator() {
  const reducedMotion = useReducedMotion();
  return (
    <AppStack.Navigator
      screenOptions={{ headerShown: false, animation: pushAnimation(reducedMotion), animationDuration: 300 }}
    >
      <AppStack.Screen name="HomeTabs" component={MainNavigator} />
      <AppStack.Screen name="Farm" component={FarmScreen} />
      <AppStack.Screen name="FarmOnboarding" component={FarmOnboardingScreen} />
      <AppStack.Screen name="Users" component={UsersScreen} />
      <AppStack.Screen name="Devices" component={DevicesScreen} />
      <AppStack.Screen name="DeviceDetail" component={DeviceDetailScreen} />
      <AppStack.Screen name="Geofence" component={GeofenceScreen} />
      <AppStack.Screen name="Reports" component={ReportsScreen} />
      <AppStack.Screen name="FarmReports" component={FarmReportsScreen} />
      <AppStack.Screen name="VetOptions" component={VetOptionsScreen} />
      <AppStack.Screen name="Settings" component={SettingsScreen} />
      <AppStack.Screen name="Chatbot" component={AIAssistantScreen} />
      <AppStack.Screen name="Marketplace" component={MarketplaceScreen} />
      <AppStack.Screen name="History" component={HistoryScreen} />
      <AppStack.Screen name="VideoMonitoring" component={VideoMonitoring} />
      <AppStack.Screen name="AppServSettings" component={AppServSettings} />
    </AppStack.Navigator>
  );
}

// ─── Menu structure ───────────────────────────────────────────────────────────

const SECTIONS = [
  {
    title: 'Farm',
    items: [
      { label: 'Herd', icon: 'paw-outline', route: 'HomeTabs' },
      { label: 'Farm Management', icon: 'home-outline', route: 'Farm' },
      { label: "Setup Checklist", icon: 'checkbox-outline', route: 'FarmOnboarding' },
      { label: 'Devices M5Stack', icon: 'hardware-chip-outline', route: 'Devices' },
      { label: 'Video Monitoring', icon: 'videocam-outline', route: 'VideoMonitoring', preview: true },
    ],
  },
  {
    title: 'Team & Services',
    items: [
      { label: 'Users', icon: 'people-outline', route: 'Users' },
      { label: 'Vet Options', icon: 'medkit-outline', route: 'VetOptions' },
    ],
  },
  {
    title: 'Land',
    items: [{ label: 'Geofence', icon: 'map-outline', route: 'Geofence' }],
  },
  {
    title: 'Data & Analytics',
    items: [
      { label: 'Farm Reports', icon: 'document-text-outline', route: 'FarmReports' },
      { label: 'Reports / Exports', icon: 'bar-chart-outline', route: 'Reports' },
      { label: 'History', icon: 'time-outline', route: 'History' },
    ],
  },
  {
    title: 'Services',
    items: [
      { label: 'AI Assistant', icon: 'chatbubble-ellipses-outline', route: 'Chatbot', preview: true },
      { label: 'Marketplace', icon: 'storefront-outline', route: 'Marketplace', preview: true },
      { label: 'App & Server', icon: 'server-outline', route: 'AppServSettings' },
    ],
  },
];

const ROLE_LABELS: Record<string, string> = {
  farmer: 'Farmer',
  owner: 'Owner',
  vet: 'Veterinarian',
  admin: 'Admin',
};
const ROLE_COLORS: Record<string, string> = {
  farmer: Colors.primary,
  owner: Colors.severity.info,
  vet: Colors.accent.purple,
  admin: Colors.severity.critical,
};

// ─── Contenu drawer ───────────────────────────────────────────────────────────

function DrawerContent(props: DrawerContentComponentProps) {
  const insets = useSafeAreaInsets();
  const { user, role, logout } = useAuthStore();
  const farmState = useFarmStore();
  const { farms, currentFarmId, selectFarm, loadFarms } = farmState;
  const currentRole = selectedFarmRole(role, farmState);
  // Farms are created by the platform admin only, who then invites the owner.
  const canCreateFarm = role === 'admin';
  const [showCreateModal, setShowCreateModal] = useState(false);

  const go = (route: string) => {
    props.navigation.closeDrawer();
    setTimeout(() => props.navigation.navigate('App', { screen: route } as any), 100);
  };

  const handleFarmChange = async (farmId: number) => {
    if (farmId === currentFarmId) return;
    // selectFarm clears the query and offline caches before switching.
    if (await selectFarm(farmId)) {
      go('HomeTabs');
    }
  };

  const handleLogout = () => {
    showDialog('Logout', 'Do you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout',
        style: 'destructive',
        onPress: logout,
      },
    ]);
  };

  return (
    <View style={[styles.drawer, { paddingTop: insets.top }]}>
      {/* Profil */}
      <View style={styles.profile}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {(user?.name ?? user?.email ?? '?')[0].toUpperCase()}
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.profileName} numberOfLines={1}>
            {user?.name ?? 'User'}
          </Text>
          <Text style={styles.profileEmail} numberOfLines={1}>
            {user?.email}
          </Text>
          {currentRole && (
            <View
              style={[
                styles.roleBadge,
                { backgroundColor: (ROLE_COLORS[currentRole] ?? Colors.primary) + '20' },
              ]}
            >
              <Text style={[styles.roleText, { color: ROLE_COLORS[currentRole] ?? Colors.primary }]}>
                {ROLE_LABELS[currentRole] ?? currentRole}
              </Text>
            </View>
          )}
        </View>
      </View>

      {/* Menu */}
      <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
        {/* Farm Section with create action */}
        <View style={styles.farmSection}>
          <View style={styles.farmSectionHeader}>
            <Text style={styles.sectionTitle}>
              {farms.length > 0 ? 'Current Farm' : 'Exploitation'}
            </Text>
            {canCreateFarm && (
              <TouchableOpacity
                style={styles.addFarmSmallBtn}
                onPress={() => setShowCreateModal(true)}
                hitSlop={8}
              >
                <Ionicons name="add" size={16} color={Colors.primary} />
                <Text style={styles.addFarmSmallText}>New</Text>
              </TouchableOpacity>
            )}
          </View>

          {farms.length === 0 ? (
            canCreateFarm ? (
              <TouchableOpacity
                style={styles.noFarmCard}
                onPress={() => setShowCreateModal(true)}
                activeOpacity={0.8}
              >
                <Ionicons name="add-circle-outline" size={20} color={Colors.primary} />
                <Text style={styles.noFarmCardText}>+ Create a farm</Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.noFarmCard}>
                <Ionicons name="mail-outline" size={20} color={Colors.text.muted} />
                <Text style={styles.noFarmCardText}>No farm yet: ask your administrator to invite you.</Text>
              </View>
            )
          ) : (
            farms.map((farm) => {
              const active = farm.id === currentFarmId;
              return (
                <TouchableOpacity
                  key={farm.id}
                  style={[styles.farmItem, active && styles.farmItemActive]}
                  onPress={() => handleFarmChange(farm.id)}
                  activeOpacity={0.7}
                >
                  <Ionicons
                    name={active ? 'business' : 'business-outline'}
                    size={19}
                    color={active ? Colors.primary : Colors.text.secondary}
                  />
                  <Text style={[styles.farmName, active && styles.farmNameActive]} numberOfLines={1}>
                    {farm.name}
                  </Text>
                  {active && <Ionicons name="checkmark" size={18} color={Colors.primary} />}
                </TouchableOpacity>
              );
            })
          )}
        </View>

        {SECTIONS.map((section) => (
          <View key={section.title} style={styles.section}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            {section.items.map((item) => (
              <TouchableOpacity
                key={item.route}
                style={styles.item}
                onPress={() => go(item.route)}
                activeOpacity={0.7}
              >
                <Ionicons name={item.icon as any} size={20} color={Colors.primary} />
                <Text style={styles.itemLabel}>{item.label}</Text>
                {'preview' in item && item.preview && (
                  <View style={styles.soon}>
                    <Text style={styles.soonText}>Preview</Text>
                  </View>
                )}
              </TouchableOpacity>
            ))}
          </View>
        ))}
      </ScrollView>

      {/* Footer */}
      <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.sm }]}>
        <TouchableOpacity style={styles.footerItem} onPress={() => go('Settings')}>
          <Ionicons name="settings-outline" size={20} color={Colors.text.secondary} />
          <Text style={styles.footerText}>Settings</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.footerItem} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={20} color={Colors.severity.critical} />
          <Text style={[styles.footerText, { color: Colors.severity.critical }]}>Logout</Text>
        </TouchableOpacity>
      </View>

      {/* Farm Create Modal */}
      <FarmCreateModal
        visible={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onSuccess={async (newFarm) => {
          await loadFarms();
          await selectFarm(newFarm.id);
          // Next step for the admin: invite the farm's owner.
          go('Users');
        }}
      />
    </View>
  );
}

// ─── Export ───────────────────────────────────────────────────────────────────

const Drawer = createDrawerNavigator();

export default function DrawerNavigator() {
  const loadFarms = useFarmStore((state) => state.loadFarms);

  useEffect(() => {
    loadFarms();
  }, [loadFarms]);

  return (
    <Drawer.Navigator
      drawerContent={(props) => <DrawerContent {...props} />}
      screenOptions={{
        headerShown: false,
        drawerType: 'front',
        drawerStyle: {
          width: 300,
          backgroundColor: Colors.bg.card,
          borderTopRightRadius: 24,
          borderBottomRightRadius: 24,
          overflow: 'hidden',
        },
        overlayColor: Colors.overlay,
        swipeEdgeWidth: 50,
      }}
    >
      <Drawer.Screen name="App" component={AppStackNavigator} />
    </Drawer.Navigator>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  drawer: { flex: 1, backgroundColor: Colors.bg.card },
  profile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.base,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border.default,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 17, fontWeight: '700', color: Colors.onPrimary },
  profileName: { fontSize: Typography.md, fontWeight: '600', color: Colors.text.primary },
  profileEmail: { fontSize: Typography.sm, color: Colors.text.secondary, marginTop: 2 },
  roleBadge: {
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  roleText: { fontSize: Typography.xs, fontWeight: '700' },

  farmSection: {
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border.default,
  },
  farmSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingRight: Spacing.base,
  },
  addFarmSmallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
    backgroundColor: Colors.primary + '18',
  },
  addFarmSmallText: {
    fontSize: Typography.xs,
    fontWeight: '700',
    color: Colors.primary,
  },
  noFarmCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginHorizontal: Spacing.sm,
    marginVertical: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.primary + '10',
    borderColor: Colors.primary + '30',
    borderWidth: 1,
    borderRadius: Radius.md,
  },
  noFarmCardText: {
    fontSize: Typography.sm,
    fontWeight: '600',
    color: Colors.primary,
  },
  farmItem: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginHorizontal: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: 12,
  },
  farmItemActive: { backgroundColor: Colors.primaryMuted },
  farmName: { flex: 1, fontSize: Typography.base, color: Colors.text.primary },
  farmNameActive: { color: Colors.primary, fontWeight: '700' },

  section: { paddingTop: Spacing.md },
  sectionTitle: {
    fontSize: Typography.xs,
    fontWeight: '700',
    color: Colors.text.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: Spacing.base,
    paddingBottom: Spacing.xs,
  },
  item: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.md,
    marginHorizontal: Spacing.sm,
    borderRadius: 12,
  },
  itemLabel: { flex: 1, fontSize: Typography.base, color: Colors.text.primary },
  soon: {
    backgroundColor: Colors.bg.elevated,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  soonText: { fontSize: 11, color: Colors.text.secondary, fontWeight: '600' },

  footer: { borderTopWidth: 1, borderTopColor: Colors.border.default, padding: Spacing.sm, gap: 2 },
  footerItem: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.md,
    borderRadius: 12,
  },
  footerText: { fontSize: Typography.base, fontWeight: '600', color: Colors.text.primary },
});
