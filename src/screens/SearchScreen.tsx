import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useRef, useState } from 'react';
import { FlatList, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { log } from '../log';
import { resolveInput, searchPapers } from '../api/papers';
import { parseInput } from '../api/resolve';
import { Empty, Header, Loading } from '../components/common';
import { PaperCard } from '../components/PaperCard';
import { importPdfUrl } from '../importPdf';
import { useSettings } from '../settings';
import type { Paper } from '../types';

export default function SearchScreen({ navigation }: any) {
  const { colors } = useSettings();
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Paper[] | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const prevLen = useRef(0);

  const run = useCallback(
    async (text: string) => {
      const input = text.trim();
      if (!input) return;
      Keyboard.dismiss();
      setBusy('Searching…');
      setError('');
      setResults(null);
      try {
        const parsed = parseInput(input);
        if (parsed.kind === 'text') {
          setResults(await searchPapers(parsed.query));
          return;
        }
        // A pasted link / DOI / arXiv id opens that paper directly.
        setBusy('Looking up paper…');
        const { paper } = await resolveInput(input);
        if (paper) {
          setQ('');
          navigation.navigate('Paper', { paper });
          return;
        }
        if (parsed.kind === 'url') {
          // Unknown site: maybe it is a PDF — convert it ourselves.
          const imported = await importPdfUrl(parsed.url, setBusy);
          setQ('');
          navigation.navigate('Reader', { paper: imported });
          return;
        }
        setError('No paper found for that link. Try searching by its title.');
      } catch (e: any) {
        log('search', `input failed: ${input.slice(0, 80)}`, e);
        setError(e?.message ?? 'Something went wrong. Check your connection.');
      } finally {
        setBusy('');
      }
    },
    [navigation],
  );

  const onChange = (t: string) => {
    // Pasting a link (big jump in length) opens it immediately — no separate paste button needed.
    const pasted = t.length - prevLen.current > 8 && parseInput(t).kind !== 'text';
    prevLen.current = t.length;
    setQ(t);
    if (pasted) run(t);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <Header title="Search" sub="All of science · or paste any paper link" />
      <View style={[s.box, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Ionicons name="search" size={20} color={colors.sub} />
        <TextInput
          value={q}
          onChangeText={onChange}
          onSubmitEditing={() => run(q)}
          placeholder="Topic, title, DOI, arXiv link…"
          placeholderTextColor={colors.sub}
          returnKeyType="search"
          autoCapitalize="none"
          autoCorrect={false}
          style={{ flex: 1, color: colors.text, fontSize: 16, paddingVertical: 13 }}
        />
        {!!q && (
          <Pressable onPress={() => { setQ(''); setResults(null); setError(''); prevLen.current = 0; }} hitSlop={10}>
            <Ionicons name="close-circle" size={20} color={colors.sub} />
          </Pressable>
        )}
      </View>

      {busy ? (
        <Loading text={busy} />
      ) : (
        <FlatList
          data={results ?? []}
          keyExtractor={(p) => p.id}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 30 }}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => <PaperCard paper={item} onPress={() => navigation.navigate('Paper', { paper: item })} />}
          ListEmptyComponent={
            error ? (
              <Empty title="Hmm" text={error} />
            ) : results ? (
              <Empty title="No readable papers found" text="Only papers with a free full text are shown. Try different keywords." />
            ) : (
              <Empty
                title="Find anything"
                text="Search by topic or title across every field. Paste an arXiv, DOI or PDF link and it opens right away."
              />
            )
          }
        />
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 20, marginBottom: 6, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1 },
});
