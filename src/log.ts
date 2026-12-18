import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const KEY = 'areader.log';
const MAX = 250;
let lines: string[] = [];
let loaded: Promise<void> | null = null;
let timer: any = null;

const load = () =>
  (loaded ??= AsyncStorage.getItem(KEY)
    .then((s) => {
      if (s) lines = [...JSON.parse(s), ...lines].slice(-MAX);
    })
    .catch(() => {}));

const persist = () => {
  clearTimeout(timer);
  timer = setTimeout(() => AsyncStorage.setItem(KEY, JSON.stringify(lines)).catch(() => {}), 800);
};

const errText = (e: unknown) =>
  e instanceof Error ? `${e.name}: ${e.message}` : typeof e === 'string' ? e : JSON.stringify(e);

/** Append one diagnostic line. `err` may be an Error, a string or anything printable. */
export function log(tag: string, msg: string, err?: unknown) {
  const t = new Date().toISOString().slice(5, 19).replace('T', ' ');
  lines.push(`${t} [${tag}] ${msg}${err !== undefined ? ' | ' + errText(err) : ''}`.slice(0, 600));
  if (lines.length > MAX) lines = lines.slice(-MAX);
  persist();
}

export let webviewVersion = '';
export const setWebviewVersion = (v: string) => (webviewVersion = v);

export async function getLog(): Promise<string> {
  await load();
  const c: any = Platform.constants ?? {};
  const head = [
    'aReader log',
    `device: ${c.Manufacturer ?? ''} ${c.Model ?? ''} · Android ${Platform.Version}`,
    `reader WebView: ${webviewVersion || 'unknown (open a paper first)'}`,
    `now: ${new Date().toISOString()}`,
    '',
  ];
  return head.concat(lines).join('\n');
}

export async function clearLog() {
  lines = [];
  await AsyncStorage.removeItem(KEY).catch(() => {});
}

export const logCount = () => lines.length;

/** Capture otherwise-silent crashes and unhandled promise rejections. */
export function installGlobalLogging() {
  load();
  const EU = (globalThis as any).ErrorUtils;
  const prev = EU?.getGlobalHandler?.();
  EU?.setGlobalHandler?.((e: any, fatal?: boolean) => {
    log('crash', fatal ? 'fatal JS error' : 'JS error', e);
    prev?.(e, fatal);
  });
  const tracking = (globalThis as any).HermesInternal?.enablePromiseRejectionTracker;
  tracking?.({
    allRejections: true,
    onUnhandled: (_id: number, e: unknown) => log('promise', 'unhandled rejection', e),
  });
  log('app', 'started');
}
