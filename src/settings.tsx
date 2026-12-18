import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { setApiKey } from './api/papers';

export type ThemeName = 'light' | 'dark' | 'sepia';

export interface Palette {
  bg: string; card: string; text: string; sub: string; accent: string; border: string; onAccent: string;
}

export const palettes: Record<ThemeName, Palette> = {
  light: { bg: '#F6F4EF', card: '#FFFFFF', text: '#1A1915', sub: '#76716A', accent: '#C2410C', border: '#E7E3DA', onAccent: '#FFFFFF' },
  dark: { bg: '#0D0E11', card: '#16181D', text: '#ECE9E2', sub: '#8E9099', accent: '#F59E5B', border: '#24272E', onAccent: '#1A0F05' },
  sepia: { bg: '#F1E8D3', card: '#F9F2E1', text: '#3A2E1F', sub: '#7E6D55', accent: '#9A3412', border: '#E0D3B3', onAccent: '#FFFFFF' },
};
export const serif = 'serif';

interface Settings {
  theme: ThemeName;
  fontSize: number; // px, reader body text
  apiKey: string;
  proxyImages: boolean; // load figures through the app instead of the WebView
  webview?: string; // last seen WebView (Chrome) version, for diagnostics
}
const DEFAULTS: Settings = { theme: 'dark', fontSize: 18, apiKey: '', proxyImages: false };
const KEY = 'settings.v1';

interface Ctx extends Settings {
  colors: Palette;
  update: (patch: Partial<Settings>) => void;
}
const SettingsCtx = createContext<Ctx>(null as unknown as Ctx);
export const useSettings = () => useContext(SettingsCtx);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [s, setS] = useState<Settings>(DEFAULTS);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((v) => {
        if (v) {
          const parsed = { ...DEFAULTS, ...JSON.parse(v) };
          setS(parsed);
          setApiKey(parsed.apiKey);
        }
      })
      .finally(() => setReady(true));
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      ...s,
      colors: palettes[s.theme],
      update: (patch) =>
        setS((prev) => {
          const next = { ...prev, ...patch };
          AsyncStorage.setItem(KEY, JSON.stringify(next));
          if (patch.apiKey !== undefined) setApiKey(next.apiKey);
          return next;
        }),
    }),
    [s],
  );

  if (!ready) return null;
  return <SettingsCtx.Provider value={value}>{children}</SettingsCtx.Provider>;
}
