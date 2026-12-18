import React from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Btn, Header } from '../components/common';
import { ThemeName, useSettings } from '../settings';

export default function SettingsScreen() {
  const { colors, theme, fontSize, apiKey, update } = useSettings();
  const label = { color: colors.text, fontWeight: '700' as const, marginTop: 22, marginBottom: 8 };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <Header title="Settings" />
      <ScrollView contentContainerStyle={{ padding: 20 }}>
        <Text style={label}>Theme</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['light', 'sepia', 'dark'] as ThemeName[]).map((t) => (
            <Btn key={t} label={t} kind={theme === t ? 'solid' : 'ghost'} onPress={() => update({ theme: t })} />
          ))}
        </View>

        <Text style={label}>Reader font size: {fontSize}px</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn label="A−" kind="ghost" onPress={() => update({ fontSize: Math.max(12, fontSize - 1) })} />
          <Btn label="A+" kind="ghost" onPress={() => update({ fontSize: Math.min(32, fontSize + 1) })} />
        </View>

        <Text style={label}>Semantic Scholar API key (optional)</Text>
        <TextInput
          value={apiKey}
          onChangeText={(v) => update({ apiKey: v })}
          placeholder="Speeds up search / avoids rate limits"
          placeholderTextColor={colors.sub}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry
          style={{ backgroundColor: colors.card, color: colors.text, borderColor: colors.border, borderWidth: 1, borderRadius: 10, padding: 12 }}
        />
        <Text style={{ color: colors.sub, marginTop: 18, lineHeight: 20, fontSize: 13 }}>
          Search and recommendations use Semantic Scholar (with OpenAlex and arXiv as fallbacks). Full text comes from
          arxiv.org/html and ar5iv; papers without HTML open as PDF.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
