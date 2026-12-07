import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CORE_VOCABULARY } from '../../../frontend/src/data/vocabulary';
import { useClearSignSession } from '../../src/session/SessionContext';
import { createMobileRecognitionEngine } from '../../src/recognition/mobileModel';
import { runSampleFixture, SAMPLE_FIXTURE_LABELS, type SampleFixtureId } from '../../src/recognition/sampleFixtures';
import type { MobileRecognitionEngine } from '../../src/recognition/mobileModel';
import { theme } from '../../src/theme';

let practiceEngine: MobileRecognitionEngine | null = null;

export default function PracticeScreen() {
  const { lastDecision, setLastDecision } = useClearSignSession();
  const [target, setTarget] = useState('HELP');
  const [running, setRunning] = useState<SampleFixtureId | null>(null);
  const [error, setError] = useState('');
  const [fixtureResult, setFixtureResult] = useState<string>('');

  const run = async (id: SampleFixtureId) => {
    setRunning(id); setError(''); setFixtureResult('');
    try {
      practiceEngine ??= createMobileRecognitionEngine();
      const result = await runSampleFixture(id, practiceEngine);
      setLastDecision(result.decision);
      setFixtureResult(SAMPLE_FIXTURE_LABELS[id]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sample replay failed.');
    } finally {
      setRunning(null);
    }
  };

  const top = lastDecision?.candidates[0];
  const matched = Boolean(lastDecision && lastDecision.status==='CONFIDENT' && top?.gloss===target);

  return <ScrollView style={styles.page} contentContainerStyle={styles.content}>
    <Text style={styles.eyebrow}>PIPELINE PRACTICE</Text>
    <Text style={styles.title}>Guided practice</Text>
    <View style={styles.warning}><Text style={styles.warningTitle}>Verification fixtures only</Text><Text style={styles.warningText}>These deterministic fixtures exercise the real feature extractor, TCN and uncertainty gate. They are not recorded signers and do not measure real-world ASL accuracy.</Text></View>
    <View style={styles.card}>
      <Text style={styles.section}>CHOOSE A TARGET CLASS</Text>
      <View style={styles.targetGrid}>{CORE_VOCABULARY.map((item)=><Pressable key={item.gloss} onPress={()=>setTarget(item.gloss)} style={[styles.target, target===item.gloss && styles.targetSelected]}><Text style={[styles.targetText,target===item.gloss&&styles.targetTextSelected]}>{item.englishLabel}</Text></Pressable>)}</View>
      <Text style={styles.targetHint}>Target: <Text style={styles.targetStrong}>{target}</Text></Text>
    </View>
    <View style={styles.card}>
      <Text style={styles.section}>RUN AN ORIGINAL FIXTURE</Text>
      <View style={styles.samples}>
        {(['help','water','thankyou','oov'] as SampleFixtureId[]).map((id)=><Pressable key={id} disabled={Boolean(running)} onPress={()=>void run(id)} style={[styles.sampleButton,running===id&&styles.runningButton]}><Text style={styles.sampleText}>{running===id?'Running…':SAMPLE_FIXTURE_LABELS[id]}</Text></Pressable>)}
      </View>
      {running ? <View style={styles.loading}><ActivityIndicator color={theme.colors.teal}/><Text style={styles.body}>Running local ClearSignTCN inference…</Text></View> : null}
      {fixtureResult ? <Text style={styles.feedback}>Completed {fixtureResult} sample replay.</Text> : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>
    <View style={styles.card}>
      <Text style={styles.section}>LATEST PIPELINE RESULT</Text>
      {!lastDecision ? <Text style={styles.body}>Run a fixture to inspect candidate scores and the same uncertainty gate used by the live translator.</Text> : <>
        <Text style={styles.resultTitle}>{lastDecision.status==='CONFIDENT'?'Candidate passed gate':'System abstained'}</Text>
        <Text style={styles.body}>Top class: {top?.englishLabel ?? 'None'} ({top?.gloss ?? '—'}) · {((top?.probability ?? 0)*100).toFixed(1)}%</Text>
        <Text style={styles.body}>Tracking quality: {(lastDecision.trackingQuality*100).toFixed(0)}% · Normalized entropy: {lastDecision.normEntropy.toFixed(2)}</Text>
        <Text style={[styles.feedback,matched?styles.matched:styles.feedback]}>Target comparison: {matched?'Top-1 matches selected target':top?.gloss===target?'Candidate matches target but did not pass the gate':'No confirmed target match'}</Text>
      </>}
    </View>
  </ScrollView>;
}

const styles=StyleSheet.create({
 page:{flex:1,backgroundColor:theme.colors.background},
 content:{padding:20,paddingBottom:36,gap:13},
 eyebrow:{fontSize:9,letterSpacing:1.5,fontWeight:'900',color:theme.colors.teal},
 title:{fontSize:29,fontWeight:'900',color:theme.colors.ink},
 warning:{backgroundColor:'#F7EBD5',borderLeftWidth:4,borderLeftColor:theme.colors.amber,padding:14,borderRadius:12,gap:5},
 warningTitle:{fontSize:13,fontWeight:'900',color:'#714D13'},
 warningText:{fontSize:11,lineHeight:17,color:'#604C2E'},
 card:{backgroundColor:theme.colors.surface,borderWidth:1,borderColor:theme.colors.border,borderRadius:17,padding:15,gap:11},
 section:{fontSize:9,letterSpacing:1.2,fontWeight:'900',color:theme.colors.muted},
 targetGrid:{flexDirection:'row',flexWrap:'wrap',gap:7},
 target:{borderRadius:10,borderWidth:1,borderColor:theme.colors.border,paddingHorizontal:10,paddingVertical:9,backgroundColor:theme.colors.background},
 targetSelected:{backgroundColor:'#DBEEE8',borderColor:theme.colors.teal},
 targetText:{fontSize:10,fontWeight:'800',color:theme.colors.ink},
 targetTextSelected:{color:'#14594D'},
 targetHint:{fontSize:12,color:theme.colors.muted},
 targetStrong:{fontWeight:'900',color:theme.colors.teal},
 samples:{flexDirection:'row',flexWrap:'wrap',gap:8},
 sampleButton:{backgroundColor:theme.colors.ink,paddingHorizontal:12,paddingVertical:12,borderRadius:11},
 runningButton:{opacity:0.45},
 sampleText:{fontSize:11,color:'#FFF',fontWeight:'800'},
 loading:{flexDirection:'row',alignItems:'center',gap:9},
 body:{fontSize:12,color:theme.colors.muted,lineHeight:18},
 feedback:{fontSize:11,fontWeight:'800',color:theme.colors.tealDark},
 error:{fontSize:12,color:theme.colors.danger},
 resultTitle:{fontSize:18,fontWeight:'900',color:theme.colors.ink},
 matched:{color:'#2E765D'}
});
