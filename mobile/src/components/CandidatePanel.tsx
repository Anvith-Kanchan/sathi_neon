import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { RecognitionDecision } from '../../../frontend/src/types/asl';
import { CORE_VOCABULARY } from '../../../frontend/src/data/vocabulary';
import { theme } from '../theme';

interface Props {
  decision: RecognitionDecision | null;
  highContrast?: boolean;
  onConfirm: (gloss: string, englishLabel: string, confidence?: number, correction?: boolean) => void;
  onDismiss: () => void;
}

export function CandidatePanel({ decision, onConfirm, onDismiss, highContrast = false }: Props) {
  const [manualOpen, setManualOpen] = useState(false);
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => CORE_VOCABULARY.filter((item) => {
    const q = query.trim().toLowerCase();
    return !q || item.gloss.toLowerCase().includes(q) || item.englishLabel.toLowerCase().includes(q);
  }), [query]);

  if (!decision) {
    return <View style={[styles.card, highContrast && styles.highContrastCard]}>
      <View style={styles.row}><Text style={styles.title}>Current sign</Text><Text style={styles.ready}>READY</Text></View>
      <Text style={styles.body}>Make one supported isolated sign in front of the camera. Review the candidate before adding anything to the transcript.</Text>
      <Pressable onPress={() => setManualOpen(true)} accessibilityRole="button" style={styles.secondaryButton}><Text style={styles.secondaryText}>Correct manually</Text></Pressable>
      <ManualPicker visible={manualOpen} query={query} setQuery={setQuery} onClose={() => setManualOpen(false)} onSelect={(g, e) => { setManualOpen(false); onConfirm(g, e, undefined, true); }} items={filtered} />
    </View>;
  }

  const confident = decision.status === 'CONFIDENT';
  const top = decision.candidates[0];
  return <View style={[styles.card, highContrast && styles.highContrastCard]}>
    <View style={styles.row}><Text style={styles.title}>Candidate review</Text><Text style={[styles.status, confident ? styles.statusGood : styles.statusWarn]}>{confident ? 'REVIEW & CONFIRM' : 'ABSTAINED'}</Text></View>
    <Text style={styles.gloss}>{top?.englishLabel ?? 'No supported candidate'}</Text>
    {top ? <Text style={styles.code}>{top.gloss} · {(top.probability * 100).toFixed(1)}%</Text> : null}
    <Text style={styles.body}>{confident ? 'This score passed the existing confidence, entropy, margin and tracking checks. Confirm only if it matches the sign.' : decision.reason}</Text>
    <View style={styles.metrics}>
      <Metric label="Confidence" value={`${(decision.top1Prob * 100).toFixed(1)}%`} />
      <Metric label="Margin" value={`${(decision.margin * 100).toFixed(1)}%`} />
      <Metric label="Tracking" value={`${(decision.trackingQuality * 100).toFixed(0)}%`} />
    </View>
    {confident && top ? <Pressable onPress={() => onConfirm(top.gloss, top.englishLabel, top.probability, false)} accessibilityRole="button" style={styles.primaryButton}><Text style={styles.primaryText}>Confirm {top.englishLabel}</Text></Pressable> : null}
    <Text style={styles.subheading}>ALTERNATIVES</Text>
    {decision.candidates.map((item) => <View key={item.gloss} style={styles.candidateRow}>
      <View style={{ flex: 1, gap: 2 }}><Text style={styles.candidateName}>{item.englishLabel} <Text style={styles.mutedCode}>{item.gloss}</Text></Text><Text style={styles.prob}>{(item.probability * 100).toFixed(1)}% calibrated score</Text></View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Select ${item.englishLabel} as a manual correction`} style={styles.useButton} onPress={() => onConfirm(item.gloss, item.englishLabel, item.probability, !confident || item.gloss !== top?.gloss)}><Text style={styles.useText}>Use</Text></Pressable>
    </View>)}
    <View style={styles.rowActions}>
      <Pressable onPress={onDismiss} accessibilityRole="button" style={styles.secondaryButton}><Text style={styles.secondaryText}>Reject / retry</Text></Pressable>
      <Pressable onPress={() => setManualOpen(true)} accessibilityRole="button" style={styles.secondaryButton}><Text style={styles.secondaryText}>Correct manually</Text></Pressable>
    </View>
    <ManualPicker visible={manualOpen} query={query} setQuery={setQuery} onClose={() => setManualOpen(false)} onSelect={(g, e) => { setManualOpen(false); onConfirm(g, e, undefined, true); }} items={filtered} />
  </View>;
}

function Metric({ label, value }: { label: string; value: string }) {
  return <View style={styles.metric}><Text style={styles.metricValue}>{value}</Text><Text style={styles.metricLabel}>{label}</Text></View>;
}

function ManualPicker({ visible, query, setQuery, onClose, onSelect, items }: {
  visible: boolean; query: string; setQuery: (value: string) => void; onClose: () => void;
  onSelect: (gloss: string, english: string) => void; items: typeof CORE_VOCABULARY;
}) {
  return <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
    <View style={styles.modalBackdrop}><View style={styles.modalCard}>
      <View style={styles.row}><Text style={styles.title}>Choose a manual correction</Text><Pressable onPress={onClose} accessibilityRole="button"><Text style={styles.close}>Close</Text></Pressable></View>
      <TextInput accessibilityLabel="Search supported signs" value={query} onChangeText={setQuery} placeholder="Search 20 supported signs…" placeholderTextColor={theme.colors.muted} style={styles.search} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 6 }}>
        {items.map((item) => <Pressable key={item.gloss} onPress={() => onSelect(item.gloss, item.englishLabel)} style={styles.pickRow}><Text style={styles.candidateName}>{item.englishLabel}</Text><Text style={styles.mutedCode}>{item.gloss}</Text></Pressable>)}
      </ScrollView>
    </View></View>
  </Modal>;
}

const styles = StyleSheet.create({
  highContrastCard: { backgroundColor: '#FFFFFF', borderColor: '#000000', borderWidth: 2 },
  card: { backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 18, padding: 16, gap: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { color: theme.colors.ink, fontSize: 17, fontWeight: '900' },
  ready: { color: theme.colors.teal, fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  status: { fontSize: 9, letterSpacing: 0.8, fontWeight: '900', paddingHorizontal: 8, paddingVertical: 6, borderRadius: 20, overflow: 'hidden' },
  statusGood: { color: '#175C4C', backgroundColor: '#DCEFE8' },
  statusWarn: { color: '#815414', backgroundColor: '#F8EBCF' },
  gloss: { color: theme.colors.ink, fontSize: 26, fontWeight: '900', letterSpacing: -0.5 },
  code: { color: theme.colors.teal, fontFamily: 'monospace', fontSize: 13, fontWeight: '800' },
  body: { color: theme.colors.muted, fontSize: 12, lineHeight: 19 },
  metrics: { flexDirection: 'row', gap: 8 },
  metric: { flex: 1, backgroundColor: theme.colors.background, padding: 10, borderRadius: 10, alignItems: 'center', gap: 2 },
  metricValue: { color: theme.colors.ink, fontSize: 15, fontWeight: '900' },
  metricLabel: { color: theme.colors.muted, fontSize: 10 },
  primaryButton: { backgroundColor: theme.colors.teal, padding: 14, borderRadius: 12, alignItems: 'center' },
  primaryText: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },
  subheading: { color: theme.colors.muted, fontSize: 10, fontWeight: '900', letterSpacing: 1.2, marginTop: 4 },
  candidateRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.colors.border, gap: 8 },
  candidateName: { color: theme.colors.ink, fontSize: 13, fontWeight: '800' },
  mutedCode: { color: theme.colors.teal, fontFamily: 'monospace', fontWeight: '800' },
  prob: { color: theme.colors.muted, fontSize: 10 },
  useButton: { backgroundColor: '#E3F0EC', borderRadius: 9, paddingHorizontal: 13, paddingVertical: 8 },
  useText: { color: '#165E50', fontSize: 12, fontWeight: '900' },
  rowActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  secondaryButton: { borderWidth: 1, borderColor: theme.colors.border, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, alignSelf: 'flex-start' },
  secondaryText: { color: theme.colors.ink, fontSize: 11, fontWeight: '800' },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(12,22,20,0.48)' },
  modalCard: { maxHeight: '82%', backgroundColor: theme.colors.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18, gap: 12 },
  close: { color: theme.colors.teal, fontWeight: '900', fontSize: 12 },
  search: { backgroundColor: theme.colors.background, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, color: theme.colors.ink },
  pickRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 12, borderRadius: 10, borderWidth: 1, borderColor: theme.colors.border },
});
