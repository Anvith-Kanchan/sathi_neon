import React from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme } from '../src/theme';

export default function PartnerDisplayScreen() {
  const { text } = useLocalSearchParams<{ text?: string }>();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const message = typeof text === 'string' ? text : '';
  const fontSize = Math.max(30, Math.min(64, width / Math.max(7, message.length * 0.48)));
  return <SafeAreaView style={styles.page}>
    <View style={styles.header}><Text style={styles.eyebrow}>CLEARSIGN · PARTNER MESSAGE</Text><Pressable accessibilityRole="button" accessibilityLabel="Close partner display" onPress={() => router.back()} style={styles.close}><Text style={styles.closeText}>Close</Text></Pressable></View>
    <View style={styles.messageContainer}><Text accessibilityRole="text" style={[styles.message,{fontSize}]}>{message || 'No message to display'}</Text></View>
    <Text style={styles.hint}>Show this screen to the signer. The message stays on this device.</Text>
  </SafeAreaView>;
}

const styles=StyleSheet.create({
 page:{flex:1,backgroundColor:'#102B28',padding:22},
 header:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
 eyebrow:{fontSize:10,fontWeight:'900',letterSpacing:1.5,color:'#B4D9D2'},
 close:{paddingHorizontal:15,paddingVertical:10,borderWidth:1,borderColor:'#5D847B',borderRadius:12},
 closeText:{color:'#F6FFFB',fontWeight:'800',fontSize:12},
 messageContainer:{flex:1,justifyContent:'center',alignItems:'center',padding:20},
 message:{color:'#FFFFFF',fontWeight:'900',textAlign:'center',lineHeight:1.2},
 hint:{color:'#AFC9C2',fontSize:12,lineHeight:18,textAlign:'center',paddingBottom:12}
});
