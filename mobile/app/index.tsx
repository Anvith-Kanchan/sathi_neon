import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Redirect, useRouter } from 'expo-router';
import { theme } from '../src/theme';

const ONBOARDING_KEY = 'clearsign:onboarding:v1';

export default function OnboardingScreen() {
  const [checking, setChecking] = useState(true);
  const [complete, setComplete] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const router = useRouter();

  useEffect(() => {
    AsyncStorage.getItem(ONBOARDING_KEY).then((value) => setComplete(value === 'done')).finally(() => setChecking(false));
  }, []);

  if (checking) return <View style={styles.loading}><ActivityIndicator color={theme.colors.teal} /></View>;
  if (complete) return <Redirect href="/(tabs)/translate" />;

  const continueToApp = async () => {
    await AsyncStorage.setItem(ONBOARDING_KEY, 'done');
    router.replace('/(tabs)/translate');
  };

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <Text style={styles.eyebrow}>LOCAL-FIRST COMMUNICATION</Text>
      <Text style={styles.brand}>ClearSign</Text>
      <View style={styles.hero}>
        <Text style={styles.kicker}>A clearer conversation</Text>
        <Text style={styles.headline}>Sign. Confirm. Connect.</Text>
        <Text style={styles.heroText}>A communication assistant for a limited set of isolated ASL signs, with candidate review before anything enters the transcript or is spoken.</Text>
      </View>
      <View style={styles.notice}>
        <Text style={styles.noticeTitle}>Important model limitation</Text>
        <Text style={styles.noticeText}>The bundled ClearSign weights are synthetic pipeline-verification weights. They are not trained or validated for real-world ASL recognition. Sample replay checks that the software pipeline runs; it does not demonstrate sign accuracy.</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Camera and privacy</Text>
        <Text style={styles.body}>The camera is requested only when you press Start. Frames, hand landmarks and model inference are designed to stay on this device. No account or cloud inference service is required.</Text>
        <Text style={styles.body}>Optional speech dictation is not enabled in this mobile build. Typing partner replies remains available, and the app does not request microphone access.</Text>
      </View>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: accepted }} onPress={() => setAccepted((v) => !v)} style={styles.acceptRow}>
        <View style={[styles.checkbox, accepted && styles.checkboxChecked]}>{accepted ? <Text style={styles.check}>✓</Text> : null}</View>
        <Text style={styles.acceptText}>I understand the model is for pipeline verification, not validated ASL translation.</Text>
      </Pressable>
      <Pressable accessibilityRole="button" disabled={!accepted} onPress={() => void continueToApp()} style={[styles.button, !accepted && styles.disabled]}>
        <Text style={styles.buttonText}>Continue to ClearSign</Text>
      </Pressable>
      <Text style={styles.footer}>Camera remains off until you explicitly start it.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: theme.colors.background },
  content: { padding: 24, paddingTop: 64, paddingBottom: 48, gap: 18 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.background },
  eyebrow: { color: theme.colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 2 },
  brand: { color: theme.colors.ink, fontSize: 32, fontWeight: '900' },
  hero: { backgroundColor: theme.colors.ink, padding: 24, borderRadius: 24, gap: 10 },
  kicker: { color: '#9AD8CC', letterSpacing: 1.5, fontSize: 11, fontWeight: '800' },
  headline: { color: '#FFFFFF', fontSize: 31, lineHeight: 38, fontWeight: '900', letterSpacing: -0.8 },
  heroText: { color: '#E4E9E4', fontSize: 14, lineHeight: 22 },
  notice: { backgroundColor: '#F7EBD5', borderLeftWidth: 4, borderLeftColor: theme.colors.amber, borderRadius: 12, padding: 16, gap: 6 },
  noticeTitle: { color: '#714D13', fontSize: 14, fontWeight: '900' },
  noticeText: { color: '#604C2E', fontSize: 13, lineHeight: 20 },
  card: { backgroundColor: theme.colors.surface, padding: 18, borderRadius: 16, borderWidth: 1, borderColor: theme.colors.border, gap: 8 },
  cardTitle: { color: theme.colors.ink, fontSize: 17, fontWeight: '900' },
  body: { color: theme.colors.muted, fontSize: 13, lineHeight: 20 },
  acceptRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  checkbox: { width: 24, height: 24, borderWidth: 1.5, borderColor: theme.colors.muted, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  checkboxChecked: { backgroundColor: theme.colors.teal, borderColor: theme.colors.teal },
  check: { color: '#FFFFFF', fontWeight: '900' },
  acceptText: { flex: 1, color: theme.colors.ink, fontSize: 13, lineHeight: 19 },
  button: { backgroundColor: theme.colors.teal, padding: 16, borderRadius: 14, alignItems: 'center' },
  disabled: { opacity: 0.4 },
  buttonText: { color: '#FFFFFF', fontWeight: '900', fontSize: 15 },
  footer: { color: theme.colors.muted, fontSize: 11, textAlign: 'center' },
});
