import React, { useState } from 'react';
import { Alert, ScrollView, Share, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Btn, Header } from '../components/common';
import { clearLog, getLog } from '../log';
import { ThemeName, useSettings } from '../settings';

export default function SettingsScreen() {
  const { colors, theme, fontSize, apiKey, proxyImages, webview, update } = useSettings();
  const [logText, setLogText] = useState('');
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

        <Text style={label}>Figures & tables</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text style={{ color: colors.text, flex: 1, lineHeight: 20 }}>
            Load figures through the app. Turn this on if figures are missing or blank on your phone.
          </Text>
          <Switch value={proxyImages} onValueChange={(v) => update({ proxyImages: v })} trackColor={{ true: colors.accent }} />
        </View>
        <Text style={{ color: colors.sub, marginTop: 8, fontSize: 12 }}>
          Reader engine: {webview ? `Android WebView ${webview}` : 'open a paper to detect'}
          {webview && parseInt(webview, 10) < 109 ? ' — too old for equations, update "Android System WebView" in the Play Store.' : ''}
        </Text>

        <Text style={label}>Diagnostics</Text>
        <Text style={{ color: colors.sub, lineHeight: 20, marginBottom: 10 }}>
          If something fails to load, open the log and send it to the developer.
        </Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Btn label="View log" kind="ghost" onPress={async () => setLogText(await getLog())} />
          <Btn
            label="Share log"
            kind="solid"
            onPress={async () => {
              try {
                await Share.share({ message: await getLog() });
              } catch {}
            }}
          />
          <Btn
            label="Clear"
            kind="ghost"
            onPress={async () => {
              await clearLog();
              setLogText('');
              Alert.alert('Log cleared');
            }}
          />
        </View>
        {logText ? (
          <Text selectable style={{ color: colors.sub, fontSize: 10, marginTop: 10, fontFamily: 'monospace' }}>
            {logText.split('\n').slice(-60).join('\n')}
          </Text>
        ) : null}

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
