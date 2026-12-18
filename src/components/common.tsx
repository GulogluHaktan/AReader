import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { serif, useSettings } from '../settings';

export function Btn({ label, onPress, kind = 'solid', disabled, flex }: {
  label: string; onPress: () => void; kind?: 'solid' | 'ghost'; disabled?: boolean; flex?: boolean;
}) {
  const { colors } = useSettings();
  const solid = kind === 'solid';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[
        s.btn,
        flex && { flex: 1 },
        solid ? { backgroundColor: colors.accent } : { borderColor: colors.border, borderWidth: 1.5 },
        disabled && { opacity: 0.5 },
      ]}
    >
      <Text style={{ color: solid ? colors.onAccent : colors.text, fontWeight: '700', fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}

export function Loading({ text }: { text?: string }) {
  const { colors } = useSettings();
  return (
    <View style={{ alignItems: 'center', marginTop: 60, paddingHorizontal: 32 }}>
      <ActivityIndicator color={colors.accent} size="large" />
      {!!text && <Text style={{ color: colors.sub, marginTop: 14, textAlign: 'center' }}>{text}</Text>}
    </View>
  );
}

export function Empty({ title, text }: { title?: string; text: string }) {
  const { colors } = useSettings();
  return (
    <View style={{ padding: 36, alignItems: 'center' }}>
      {!!title && <Text style={{ color: colors.text, fontFamily: serif, fontSize: 20, fontWeight: '700', marginBottom: 8 }}>{title}</Text>}
      <Text style={{ color: colors.sub, textAlign: 'center', lineHeight: 22 }}>{text}</Text>
    </View>
  );
}

export function Header({ title, sub, right }: { title: string; sub?: string; right?: React.ReactNode }) {
  const { colors } = useSettings();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 20, paddingTop: 14, paddingBottom: 10 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontFamily: serif, fontSize: 32, fontWeight: '800', letterSpacing: -0.5 }}>{title}</Text>
        {!!sub && <Text style={{ color: colors.sub, marginTop: 2 }}>{sub}</Text>}
      </View>
      {right}
    </View>
  );
}

const s = StyleSheet.create({
  btn: { paddingHorizontal: 18, paddingVertical: 12, borderRadius: 12, alignItems: 'center' },
});
