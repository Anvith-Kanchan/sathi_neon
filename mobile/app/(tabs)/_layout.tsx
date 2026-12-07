import React from 'react';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '../../src/theme';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.teal,
        tabBarInactiveTintColor: theme.colors.muted,
        tabBarStyle: {
          backgroundColor: theme.colors.surface,
          borderTopColor: theme.colors.border,
          height: 70,
          paddingTop: 8,
          paddingBottom: 9,
        },
        tabBarLabelStyle: { fontSize: 10, fontWeight: '800', letterSpacing: 0.2 },
      }}
    >
      <Tabs.Screen name="translate" options={{ title: 'Translate', tabBarIcon: ({ color, size }) => <Ionicons name="hand-left-outline" color={String(color)} size={size} /> }} />
      <Tabs.Screen name="vocabulary" options={{ title: 'Signs', tabBarIcon: ({ color, size }) => <Ionicons name="book-outline" color={String(color)} size={size} /> }} />
      <Tabs.Screen name="practice" options={{ title: 'Practice', tabBarIcon: ({ color, size }) => <Ionicons name="school-outline" color={String(color)} size={size} /> }} />
      <Tabs.Screen name="privacy" options={{ title: 'Privacy', tabBarIcon: ({ color, size }) => <Ionicons name="shield-checkmark-outline" color={String(color)} size={size} /> }} />
    </Tabs>
  );
}
