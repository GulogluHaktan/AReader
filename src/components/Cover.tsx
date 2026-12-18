import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { serif } from '../settings';
import type { Paper } from '../types';

const PAIRS: [string, string][] = [
  ['#1E3A8A', '#6D28D9'], ['#0F766E', '#0EA5E9'], ['#9A3412', '#F59E0B'], ['#831843', '#F43F5E'],
  ['#14532D', '#65A30D'], ['#312E81', '#0EA5E9'], ['#7C2D12', '#DB2777'], ['#1F2937', '#475569'],
];
const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

/** Generated "book cover" for a paper — colour is stable per paper. */
export function Cover({ paper, width, progress }: { paper: Paper; width: number; progress?: number }) {
  const [a, b] = PAIRS[hash(paper.id + paper.title) % PAIRS.length];
  const tag = paper.arxivId ? 'arXiv' : paper.venue?.slice(0, 18) || 'Paper';
  return (
    <View style={{ width, height: width * 1.38, borderRadius: 10, overflow: 'hidden' }}>
      <LinearGradient colors={[a, b]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={{ padding: width * 0.09, flex: 1, justifyContent: 'space-between' }}>
        <Text style={[s.tag, { fontSize: Math.max(9, width * 0.07) }]} numberOfLines={1}>{tag.toUpperCase()}</Text>
        <Text style={[s.title, { fontSize: Math.max(11, width * 0.095) }]} numberOfLines={5}>{paper.title}</Text>
        <Text style={[s.tag, { fontSize: Math.max(9, width * 0.07) }]}>{paper.year ?? ''}</Text>
      </View>
      {progress != null && progress > 0 && (
        <View style={s.track}>
          <View style={{ height: 4, width: `${Math.round(progress * 100)}%`, backgroundColor: '#fff' }} />
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  tag: { color: 'rgba(255,255,255,0.8)', fontWeight: '700', letterSpacing: 0.8 },
  title: { color: '#fff', fontFamily: serif, fontWeight: '700', lineHeight: 17 },
  track: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, backgroundColor: 'rgba(0,0,0,0.3)' },
});
