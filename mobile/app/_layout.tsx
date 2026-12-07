import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SettingsProvider } from '../src/storage/settings';
import { SessionProvider } from '../src/session/SessionContext';

export default function RootLayout() {
  return (
    <SettingsProvider>
      <SessionProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#F5F2EC' } }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="settings" options={{ presentation: "modal" }} />
          <Stack.Screen name="partner-display" options={{ presentation: 'fullScreenModal' as const, animation: 'fade' as const }} />
        </Stack>
      </SessionProvider>
    </SettingsProvider>
  );
}
