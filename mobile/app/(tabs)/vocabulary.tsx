import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { CORE_VOCABULARY } from '../../../frontend/src/data/vocabulary';
import { theme } from '../../src/theme';

export default function VocabularyScreen() {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const filtered = useMemo(() => CORE_VOCABULARY.filter((item) => {
    const q = query.trim().toLowerCase();
    return !q || item.gloss.toLowerCase().includes(q) || item.englishLabel.toLowerCase().includes(q);
  }), [query]);

  return <ScrollView style={styles.page} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <Text style={styles.eyebrow}>CLEAR SIGN · 20 SUPPORTED CLASSES</Text>
    <Text style={styles.title}>Vocabulary</Text>
    <Text style={styles.intro}>These are the exact class names and order used by ClearSignTCN. The checked-in source does not include verified hand-shape descriptions or anatomical locations, so those details are not guessed here.</Text>
    <TextInput accessibilityLabel="Search supported vocabulary" value={query} onChangeText={setQuery} placeholder="Search by word or gloss…" placeholderTextColor={theme.colors.muted} style={styles.search} />
    <View style={styles.grid}>
      {filtered.map((item) => <Pressable key={item.gloss} onPress={() => setSelected(selected === item.gloss ? null : item.gloss)} style={[styles.signCard, selected===item.gloss && styles.selected]}>
        <View style={styles.cardHeader}><Text style={styles.index}>{String(item.index+1).padStart(2,'0')}</Text><Text style={styles.code}>{item.gloss}</Text></View>
        <Text style={styles.word}>{item.englishLabel}</Text>
        <Text style={styles.category}>CORE ASL VOCABULARY</Text>
        {selected===item.gloss ? <View style={styles.expanded}><Text style={styles.metaLabel}>SIGN DETAILS</Text><Text style={styles.metaText}>Not documented in the current repository source. No hand configuration is inferred or invented.</Text></View> : null}
      </Pressable>)}
    </View>
    {!filtered.length ? <Text style={styles.noResults}>No supported class matches that search.</Text> : null}
    <View style={styles.note}><Text style={styles.noteTitle}>Scope matters</Text><Text style={styles.noteText}>ClearSign v1.0 is an isolated-sign communication assistant. It does not translate continuous ASL grammar, facial grammar or every sign. Unsupported movements should be rejected by the uncertainty gate.</Text></View>
  </ScrollView>;
}

const styles=StyleSheet.create({
 page:{flex:1,backgroundColor:theme.colors.background},
 content:{padding:20,paddingBottom:36,gap:13},
 eyebrow:{fontSize:9,letterSpacing:1.4,fontWeight:'900',color:theme.colors.teal},
 title:{fontSize:29,fontWeight:'900',color:theme.colors.ink},
 intro:{fontSize:12,lineHeight:19,color:theme.colors.muted},
 search:{backgroundColor:theme.colors.surface,borderWidth:1,borderColor:theme.colors.border,borderRadius:12,padding:13,color:theme.colors.ink,fontSize:13},
 grid:{flexDirection:'row',flexWrap:'wrap',gap:9},
 signCard:{width:'48%',flexGrow:1,minHeight:112,padding:13,borderRadius:14,backgroundColor:theme.colors.surface,borderWidth:1,borderColor:theme.colors.border,gap:6},
 selected:{borderColor:theme.colors.teal,backgroundColor:'#EEF7F3'},
 cardHeader:{flexDirection:'row',justifyContent:'space-between'},
 index:{fontSize:10,color:theme.colors.muted,fontWeight:'900'},
 code:{fontFamily:'monospace',fontSize:10,color:theme.colors.teal,fontWeight:'900'},
 word:{fontSize:17,fontWeight:'900',color:theme.colors.ink},
 category:{fontSize:8,letterSpacing:1,fontWeight:'900',color:theme.colors.muted},
 expanded:{borderTopWidth:1,borderTopColor:theme.colors.border,paddingTop:8,gap:4},
 metaLabel:{fontSize:8,letterSpacing:1,fontWeight:'900',color:theme.colors.teal},
 metaText:{fontSize:10,lineHeight:15,color:theme.colors.muted},
 noResults:{fontSize:13,color:theme.colors.muted,padding:20,textAlign:'center'},
 note:{backgroundColor:'#F7EBD5',padding:15,borderRadius:13,gap:5},
 noteTitle:{fontSize:13,fontWeight:'900',color:'#714D13'},
 noteText:{fontSize:11,lineHeight:17,color:'#604C2E'}
});
