/**
 * RootNavigator - Routing auth vs app principal
 * Redirige vers Login si non authentifié, DrawerNavigator sinon
 */
import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { useAuthStore } from '../store/authStore';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { RootStackParamList } from '../types';
import LoginScreen    from '../screens/LoginScreen';
import DrawerNavigator from './DrawerNavigator';

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function RootNavigator() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const reducedMotion = useReducedMotion();

  return (
    // Signing in or out cross-fades between the login screen and the app.
    <Stack.Navigator screenOptions={{ headerShown: false, animation: reducedMotion ? 'none' : 'fade' }}>
      {isAuthenticated ? (
        <Stack.Screen name="Main" component={DrawerNavigator} />
      ) : (
        <Stack.Screen name="Login" component={LoginScreen} />
      )}
    </Stack.Navigator>
  );
}