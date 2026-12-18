import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Header } from '../components/common';
import { getStats, Stats } from '../db';
import { serif, useSettings } from '../settings';

function fmt(sec: number) {
  if (sec < 60) return sec <= 0 ? '0 min' : '<1 min';
  const m = Math.round(sec / 60);
  const h = Math.floor(m / 60);
  return h ? `${h} h ${m % 60} min` : `${m} min`;
}

export default function StatsScreen({ navigation }: any) {
  const { colors } = useSettings();
  const [st, setSt] = useState<Stats | null>(null);
  useFocusEffect(
    useCallback(() => {
      getStats().then(setSt);
    }, []),
  );
  if (!st) return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} />;

  const max = Math.max(60, ...st.days.map((d) => d.seconds));
  const card = { backgroundColor: colors.card, borderColor: colors.border };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <Header title="Stats" sub="Your reading so far" />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 6, paddingBottom: 40, gap: 14 }}>
        {/* hero */}
        <View style={[s.hero, { backgroundColor: colors.accent }]}>
          <Text style={{ color: colors.onAccent, opacity: 0.8, fontWeight: '700', letterSpacing: 1 }}>TIME READING</Text>
          <Text style={{ color: colors.onAccent, fontFamily: serif, fontSize: 44, fontWeight: '800', marginTop: 6 }}>
            {st.totalSeconds < 60 ? '0 min' : fmt(st.totalSeconds)}
          </Text>
          <Text style={{ color: colors.onAccent, opacity: 0.85, marginTop: 4 }}>
            across {st.finished + st.reading} article{st.finished + st.reading === 1 ? '' : 's'} · {fmt(st.todaySeconds)} today
          </Text>
        </View>

        {/* counts */}
        <View style={s.row}>
          <Tile label="Finished" value={String(st.finished)} sub={`${st.finishedThisWeek} this week`} card={card} />
          <Tile label="In progress" value={String(st.reading)} sub={`${st.saved} saved`} card={card} />
          <Tile label="Day streak" value={String(st.streak)} sub={st.streak === 1 ? 'day' : 'days'} card={card} />
        </View>

        {/* week chart */}
        <View style={[s.panel, card]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Text style={[s.h, { color: colors.text }]}>Last 7 days</Text>
            <Text style={{ color: colors.sub }}>{fmt(st.weekSeconds)}</Text>
          </View>
          <View style={s.chart}>
            {st.days.map((d, i) => {
              const today = i === st.days.length - 1;
              return (
                <View key={d.day} style={{ flex: 1, alignItems: 'center' }}>
                  <Text style={{ color: colors.sub, fontSize: 10, marginBottom: 4, opacity: d.seconds ? 1 : 0 }}>
                    {d.seconds >= 3600 ? `${(d.seconds / 3600).toFixed(1)}h` : `${Math.round(d.seconds / 60)}m`}
                  </Text>
                  <View style={{ height: 110, justifyContent: 'flex-end' }}>
                    <View
                      style={{
                        width: 22,
                        height: Math.max(4, (d.seconds / max) * 110),
                        borderRadius: 6,
                        backgroundColor: d.seconds ? (today ? colors.accent : colors.accent + '88') : colors.border,
                      }}
                    />
                  </View>
                  <Text style={{ color: today ? colors.text : colors.sub, fontWeight: today ? '800' : '500', marginTop: 6 }}>{d.label}</Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* averages */}
        <View style={s.row}>
          <Tile label="Per article" value={st.avgPerFinished ? fmt(st.avgPerFinished) : '—'} sub="avg to finish" card={card} wide />
          <Tile label="Best day" value={st.bestDaySeconds ? fmt(st.bestDaySeconds) : '—'} sub="longest session day" card={card} wide />
        </View>

        {/* most read */}
        <View style={[s.panel, card]}>
          <Text style={[s.h, { color: colors.text }]}>Most read</Text>
          {st.top.length === 0 ? (
            <Text style={{ color: colors.sub, marginTop: 10, lineHeight: 20 }}>
              Open a paper and read for a bit — the time you spend shows up here. Time is only counted while you're actively scrolling.
            </Text>
          ) : (
            st.top.map((t, i) => (
              <View key={t.id} style={[s.top, i > 0 && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
                <Text style={{ color: colors.sub, width: 22, fontWeight: '800' }}>{i + 1}</Text>
                <Text style={{ color: colors.text, flex: 1, fontFamily: serif, fontWeight: '700', lineHeight: 20 }} numberOfLines={2}>
                  {t.title}
                </Text>
                <Text style={{ color: colors.accent, fontWeight: '700', marginLeft: 10 }}>{fmt(t.seconds)}</Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Tile({ label, value, sub, card, wide }: { label: string; value: string; sub: string; card: any; wide?: boolean }) {
  const { colors } = useSettings();
  return (
    <View style={[s.tile, card]}>
      <Text style={{ color: colors.sub, fontSize: 12, fontWeight: '700', letterSpacing: 0.5 }}>{label.toUpperCase()}</Text>
      <Text style={{ color: colors.text, fontFamily: serif, fontSize: wide ? 24 : 30, fontWeight: '800', marginTop: 6 }} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={{ color: colors.sub, fontSize: 12, marginTop: 2 }}>{sub}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  hero: { borderRadius: 22, padding: 22 },
  row: { flexDirection: 'row', gap: 12 },
  tile: { flex: 1, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 14 },
  panel: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 18 },
  h: { fontFamily: serif, fontSize: 19, fontWeight: '800' },
  chart: { flexDirection: 'row', marginTop: 16 },
  top: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
});
