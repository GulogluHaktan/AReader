import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, Text } from 'react-native';
import { Empty, Loading } from './common';
import { PaperCard } from './PaperCard';
import { dismiss, getSeenIds } from '../db';
import { useSettings } from '../settings';
import type { Paper } from '../types';

/** Loads recommendations via `fetcher`, hides papers already in library/dismissed. */
export function RecList({
  fetcher,
  navigation,
  emptyText,
  deps,
}: {
  fetcher: () => Promise<Paper[]>;
  navigation: any;
  emptyText: string;
  deps: unknown[];
}) {
  const { colors } = useSettings();
  const [items, setItems] = useState<Paper[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setItems(null);
    setError('');
    try {
      const [recs, seen] = await Promise.all([fetcher(), getSeenIds()]);
      setItems(recs.filter((p) => !seen.has(p.id) && !(p.arxivId && seen.has(`ARXIV:${p.arxivId}`))));
    } catch (e: any) {
      setError(e?.message ?? 'Could not load recommendations.');
      setItems([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    load();
  }, [load]);

  if (items === null) return <Loading />;
  return (
    <FlatList
      data={items}
      keyExtractor={(p) => p.id}
      contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 30 }}
      refreshing={false}
      onRefresh={load}
      renderItem={({ item }) => (
        <PaperCard
          paper={item}
          onPress={() => navigation.navigate('Paper', { paper: item })}
          right={
            <Pressable
              hitSlop={10}
              onPress={() => {
                dismiss(item);
                setItems((cur) => cur?.filter((p) => p.id !== item.id) ?? null);
              }}
            >
              <Text style={{ color: colors.sub, fontSize: 18, paddingLeft: 10 }}>✕</Text>
            </Pressable>
          }
        />
      )}
      ListEmptyComponent={<Empty text={error || emptyText} />}
    />
  );
}
