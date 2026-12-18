/**
 * MainNavigator - Bottom tab navigation
 * ☰ hamburger en haut à gauche sur tous les écrans principaux
 * ← retour sur écrans profonds (AnimalDetail, AnimalForm)
 */
import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, DrawerActions } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { pushAnimation, useReducedMotion } from '../hooks/useReducedMotion';

import { MainTabParamList, AnimalsStackParamList, AlertsStackParamList } from '../types';
import { Colors, Radius, Spacing, Typography } from '../constants/config';
import { useActiveAlerts } from '../hooks/useAlerts';

import DashboardScreen  from '../screens/DashboardScreen';
import MapScreen        from '../screens/MapScreen';
import AnimalsListScreen from '../screens/AnimalsListScreen';
import AnimalDetailScreen from '../screens/AnimalDetailScreen';
import AnimalFormScreen  from '../screens/AnimalFormScreen';
import AlertsListScreen  from '../screens/AlertsListScreen';
import ProfileScreen     from '../screens/ProfileScreen';
import { withFarm } from '../components/RequireFarm';
import { useFarmStore } from '../store/farmStore';

// Farm-scoped screens ask for a farm instead of loading data when none is selected.
const FarmDashboard = withFarm(DashboardScreen);
const FarmMap = withFarm(MapScreen);
const FarmAnimalsList = withFarm(AnimalsListScreen);
const FarmAlertsList = withFarm(AlertsListScreen);

// ─── Bouton hamburger ─────────────────────────────────────────────────────────

function HamburgerButton() {
  const navigation = useNavigation<any>();
  return (
    <TouchableOpacity
      onPress={() => navigation.dispatch(DrawerActions.openDrawer())}
      hitSlop={12}
      style={{ padding: 4, marginLeft: 8 }}
    >
      <Ionicons name="menu-outline" size={26} color={Colors.text.primary} />
    </TouchableOpacity>
  );
}

// ─── Stacks ───────────────────────────────────────────────────────────────────

const AnimalsStack = createNativeStackNavigator<AnimalsStackParamList>();
function AnimalsNavigator() {
  // A new farm remounts the stack on the list: no detail of another farm's animal survives.
  const currentFarmId = useFarmStore((state) => state.currentFarmId);
  const reducedMotion = useReducedMotion();
  return (
    <AnimalsStack.Navigator
      key={String(currentFarmId)}
      screenOptions={{ headerShown: false, animation: pushAnimation(reducedMotion), animationDuration: 300 }}
    >
      <AnimalsStack.Screen name="AnimalsList"  component={FarmAnimalsList} />
      <AnimalsStack.Screen name="AnimalDetail" component={AnimalDetailScreen} />
      <AnimalsStack.Screen name="AnimalForm"   component={AnimalFormScreen} />
    </AnimalsStack.Navigator>
  );
}

const AlertsStack = createNativeStackNavigator<AlertsStackParamList>();
function AlertsNavigator() {
  const reducedMotion = useReducedMotion();
  return (
    <AlertsStack.Navigator
      screenOptions={{ headerShown: false, animation: pushAnimation(reducedMotion), animationDuration: 300 }}
    >
      <AlertsStack.Screen name="AlertsList" component={FarmAlertsList} />
    </AlertsStack.Navigator>
  );
}

// ─── Badge aleres ────────────────────────────────────────────────────────────
function AlertsBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <View style={styles.badge}>
      <Text style={styles.badgeText}>{count > 99 ? '99+' : count}</Text>
    </View>
  );
}

// ─── Tab Navigator ────────────────────────────────────────────────────────────

const Tab = createBottomTabNavigator<MainTabParamList>();

const TAB_TITLES: Record<string, string> = {
  Dashboard: 'Dashboard',
  Alerts:    'Alerts',
  Profile:   'Profile',
};

export default function MainNavigator() {
  const { data: alertsData } = useActiveAlerts();
  const unresolvedCount = alertsData?.unresolved_count ?? 0;
  // The bar grows by the system gesture area so labels are never clipped.
  const insets = useSafeAreaInsets();
  const tabBarInset = { height: 64 + insets.bottom, paddingBottom: insets.bottom + 6 };
  const reducedMotion = useReducedMotion();

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        // Header natif avec ☰ pour Dashboard, Alerts, Profile
        headerShown: !!TAB_TITLES[route.name],
        headerStyle: styles.tabHeader,
        headerTitleStyle: styles.tabHeaderTitle,
        headerShadowVisible: false,
        headerTitle: TAB_TITLES[route.name] ?? '',
        headerLeft: () => <HamburgerButton />,

        // Switching tabs cross-fades the content.
        animation: reducedMotion ? 'none' : 'fade',
        transitionSpec: { animation: 'timing', config: { duration: 200 } },

        // Tab bar
        tabBarStyle: [styles.tabBar, tabBarInset],
        tabBarActiveTintColor: Colors.primary,
        tabBarInactiveTintColor: Colors.text.muted,
        tabBarLabelStyle: styles.tabLabel,
        tabBarIcon: ({ color, focused }) => {
          const icons: Record<string, [string, string]> = {
            Dashboard: ['home',          'home-outline'],
            Map:       ['map',           'map-outline'],
            Animals:   ['paw',           'paw-outline'],
            Alerts:    ['notifications', 'notifications-outline'],
            Profile:   ['person',        'person-outline'],
          };
          const [active, inactive] = icons[route.name] ?? ['help-circle', 'help-circle-outline'];
          // Active tab: icon on a soft green pill.
          return (
            <View style={[styles.tabIconPill, focused && styles.tabIconPillActive]}>
              <Ionicons name={(focused ? active : inactive) as any} size={22} color={color} />
            </View>
          );
        },
      })}
    >
      <Tab.Screen
        name="Dashboard"
        component={FarmDashboard}
        options={{ tabBarLabel: 'Home' }}
      />
      {/* Map : header géré par MapScreen lui-même (overlay transparent) */}
      <Tab.Screen
        name="Map"
        component={FarmMap}
        options={{ tabBarLabel: 'Map', headerShown: false }}
      />
      {/* Troupeau : header géré par AnimalsListScreen (ScreenHeader component) */}
      <Tab.Screen
        name="Animals"
        component={AnimalsNavigator}
        // Leaving the Herd tab returns it to the list: old details are never shown again.
        options={{ tabBarLabel: 'Herd', headerShown: false, popToTopOnBlur: true }}
      />
      <Tab.Screen
        name="Alerts"
        component={AlertsNavigator}
        // Header drawn by AlertsListScreen (ScreenHeader with the menu button), as for the Herd tab.
        options={{
          tabBarLabel: 'Alerts',
          headerShown: false,
          tabBarBadge: unresolvedCount > 0 ? unresolvedCount : undefined,
          tabBarBadgeStyle: styles.tabBadge,
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{ tabBarLabel: 'Profile' }}
      />
    </Tab.Navigator>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  tabHeader: {
    backgroundColor: Colors.bg.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border.default,
    elevation: 0,
  },
  tabHeaderTitle: {
    fontSize: Typography.md,
    fontWeight: '700',
    color: Colors.text.primary,
  },
  tabBar: {
    backgroundColor: Colors.bg.card,
    borderTopColor: Colors.border.default,
    borderTopWidth: 1,
    paddingTop: 6,
  },
  tabLabel: {
    fontSize: Typography.xs,
    fontWeight: '600',
    marginTop: 2,
  },
  tabIconPill: {
    width: 56,
    height: 30,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabIconPillActive: { backgroundColor: Colors.primaryMuted },
  tabBadge: {
    backgroundColor: Colors.severity.critical,
    fontSize: 10,
    fontWeight: '700',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -8,
    backgroundColor: Colors.severity.critical,
    borderRadius: 9,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    color: Colors.onPrimary,
    fontSize: 10,
    fontWeight: '700',
  },
});