import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator, Alert, FlatList, Modal, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Cover } from '../components/Cover';
import { Btn, Empty, Header } from '../components/common';
import { getLibrary, removeFromLibrary, resetProgress } from '../db';
import { importPdfFile, importPdfUrl } from '../importPdf';
import { serif, useSettings } from '../settings';
import type { LibraryPaper, Status } from '../types';

const TABS: { key: Status | 'all'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'reading', label: 'Reading' },
  { key: 'saved', label: 'Saved' },
  { key: 'finished', label: 'Finished' },
];
const COLS = 3;

export default function LibraryScreen({ navigation }: any) {
  const { colors } = useSettings();
  const { width } = useWindowDimensions();
  const [items, setItems] = useState<LibraryPaper[]>([]);
  const [tab, setTab] = useState<Status | 'all'>('all');
  const [menu, setMenu] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(() => {
    getLibrary().then(setItems);
  }, []);
  useFocusEffect(load);

  const cw = (width - 20 * 2 - 14 * (COLS - 1)) / COLS;
  const shown = tab === 'all' ? items : items.filter((p) => p.status === tab);

  const run = async (fn: () => Promise<any>) => {
    setMenu(false);
    setLinkOpen(false);
    try {
      setBusy('Working…');
      const paper = await fn();
      if (paper) navigation.navigate('Reader', { paper });
    } catch (e: any) {
      Alert.alert('Import failed', e?.message ?? String(e));
    } finally {
      setBusy('');
      load();
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <Header
        title="aReader"
        sub={items.length ? `${items.length} paper${items.length === 1 ? '' : 's'} in your library` : 'Your reading library'}
        right={
          <Pressable onPress={() => setMenu(true)} style={[s.plus, { backgroundColor: colors.accent }]} hitSlop={8}>
            <Ionicons name="add" size={26} color={colors.onAccent} />
          </Pressable>
        }
      />
      <View style={s.tabs}>
        {TABS.map((t) => (
          <Pressable key={t.key} onPress={() => setTab(t.key)} style={s.tab}>
            <Text style={{ color: tab === t.key ? colors.text : colors.sub, fontWeight: tab === t.key ? '800' : '500', fontSize: 15 }}>
              {t.label}
            </Text>
            <View style={{ height: 3, marginTop: 6, borderRadius: 2, backgroundColor: tab === t.key ? colors.accent : 'transparent' }} />
          </Pressable>
        ))}
      </View>

      <FlatList
        key={COLS}
        data={shown}
        numColumns={COLS}
        keyExtractor={(p) => p.id}
        columnWrapperStyle={{ gap: 14 }}
        contentContainerStyle={{ padding: 20, paddingBottom: 40, gap: 18 }}
        renderItem={({ item }) => (
          <Pressable
            style={{ width: cw }}
            onPress={() => navigation.navigate('Reader', { paper: item })}
            onLongPress={() =>
              Alert.alert(item.title, undefined, [
                { text: 'Details', onPress: () => navigation.navigate('Paper', { paper: item }) },
                { text: 'Reset progress', onPress: () => resetProgress(item.id).then(load) },
                { text: 'Remove from library', style: 'destructive', onPress: () => removeFromLibrary(item.id).then(load) },
                { text: 'Cancel', style: 'cancel' },
              ])
            }
          >
            <Cover paper={item} width={cw} progress={item.status === 'finished' ? 1 : item.progress} />
            <Text style={[s.cap, { color: colors.text }]} numberOfLines={2}>{item.title}</Text>
            <Text style={{ color: colors.sub, fontSize: 11, marginTop: 2 }}>
              {item.status === 'finished' ? 'Finished' : item.status === 'reading' ? `${Math.round(item.progress * 100)}%` : 'Saved'}
            </Text>
          </Pressable>
        )}
        ListEmptyComponent={
          <Empty
            title="Nothing here yet"
            text="Find a paper in Search, paste an arXiv / DOI link there, or tap + to import a PDF."
          />
        }
      />

      {!!busy && (
        <View style={s.busy}>
          <ActivityIndicator color={colors.accent} />
          <Text style={{ color: colors.text, marginTop: 10 }}>{busy}</Text>
        </View>
      )}

      <Modal visible={menu} transparent animationType="fade" onRequestClose={() => setMenu(false)}>
        <Pressable style={s.scrim} onPress={() => setMenu(false)}>
          <View style={[s.sheet, { backgroundColor: colors.card }]}>
            <Text style={{ color: colors.text, fontFamily: serif, fontSize: 20, fontWeight: '800', marginBottom: 14 }}>Add a paper</Text>
            <Btn label="Import a PDF file" onPress={() => run(() => importPdfFile(setBusy))} />
            <View style={{ height: 10 }} />
            <Btn label="Import from PDF link" kind="ghost" onPress={() => { setMenu(false); setLinkOpen(true); }} />
            <Text style={{ color: colors.sub, fontSize: 12, marginTop: 12, lineHeight: 17 }}>
              PDFs are converted on your phone into reflowable text you can resize and read offline.
            </Text>
          </View>
        </Pressable>
      </Modal>

      <Modal visible={linkOpen} transparent animationType="fade" onRequestClose={() => setLinkOpen(false)}>
        <Pressable style={s.scrim} onPress={() => setLinkOpen(false)}>
          <Pressable style={[s.sheet, { backgroundColor: colors.card }]}>
            <Text style={{ color: colors.text, fontFamily: serif, fontSize: 20, fontWeight: '800', marginBottom: 12 }}>PDF link</Text>
            <TextInput
              value={link}
              onChangeText={setLink}
              placeholder="https://…/paper.pdf"
              placeholderTextColor={colors.sub}
              autoCapitalize="none"
              autoCorrect={false}
              autoFocus
              style={[s.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.bg }]}
            />
            <View style={{ height: 12 }} />
            <Btn label="Convert & open" disabled={!/^https?:\/\//i.test(link.trim())} onPress={() => run(() => importPdfUrl(link.trim(), setBusy))} />
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  plus: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', gap: 22, paddingHorizontal: 20, marginTop: 4 },
  tab: { paddingTop: 6 },
  cap: { fontFamily: serif, fontSize: 13, fontWeight: '700', lineHeight: 17, marginTop: 8 },
  busy: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.55)' },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { padding: 22, paddingBottom: 34, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  input: { borderWidth: 1, borderRadius: 12, padding: 13, fontSize: 15 },
});
