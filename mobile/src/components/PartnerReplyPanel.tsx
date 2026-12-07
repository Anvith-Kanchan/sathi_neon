import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import { theme } from '../theme';

export function PartnerReplyPanel({ onDisplay, highContrast = false }: { onDisplay: (text: string) => void; highContrast?: boolean }) {
  const [draft, setDraft] = useState('');
  const [recent, setRecent] = useState<string[]>([]);
  const [listening, setListening] = useState(false);
  const [speechAvailable, setSpeechAvailable] = useState(false);
  const [offlineEnglishInstalled, setOfflineEnglishInstalled] = useState(Platform.OS !== 'android');
  const [speechMessage, setSpeechMessage] = useState('Checking on-device speech support…');

  const refreshSpeechSupport = async () => {
    try {
      const available = ExpoSpeechRecognitionModule.supportsOnDeviceRecognition() &&
        ExpoSpeechRecognitionModule.isRecognitionAvailable();
      setSpeechAvailable(available);
      if (!available) {
        setSpeechMessage('On-device speech recognition is not supported or available on this device. Typing remains available.');
        return;
      }
      if (Platform.OS === 'android') {
        const locales = await ExpoSpeechRecognitionModule.getSupportedLocales({
          androidRecognitionServicePackage: 'com.google.android.as',
        });
        const installed = (locales.installedLocales ?? []).some((locale) =>
          ['en-us', 'en_us', 'en'].includes(locale.toLowerCase()),
        );
        setOfflineEnglishInstalled(installed);
        setSpeechMessage(installed
          ? 'On-device English dictation is available.'
          : 'The Android offline English speech model is not installed yet. You can request its system download.');
      } else {
        setOfflineEnglishInstalled(true);
        setSpeechMessage('On-device speech recognition is available. Dictation will not fall back to a network recognizer.');
      }
    } catch {
      setSpeechAvailable(false);
      setSpeechMessage('Could not verify on-device speech support. Typing remains available.');
    }
  };

  useEffect(() => {
    const startListener = ExpoSpeechRecognitionModule.addListener('start', () => {
      setListening(true);
      setSpeechMessage('Listening on-device. Speak a short reply.');
    });
    const endListener = ExpoSpeechRecognitionModule.addListener('end', () => {
      setListening(false);
      setSpeechMessage('Dictation stopped. Review the text before displaying it.');
    });
    const resultListener = ExpoSpeechRecognitionModule.addListener('result', (event) => {
      const recognized = (event.results ?? []).map((result) => result.transcript).filter(Boolean).join(' ').trim();
      if (recognized) setDraft(recognized);
    });
    const errorListener = ExpoSpeechRecognitionModule.addListener('error', (event) => {
      setListening(false);
      const reason = event.message || event.error || 'The local recognizer could not process speech.';
      setSpeechMessage(`${reason} You can continue by typing.`);
    });
    void refreshSpeechSupport();
    return () => {
      ExpoSpeechRecognitionModule.abort();
      startListener.remove();
      endListener.remove();
      resultListener.remove();
      errorListener.remove();
    };
  }, []);

  const submit = () => {
    const clean = draft.trim();
    if (!clean) return;
    setRecent((items) => [...items, clean].slice(-3));
    setDraft('');
    onDisplay(clean);
  };

  const startDictation = async () => {
    setSpeechMessage('');
    if (!speechAvailable || !ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
      setSpeechMessage('On-device speech recognition is unavailable on this device. Use typed replies instead.');
      return;
    }
    if (Platform.OS === 'android' && !offlineEnglishInstalled) {
      setSpeechMessage('Install the offline English model before dictating. ClearSign will not use a cloud speech fallback.');
      return;
    }
    try {
      // Permission is requested only after the user explicitly presses Dictate.
      const permission = await ExpoSpeechRecognitionModule.requestMicrophonePermissionsAsync();
      if (!permission.granted) {
        setSpeechMessage('Microphone permission was not granted. Typing remains available.');
        return;
      }
      ExpoSpeechRecognitionModule.start({
        lang: 'en-US',
        interimResults: true,
        continuous: false,
        requiresOnDeviceRecognition: true,
        androidRecognitionServicePackage: 'com.google.android.as',
        iosTaskHint: 'dictation',
        iosVoiceProcessingEnabled: true,
        recordingOptions: { persist: false },
      });
    } catch (error) {
      setListening(false);
      setSpeechMessage(error instanceof Error ? error.message : 'Could not start on-device dictation. Use typing instead.');
    }
  };

  const downloadOfflineModel = async () => {
    if (Platform.OS !== 'android') return;
    try {
      const result = await ExpoSpeechRecognitionModule.androidTriggerOfflineModelDownload({ locale: 'en-US' });
      setSpeechMessage(result.status === 'opened_dialog'
        ? 'Android opened its system dialog for the offline English speech model. Return here after installation.'
        : 'Android scheduled or completed the offline speech model download. Check availability again after it finishes.');
    } catch {
      setSpeechMessage('The Android offline speech model could not be downloaded. Typing remains available.');
    }
  };

  const stopDictation = () => {
    ExpoSpeechRecognitionModule.stop();
    setListening(false);
  };

  return <View style={[styles.card, highContrast && styles.highContrastCard]}>
    <Text style={styles.title}>Partner reply</Text>
    <Text style={styles.body}>The other person can type a reply or choose optional on-device dictation, then show it in large text.</Text>
    <TextInput accessibilityLabel="Type or dictate a partner reply" multiline value={draft} onChangeText={setDraft} placeholder="Type a reply to display…" placeholderTextColor={theme.colors.muted} style={styles.input} returnKeyType="done" />
    <View style={styles.actions}>
      <Pressable accessibilityRole="button" disabled={!draft.trim()} onPress={submit} style={[styles.button, !draft.trim() && styles.disabled]}><Text style={styles.buttonText}>Display reply</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={() => void (listening ? stopDictation() : startDictation())} style={[styles.dictationButton, listening && styles.listeningButton]}><Text style={styles.dictationText}>{listening ? 'Stop dictation' : 'Dictate (optional)'}</Text></Pressable>
    </View>
    {Platform.OS === 'android' && speechAvailable && !offlineEnglishInstalled ? <Pressable accessibilityRole="button" onPress={() => void downloadOfflineModel()} style={styles.downloadButton}><Text style={styles.downloadText}>Get offline English model</Text></Pressable> : null}
    <Text accessibilityLiveRegion="polite" style={styles.privacy}>{speechMessage}</Text>
    <Text style={styles.privacy}>Privacy: dictation requires the device's on-device recognizer. ClearSign does not fall back to cloud recognition and does not save audio recordings. If offline speech is unavailable, use typing.</Text>
    {recent.length ? <View style={styles.recent}><Text style={styles.label}>RECENT REPLIES</Text>{recent.slice().reverse().map((text, index) => <Pressable key={`${text}-${index}`} onPress={() => onDisplay(text)}><Text style={styles.recentText} numberOfLines={1}>{text}</Text></Pressable>)}</View> : null}
  </View>;
}

const styles=StyleSheet.create({
 highContrastCard:{backgroundColor:'#FFFFFF',borderColor:'#000000',borderWidth:2},
 card:{backgroundColor:theme.colors.surface,borderWidth:1,borderColor:theme.colors.border,borderRadius:18,padding:16,gap:10},
 title:{fontSize:17,fontWeight:'900',color:theme.colors.ink},
 body:{fontSize:12,lineHeight:18,color:theme.colors.muted},
 input:{minHeight:70,maxHeight:150,textAlignVertical:'top',backgroundColor:theme.colors.background,borderWidth:1,borderColor:theme.colors.border,borderRadius:12,padding:12,color:theme.colors.ink,fontSize:14},
 actions:{flexDirection:'row',flexWrap:'wrap',gap:8},
 button:{backgroundColor:theme.colors.ink,borderRadius:12,paddingHorizontal:14,paddingVertical:13,alignItems:'center',justifyContent:'center'},
 buttonText:{color:'#FFFFFF',fontWeight:'900',fontSize:11},
 dictationButton:{backgroundColor:'#E5F0EC',borderRadius:12,paddingHorizontal:13,paddingVertical:13,alignItems:'center',justifyContent:'center'},
 listeningButton:{backgroundColor:'#F7EBD5'},
 dictationText:{color:theme.colors.tealDark,fontWeight:'900',fontSize:11},
 disabled:{opacity:0.35},
 downloadButton:{alignSelf:'flex-start',padding:8,borderRadius:9,borderWidth:1,borderColor:theme.colors.border},
 downloadText:{fontSize:10,fontWeight:'900',color:theme.colors.teal},
 privacy:{fontSize:10,lineHeight:15,color:theme.colors.muted},
 recent:{gap:6,marginTop:4},
 label:{fontSize:9,letterSpacing:1.1,fontWeight:'900',color:theme.colors.muted},
 recentText:{color:theme.colors.teal,fontSize:12,fontWeight:'700',paddingVertical:5}
});
