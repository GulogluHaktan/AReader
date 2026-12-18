import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { serif, useSettings } from '../settings';
import type { LibraryPaper, Paper } from '../types';
import { Cover } from './Cover';

/** Search / recommendation row: small cover + serif title + meta. */
export function PaperCard({
  paper, onPress, onLongPress, right,
}: {
  paper: Paper | LibraryPaper; onPress: () => void; onLongPress?: () => void; right?: React.ReactNode;
}) {
  const { colors } = useSettings();
  const authors = paper.authors.slice(0, 3).join(', ') + (paper.authors.length > 3 ? ' et al.' : '');
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} style={[s.row, { borderBottomColor: colors.border }]}>
      <Cover paper={paper} width={56} />
      <View style={{ flex: 1 }}>
        <Text style={[s.title, { color: colors.text }]} numberOfLines={3}>{paper.title}</Text>
        {!!authors && <Text style={[s.sub, { color: colors.sub }]} numberOfLines={1}>{authors}</Text>}
        <View style={s.chips}>
          {paper.year ? <Chip text={String(paper.year)} /> : null}
          {paper.arxivId ? <Chip text="arXiv" accent /> : null}
          {paper.citationCount != null ? <Chip text={`${paper.citationCount} cites`} /> : null}
        </View>
      </View>
      {right}
    </Pressable>
  );
}

export function Chip({ text, accent }: { text: string; accent?: boolean }) {
  const { colors } = useSettings();
  return (
    <View style={[s.chip, { backgroundColor: accent ? colors.accent : colors.card, borderColor: accent ? colors.accent : colors.border }]}>
      <Text style={{ color: accent ? colors.onAccent : colors.sub, fontSize: 11, fontWeight: '600' }}>{text}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 14, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  title: { fontFamily: serif, fontSize: 17, fontWeight: '700', lineHeight: 22 },
  sub: { fontSize: 13, marginTop: 4 },
  chips: { flexDirection: 'row', gap: 6, marginTop: 8, flexWrap: 'wrap' },
  chip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth },
});
