import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { theme } from '../theme';

export function PartnerReplyPanel({ onDisplay }: { onDisplay: (text: string) => void }) {
  const [draft, setDraft] = useState('');
  const [recent, setRecent] = useState<string[]>([]);
  const submit = () => {
    const clean = draft.trim();
    if (!clean) return;
    setRecent((items) => [...items, clean].slice(-3));
    setDraft('');
    onDisplay(clean);
  };
  return <View style={styles.card}>
    <Text style={styles.title}>Partner reply</Text>
    <Text style={styles.body}>The other person can type a reply and show it in large text. Dictation is not enabled in this build, so ClearSign does not request microphone access.</Text>
    <TextInput
      accessibilityLabel="Type a partner reply"
      multiline
      value={draft}
      onChangeText={setDraft}
      placeholder="Type a reply to display…"
      placeholderTextColor={theme.colors.muted}
      style={styles.input}
      returnKeyType="done"
    />
    <Pressable accessibilityRole="button" disabled={!draft.trim()} onPress={submit} style={[styles.button, !draft.trim() && styles.disabled]}><Text style={styles.buttonText}>Display reply</Text></Pressable>
    {recent.length ? <View style={styles.recent}><Text style={styles.label}>RECENT REPLIES</Text>{recent.slice().reverse().map((text, index) => <Pressable key={`${text}-${index}`} onPress={() => onDisplay(text)}><Text style={styles.recentText} numberOfLines={1}>{text}</Text></Pressable>)}</View> : null}
  </View>;
}

const styles=StyleSheet.create({
 card:{backgroundColor:theme.colors.surface,borderWidth:1,borderColor:theme.colors.border,borderRadius:18,padding:16,gap:10},
 title:{fontSize:17,fontWeight:'900',color:theme.colors.ink},
 body:{fontSize:12,lineHeight:18,color:theme.colors.muted},
 input:{minHeight:70,maxHeight:150,textAlignVertical:'top',backgroundColor:theme.colors.background,borderWidth:1,borderColor:theme.colors.border,borderRadius:12,padding:12,color:theme.colors.ink,fontSize:14},
 button:{backgroundColor:theme.colors.ink,borderRadius:12,padding:13,alignItems:'center'},
 buttonText:{color:'#FFFFFF',fontWeight:'900',fontSize:12},
 disabled:{opacity:0.35},
 recent:{gap:6,marginTop:4},
 label:{fontSize:9,letterSpacing:1.1,fontWeight:'900',color:theme.colors.muted},
 recentText:{color:theme.colors.teal,fontSize:12,fontWeight:'700',paddingVertical:5}
});
