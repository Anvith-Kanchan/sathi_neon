import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import manifest from '../../../models/model_manifest.json';
import { useRouter } from 'expo-router';
import { theme } from '../../src/theme';

const rows = [
  ['Camera', 'Requested only after you press Start. Raw frames are processed locally and camera capture stops when the translator loses focus or the app backgrounds.'],
  ['Vision and inference', 'The native MediaPipe Tasks frame processor extracts two hands and upper-body pose anchors on-device. The shared 174-D feature extractor, 48-frame sequence builder, ClearSignTCN and uncertainty gate run locally.'],
  ['Model integrity', 'The app checks the manifest dimensions, class order, feature schema and training provenance before enabling inference. Native hand/pose model assets are packaged locally for the native build.'],
  ['Microphone and speech input', 'This build does not offer programmatic partner dictation and does not request microphone access. Typing is available. Native text-to-speech speaks only the confirmed transcript after the user taps Speak.'],
  ['Transcript data', 'Transcript text is held in memory for the current session and is not automatically persisted or uploaded. Preferences are stored locally and can be cleared.'],
  ['Network', 'Live frame processing and inference do not call a server. First-time developer setup downloads MediaPipe task model assets; the installed app bundles them locally.'],
];

export default function PrivacyScreen() {
  const router = useRouter();
  return <ScrollView style={styles.page} contentContainerStyle={styles.content}>
    <Text style={styles.eyebrow}>PRIVATE BY DESIGN</Text>
    <Text style={styles.title}>Privacy & model</Text>
    <View style={styles.warning}><Text style={styles.warningTitle}>Model status: verification only</Text><Text style={styles.warningBody}>The checked-in weights are labelled `{manifest.training_provenance}` and `is_real_world_asl_trained={String(manifest.is_real_world_asl_trained)}`. They are not trained or validated for real-world ASL recognition. Do not rely on this app for emergency, medical or high-stakes communication.</Text></View>
    <View style={styles.card}>
      <Text style={styles.section}>MODEL CONTRACT</Text>
      <Info label="Model" value={manifest.model_name + ' ' + manifest.model_version}/>
      <Info label="Input" value={manifest.input_shape.join(' × ')}/>
      <Info label="Output classes" value={String(manifest.num_classes)}/>
      <Info label="Feature schema" value={manifest.feature_schema_version}/>
      <Info label="Runtime" value="Local Float32 TypeScript TCN"/>
      <Info label="Thresholds" value={`Confidence ≥ ${manifest.calibration.min_confidence}; entropy ≤ ${manifest.calibration.max_normalized_entropy}; margin ≥ ${manifest.calibration.min_margin}; tracking ≥ ${manifest.calibration.min_tracking_quality}`}/>
    </View>
    {rows.map(([heading, body])=><View key={heading} style={styles.card}><Text style={styles.heading}>{heading}</Text><Text style={styles.body}>{body}</Text></View>)}
    <Pressable onPress={()=>router.push('/settings')} accessibilityRole="button" style={styles.button}><Text style={styles.buttonText}>Open privacy and accessibility settings</Text></Pressable>
  </ScrollView>;
}

function Info({label,value}:{label:string;value:string}) {
  return <View style={styles.infoRow}><Text style={styles.infoLabel}>{label}</Text><Text style={styles.infoValue}>{value}</Text></View>;
}

const styles=StyleSheet.create({
 page:{flex:1,backgroundColor:theme.colors.background},
 content:{padding:20,paddingBottom:36,gap:12},
 eyebrow:{fontSize:9,letterSpacing:1.5,fontWeight:'900',color:theme.colors.teal},
 title:{fontSize:29,fontWeight:'900',color:theme.colors.ink},
 warning:{backgroundColor:'#F7EBD5',borderLeftWidth:4,borderLeftColor:theme.colors.amber,padding:15,borderRadius:12,gap:6},
 warningTitle:{fontSize:13,fontWeight:'900',color:'#714D13'},
 warningBody:{fontSize:11,lineHeight:18,color:'#604C2E'},
 card:{backgroundColor:theme.colors.surface,borderWidth:1,borderColor:theme.colors.border,borderRadius:16,padding:15,gap:7},
 section:{fontSize:9,letterSpacing:1.2,fontWeight:'900',color:theme.colors.teal,marginBottom:3},
 heading:{fontSize:14,fontWeight:'900',color:theme.colors.ink},
 body:{fontSize:11,lineHeight:18,color:theme.colors.muted},
 infoRow:{flexDirection:'row',justifyContent:'space-between',gap:14,paddingVertical:5,borderBottomWidth:1,borderBottomColor:theme.colors.border},
 infoLabel:{fontSize:10,fontWeight:'800',color:theme.colors.muted,flex:0.8},
 infoValue:{fontSize:10,fontWeight:'800',color:theme.colors.ink,flex:1.2,textAlign:'right'},
 button:{backgroundColor:theme.colors.ink,padding:14,borderRadius:12,alignItems:'center'},
 buttonText:{fontSize:11,color:'#FFF',fontWeight:'900'}
});
