import React, { useEffect, useState } from 'react';
import { Linking, ScrollView, Text, View } from 'react-native';
import { getPaper } from '../api/papers';
import { Btn } from '../components/common';
import { Chip } from '../components/PaperCard';
import { Cover } from '../components/Cover';
import { addToLibrary, getLibraryEntry, removeFromLibrary } from '../db';
import { serif, useSettings } from '../settings';
import type { Paper } from '../types';

export default function PaperScreen({ route, navigation }: any) {
  const { colors } = useSettings();
  const [paper, setPaper] = useState<Paper>(route.params.paper);
  const [inLib, setInLib] = useState(false);

  useEffect(() => {
    getLibraryEntry(paper.id).then((e) => setInLib(!!e));
    if (!paper.abstract) getPaper(paper.id).then((p) => p && setPaper(p));
  }, [paper.id, paper.abstract]);

  const toggle = async () => {
    if (inLib) await removeFromLibrary(paper.id);
    else await addToLibrary(paper);
    setInLib(!inLib);
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 20, paddingBottom: 50 }}>
      <View style={{ flexDirection: 'row', gap: 16 }}>
        <Cover paper={paper} width={96} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontFamily: serif, fontSize: 22, fontWeight: '800', lineHeight: 28 }}>{paper.title}</Text>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
            {paper.year ? <Chip text={String(paper.year)} /> : null}
            {paper.arxivId ? <Chip text="arXiv" accent /> : null}
            {paper.citationCount != null ? <Chip text={`${paper.citationCount} cites`} /> : null}
          </View>
        </View>
      </View>

      <Text style={{ color: colors.sub, marginTop: 14, lineHeight: 20 }}>
        {paper.authors.join(', ')}
        {paper.venue ? `\n${paper.venue}` : ''}
      </Text>

      <View style={{ flexDirection: 'row', gap: 10, marginVertical: 20 }}>
        <Btn flex label="Read" onPress={() => navigation.navigate('Reader', { paper })} />
        <Btn flex label={inLib ? 'In library ✓' : 'Save'} kind="ghost" onPress={toggle} />
        <Btn flex label="Similar" kind="ghost" onPress={() => navigation.navigate('Similar', { paper })} />
      </View>

      {!!paper.tldr && (
        <View style={{ backgroundColor: colors.card, padding: 14, borderRadius: 14, marginBottom: 16, borderLeftWidth: 4, borderLeftColor: colors.accent }}>
          <Text style={{ color: colors.accent, fontWeight: '800', marginBottom: 4, letterSpacing: 0.6 }}>TL;DR</Text>
          <Text style={{ color: colors.text, lineHeight: 22 }}>{paper.tldr}</Text>
        </View>
      )}
      <Text style={{ color: colors.text, fontFamily: serif, fontSize: 17, lineHeight: 27 }}>
        {paper.abstract ?? 'No abstract available.'}
      </Text>

      <View style={{ marginTop: 22, gap: 8 }}>
        {paper.arxivId && (
          <Text style={{ color: colors.accent }} onPress={() => Linking.openURL(`https://arxiv.org/abs/${paper.arxivId}`)}>
            arxiv.org/abs/{paper.arxivId}
          </Text>
        )}
        {paper.doi && (
          <Text style={{ color: colors.accent }} onPress={() => Linking.openURL(`https://doi.org/${paper.doi}`)}>
            doi.org/{paper.doi}
          </Text>
        )}
      </View>
    </ScrollView>
  );
}
