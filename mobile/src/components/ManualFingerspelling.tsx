import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { FingerspellingBuffer } from '../../../frontend/src/recognition/fingerspellingEngine';
import { theme } from '../theme';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export function ManualFingerspelling({ onCommitWord }: { onCommitWord: (word: string) => void }) {
  const buffer = useRef(new FingerspellingBuffer(650, 1100));
  const [state, setState] = useState(() => buffer.current.getState());

  const addLetter = (letter: string) => setState(buffer.current.appendManualLetter(letter));
  const backspace = () => setState(buffer.current.backspace());
  const clear = () => setState(buffer.current.clearAll());
  const commit = () => {
    const word = buffer.current.commitWord();
    setState(buffer.current.getState());
    if (word) onCommitWord(word);
  };

  return <View style={styles.card}>
    <View style={styles.header}><Text style={styles.title}>Manual fingerspelling</Text><Text style={styles.tag}>A–Z INPUT</Text></View>
    <Text style={styles.body}>Tap letters to build a word. This is a manual letter pad, separate from the 20-sign isolated-word classifier. Live webcam alphabet recognition is not implemented.</Text>
    <View style={styles.wordBox}><Text style={[styles.word, !state.currentWord && styles.placeholder]}>{state.currentWord || 'Build a word…'}</Text></View>
    <View style={styles.actions}>
      <Pressable disabled={!state.currentWord} onPress={commit} accessibilityRole="button" style={[styles.commit, !state.currentWord && styles.disabled]}><Text style={styles.commitText}>Add word</Text></Pressable>
      <Pressable disabled={!state.currentWord} onPress={backspace} accessibilityRole="button" style={[styles.action, !state.currentWord && styles.disabled]}><Text style={styles.actionText}>Backspace</Text></Pressable>
      <Pressable disabled={!state.currentWord && state.committedWords.length===0} onPress={clear} accessibilityRole="button" style={[styles.action, !state.currentWord && state.committedWords.length===0 && styles.disabled]}><Text style={styles.actionText}>Clear</Text></Pressable>
    </View>
    <View style={styles.grid} accessibilityRole="group" accessibilityLabel="Manual fingerspelling A to Z">
      {LETTERS.map((letter) => <Pressable key={letter} accessibilityRole="button" accessibilityLabel={`Add letter ${letter}`} onPress={() => addLetter(letter)} style={styles.letter}><Text style={styles.letterText}>{letter}</Text></Pressable>)}
    </View>
  </View>;
}

const styles=StyleSheet.create({
 card:{backgroundColor:theme.colors.surface,borderWidth:1,borderColor:theme.colors.border,borderRadius:18,padding:16,gap:12},
 header:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8},
 title:{color:theme.colors.ink,fontSize:16,fontWeight:'900'},
 tag:{color:theme.colors.teal,fontWeight:'900',fontSize:9,letterSpacing:1.1},
 body:{color:theme.colors.muted,fontSize:12,lineHeight:18},
 wordBox:{backgroundColor:theme.colors.background,borderRadius:12,minHeight:58,justifyContent:'center',paddingHorizontal:14},
 word:{color:theme.colors.ink,fontSize:23,fontFamily:'monospace',fontWeight:'900',letterSpacing:2},
 placeholder:{color:'#9BA6A1',fontSize:16,fontFamily:undefined,fontWeight:'500',letterSpacing:0},
 actions:{flexDirection:'row',flexWrap:'wrap',gap:8},
 commit:{backgroundColor:theme.colors.teal,paddingHorizontal:14,paddingVertical:10,borderRadius:10},
 commitText:{color:'#FFF',fontSize:11,fontWeight:'900'},
 action:{backgroundColor:theme.colors.background,paddingHorizontal:12,paddingVertical:10,borderRadius:10,borderWidth:1,borderColor:theme.colors.border},
 actionText:{color:theme.colors.ink,fontSize:11,fontWeight:'800'},
 disabled:{opacity:0.35},
 grid:{flexDirection:'row',flexWrap:'wrap',gap:7},
 letter:{width:'12.5%',minWidth:42,flexGrow:1,aspectRatio:1,borderRadius:10,backgroundColor:theme.colors.background,borderWidth:1,borderColor:theme.colors.border,alignItems:'center',justifyContent:'center'},
 letterText:{color:theme.colors.ink,fontFamily:'monospace',fontSize:15,fontWeight:'900'}
});
