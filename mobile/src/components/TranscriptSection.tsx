import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Speech from 'expo-speech';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { TranscriptToken } from '../../../frontend/src/types/asl';
import { composeTranscriptMessage } from '../../../frontend/src/transcript/phraseComposer';
import { glossToEnglish } from '../../../frontend/src/data/vocabulary';
import { theme } from '../theme';

interface Props {
  tokens: TranscriptToken[];
  highContrast?: boolean;
  canUndo: boolean;
  speechRate: number;
  speechVoiceIdentifier: string;
  onDelete: (id: string) => void;
  onEdit: (id: string, gloss: string, englishLabel: string) => void;
  onUndo: () => void;
  onClear: () => void;
}

export function TranscriptSection({
  tokens, canUndo, speechRate, speechVoiceIdentifier, onDelete, onEdit, onUndo, onClear, highContrast = false,
}: Props) {
  const [phraseView, setPhraseView] = useState(true);
  const [speaking, setSpeaking] = useState(false);
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState<TranscriptToken | null>(null);
  const [editValue, setEditValue] = useState('');
  const composed = useMemo(() => composeTranscriptMessage(tokens), [tokens]);
  const rawText = tokens.map((token) => token.gloss).join(' ');
  const displayedText = phraseView ? composed.readableText : tokens.map((token) => token.englishLabel).join(' ');
  const exportText = [
    'ClearSign conversation transcript',
    `Exported: ${new Date().toISOString()}`,
    '',
    'Confirmed ASL glosses:',
    rawText,
    '',
    'Readable message:',
    displayedText,
    '',
    'Note: ClearSign is an isolated-sign communication assistant. Readable phrases are constrained rules, not general ASL grammar translation.',
  ].join('\n');

  const speak = () => {
    if (!displayedText.trim()) return;
    void Speech.stop();
    setMessage('');
    setSpeaking(true);
    Speech.speak(displayedText, {
      rate: speechRate,
      voice: speechVoiceIdentifier || undefined,
      onDone: () => setSpeaking(false),
      onStopped: () => setSpeaking(false),
      onError: () => { setSpeaking(false); setMessage('The selected device voice could not speak this message.'); },
    });
  };

  const share = async () => {
    if (!exportText.trim()) return;
    try {
      const file = new File(Paths.cache, `clearsign-transcript-${Date.now()}.txt`);
      await file.write(exportText);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, { mimeType: 'text/plain', dialogTitle: 'Share ClearSign transcript' });
      } else {
        await Share.share({ title: 'ClearSign transcript', message: exportText });
      }
      setMessage('Transcript ready to share.');
    } catch {
      await Share.share({ title: 'ClearSign transcript', message: exportText });
    }
  };

  const copy = async () => {
    await Clipboard.setStringAsync(displayedText);
    setMessage('Confirmed message copied.');
  };

  const beginEdit = (token: TranscriptToken) => {
    setEditing(token);
    setEditValue(token.gloss);
  };

  const saveEdit = () => {
    if (!editing || !editValue.trim()) return;
    const clean = editValue.trim().toUpperCase();
    onEdit(editing.id, clean, glossToEnglish(clean));
    setEditing(null);
  };

  return (
    <View style={[styles.card, highContrast && styles.highContrastCard]}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Conversation</Text>
          <Text style={styles.caption}>Only confirmed or manually entered words appear here.</Text>
        </View>
        <Text style={styles.count}>{tokens.length} {tokens.length === 1 ? 'WORD' : 'WORDS'}</Text>
      </View>
      {tokens.length === 0 ? (
        <View style={styles.empty}><Text style={styles.emptyTitle}>Your message will appear here</Text><Text style={styles.body}>Confirm a sign or add a manually fingerspelled word. Predictions are never inserted automatically.</Text></View>
      ) : (
        <>
          <Text style={styles.label}>RAW CONFIRMED GLOSSES</Text>
          <View style={styles.chips}>
            {tokens.map((token) => <View key={token.id} style={styles.chip}>
              <Text style={styles.chipText}>{token.gloss}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${token.gloss}`} onPress={() => beginEdit(token)} hitSlop={8}><Text style={styles.editGlyph}>✎</Text></Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${token.gloss}`} onPress={() => onDelete(token.id)} hitSlop={8}><Text style={styles.deleteGlyph}>×</Text></Pressable>
            </View>)}
          </View>
          <View style={styles.phraseHeader}><Text style={styles.label}>READABLE MESSAGE</Text><Pressable accessibilityRole="switch" accessibilityState={{ checked: phraseView }} onPress={() => setPhraseView((v) => !v)}><Text style={styles.toggle}>{phraseView ? 'Rule phrase ✓' : 'Gloss words'}</Text></Pressable></View>
          <Text style={styles.messageText}>{displayedText || rawText}</Text>
          {composed.usedPatternRule ? <Text style={styles.caption}>This wording came from a constrained phrase rule. The raw glosses above remain the source record.</Text> : null}
        </>
      )}
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" disabled={!tokens.length} onPress={speak} style={[styles.primaryAction, !tokens.length && styles.disabled]}><Text style={styles.primaryText}>{speaking ? 'Speaking…' : 'Speak'}</Text></Pressable>
        <Pressable accessibilityRole="button" disabled={!tokens.length} onPress={() => { void copy(); }} style={[styles.secondaryAction, !tokens.length && styles.disabled]}><Text style={styles.secondaryText}>Copy</Text></Pressable>
        <Pressable accessibilityRole="button" disabled={!tokens.length} onPress={() => { void share(); }} style={[styles.secondaryAction, !tokens.length && styles.disabled]}><Text style={styles.secondaryText}>Export / share</Text></Pressable>
      </View>
      {speaking ? <Pressable onPress={() => { void Speech.stop(); setSpeaking(false); }} accessibilityRole="button" style={styles.stopSpeak}><Text style={styles.stopSpeakText}>Stop speaking</Text></Pressable> : null}
      <View style={styles.footerActions}>
        <Pressable accessibilityRole="button" disabled={!canUndo} onPress={onUndo}><Text style={[styles.footerAction, !canUndo && styles.muted]}>Undo</Text></Pressable>
        <Pressable accessibilityRole="button" disabled={!tokens.length} onPress={onClear}><Text style={[styles.footerAction, !tokens.length && styles.muted]}>Clear transcript</Text></Pressable>
      </View>
      {message ? <Text accessibilityRole="text" style={styles.feedback}>{message}</Text> : null}
      <Modal visible={Boolean(editing)} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
        <View style={styles.modalBackdrop}><View style={styles.modalCard}>
          <Text style={styles.title}>Edit transcript word</Text>
          <Text style={styles.caption}>Editing changes the transcript text only; it does not change model predictions.</Text>
          <TextInput autoCapitalize="characters" value={editValue} onChangeText={setEditValue} accessibilityLabel="Edited gloss or word" style={styles.editInput} />
          <View style={styles.actions}>
            <Pressable onPress={() => setEditing(null)} style={styles.secondaryAction}><Text style={styles.secondaryText}>Cancel</Text></Pressable>
            <Pressable onPress={saveEdit} disabled={!editValue.trim()} style={styles.primaryAction}><Text style={styles.primaryText}>Save edit</Text></Pressable>
          </View>
        </View></View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  highContrastCard: { backgroundColor: '#FFFFFF', borderColor: '#000000', borderWidth: 2 },
  card: { backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 18, padding: 16, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: theme.colors.ink, fontSize: 18, fontWeight: '900' },
  caption: { color: theme.colors.muted, fontSize: 10, lineHeight: 15 },
  count: { color: theme.colors.teal, fontWeight: '900', fontSize: 9, letterSpacing: 1 },
  empty: { backgroundColor: theme.colors.background, padding: 16, borderRadius: 12, gap: 5 },
  emptyTitle: { color: theme.colors.ink, fontSize: 14, fontWeight: '800' },
  body: { color: theme.colors.muted, fontSize: 12, lineHeight: 18 },
  label: { color: theme.colors.muted, fontSize: 9, fontWeight: '900', letterSpacing: 1.1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { backgroundColor: '#E8F2EE', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 8 },
  chipText: { color: '#174F45', fontFamily: 'monospace', fontSize: 12, fontWeight: '900' },
  editGlyph: { color: theme.colors.teal, fontWeight: '900', fontSize: 14 },
  deleteGlyph: { color: theme.colors.danger, fontWeight: '900', fontSize: 18, lineHeight: 18 },
  phraseHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  toggle: { color: theme.colors.teal, fontSize: 10, fontWeight: '900' },
  messageText: { color: theme.colors.ink, fontSize: 21, fontWeight: '800', lineHeight: 29 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  primaryAction: { backgroundColor: theme.colors.teal, paddingHorizontal: 14, paddingVertical: 11, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#FFFFFF', fontWeight: '900', fontSize: 11 },
  secondaryAction: { backgroundColor: theme.colors.background, borderWidth: 1, borderColor: theme.colors.border, paddingHorizontal: 13, paddingVertical: 11, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { color: theme.colors.ink, fontWeight: '800', fontSize: 11 },
  disabled: { opacity: 0.35 },
  stopSpeak: { borderRadius: 10, backgroundColor: '#F7E6E2', alignSelf: 'flex-start', padding: 10 },
  stopSpeakText: { color: '#8D3D35', fontWeight: '900', fontSize: 11 },
  footerActions: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: theme.colors.border, paddingTop: 10 },
  footerAction: { color: theme.colors.teal, fontWeight: '800', fontSize: 11 },
  muted: { color: '#A2AAA6' },
  feedback: { color: theme.colors.tealDark, fontSize: 11, fontWeight: '700' },
  modalBackdrop: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(12,22,20,0.5)' },
  modalCard: { backgroundColor: theme.colors.surface, borderRadius: 18, padding: 18, gap: 12 },
  editInput: { backgroundColor: theme.colors.background, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 10, padding: 12, color: theme.colors.ink, fontSize: 15 },
});
