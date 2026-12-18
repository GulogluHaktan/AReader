import * as SQLite from 'expo-sqlite';
import type { LibraryPaper, Paper, Status } from './types';

let dbp: Promise<SQLite.SQLiteDatabase> | null = null;

function db() {
  if (!dbp) {
    dbp = (async () => {
      const d = await SQLite.openDatabaseAsync('articles.db');
      await d.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS papers (
          id TEXT PRIMARY KEY NOT NULL,
          arxiv_id TEXT, doi TEXT, title TEXT NOT NULL, abstract TEXT, tldr TEXT,
          authors TEXT NOT NULL DEFAULT '[]', year INTEGER, venue TEXT, pdf_url TEXT,
          citation_count INTEGER,
          in_library INTEGER NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'saved',
          progress REAL NOT NULL DEFAULT 0,
          added_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, finished_at INTEGER,
          dismissed INTEGER NOT NULL DEFAULT 0,
          html TEXT, base_url TEXT
        );
        CREATE TABLE IF NOT EXISTS reading_log (
          day TEXT NOT NULL, paper_id TEXT NOT NULL, seconds INTEGER NOT NULL DEFAULT 0,
          PRIMARY KEY (day, paper_id)
        );
      `);
      return d;
    })();
  }
  return dbp;
}

const toLib = (r: any): LibraryPaper => ({
  id: r.id,
  arxivId: r.arxiv_id ?? undefined,
  doi: r.doi ?? undefined,
  title: r.title,
  abstract: r.abstract ?? undefined,
  tldr: r.tldr ?? undefined,
  authors: JSON.parse(r.authors),
  year: r.year ?? undefined,
  venue: r.venue ?? undefined,
  pdfUrl: r.pdf_url ?? undefined,
  citationCount: r.citation_count ?? undefined,
  status: r.status,
  progress: r.progress,
  addedAt: r.added_at,
  updatedAt: r.updated_at,
  finishedAt: r.finished_at ?? undefined,
  hasOffline: !!r.has_offline,
});

const COLS = `id, arxiv_id, doi, title, abstract, tldr, authors, year, venue, pdf_url,
  citation_count, status, progress, added_at, updated_at, finished_at,
  (html IS NOT NULL) AS has_offline`;

/** Insert/refresh metadata without touching reading state. */
async function upsertMeta(p: Paper, inLibrary: boolean) {
  const d = await db();
  const now = Date.now();
  await d.runAsync(
    `INSERT INTO papers (id, arxiv_id, doi, title, abstract, tldr, authors, year, venue, pdf_url,
       citation_count, in_library, added_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT(id) DO UPDATE SET
       title=excluded.title, abstract=COALESCE(excluded.abstract, abstract),
       tldr=COALESCE(excluded.tldr, tldr), pdf_url=COALESCE(excluded.pdf_url, pdf_url),
       citation_count=COALESCE(excluded.citation_count, citation_count),
       in_library = MAX(in_library, excluded.in_library)`,
    [
      p.id, p.arxivId ?? null, p.doi ?? null, p.title, p.abstract ?? null, p.tldr ?? null,
      JSON.stringify(p.authors), p.year ?? null, p.venue ?? null, p.pdfUrl ?? null,
      p.citationCount ?? null, inLibrary ? 1 : 0, now, now,
    ],
  );
}

export async function addToLibrary(p: Paper) {
  await upsertMeta(p, true);
}

export async function removeFromLibrary(id: string) {
  const d = await db();
  // Keep the row (for recommendations history) but hide it and drop the cached text.
  await d.runAsync(
    `UPDATE papers SET in_library=0, html=NULL, base_url=NULL, status='saved', progress=0 WHERE id=?`,
    [id],
  );
}

export async function getLibrary(): Promise<LibraryPaper[]> {
  const d = await db();
  const rows = await d.getAllAsync(
    `SELECT ${COLS} FROM papers WHERE in_library=1 ORDER BY updated_at DESC`,
  );
  return rows.map(toLib);
}

export async function getLibraryEntry(id: string): Promise<LibraryPaper | null> {
  const d = await db();
  const r = await d.getFirstAsync(`SELECT ${COLS} FROM papers WHERE id=? AND in_library=1`, [id]);
  return r ? toLib(r) : null;
}

export async function setProgress(id: string, progress: number, status?: Status) {
  const d = await db();
  const now = Date.now();
  if (status === 'finished') {
    await d.runAsync(
      `UPDATE papers SET progress=?, status='finished', finished_at=COALESCE(finished_at, ?), updated_at=? WHERE id=?`,
      [progress, now, now, id],
    );
  } else {
    await d.runAsync(
      `UPDATE papers SET progress=?, status=CASE WHEN status='finished' THEN status ELSE 'reading' END, updated_at=? WHERE id=?`,
      [progress, now, id],
    );
  }
}

export async function resetProgress(id: string) {
  const d = await db();
  await d.runAsync(`UPDATE papers SET progress=0, status='saved', finished_at=NULL, updated_at=? WHERE id=?`, [Date.now(), id]);
}

export async function markFinished(id: string) {
  await setProgress(id, 1, 'finished');
}

export async function saveOffline(id: string, html: string, baseUrl: string) {
  const d = await db();
  await d.runAsync(`UPDATE papers SET html=?, base_url=? WHERE id=?`, [html, baseUrl, id]);
}

export async function getOffline(id: string): Promise<{ html: string; baseUrl: string } | null> {
  const d = await db();
  const r = await d.getFirstAsync<{ html: string | null; base_url: string | null }>(
    `SELECT html, base_url FROM papers WHERE id=?`,
    [id],
  );
  return r?.html ? { html: r.html, baseUrl: r.base_url ?? '' } : null;
}

export async function dismiss(p: Paper) {
  await upsertMeta(p, false);
  const d = await db();
  await d.runAsync(`UPDATE papers SET dismissed=1, updated_at=? WHERE id=?`, [Date.now(), p.id]);
}

/** All paper ids the feed should not show again. */
export async function getSeenIds(): Promise<Set<string>> {
  const d = await db();
  const rows = await d.getAllAsync<{ id: string; arxiv_id: string | null }>(
    `SELECT id, arxiv_id FROM papers WHERE in_library=1 OR dismissed=1`,
  );
  const s = new Set<string>();
  rows.forEach((r) => {
    s.add(r.id);
    if (r.arxiv_id) s.add(`ARXIV:${r.arxiv_id}`);
  });
  return s;
}

export interface SeedPaper { id: string; arxivId?: string; doi?: string }

/** Feed seeds: finished papers count most, then ones being read, then saved ones. */
export async function getFeedSeeds() {
  const d = await db();
  const rows = await d.getAllAsync<{ id: string; arxiv_id: string | null; doi: string | null }>(
    `SELECT id, arxiv_id, doi FROM papers WHERE in_library=1
     ORDER BY CASE status WHEN 'finished' THEN 0 WHEN 'reading' THEN 1 ELSE 2 END, updated_at DESC LIMIT 20`,
  );
  const neg = await d.getAllAsync<{ id: string }>(
    `SELECT id FROM papers WHERE dismissed=1 ORDER BY updated_at DESC LIMIT 20`,
  );
  const seeds: SeedPaper[] = rows.map((r) => ({ id: r.id, arxivId: r.arxiv_id ?? undefined, doi: r.doi ?? undefined }));
  return { positive: seeds.map((r) => r.id), negative: neg.map((r) => r.id), seeds };
}

/* ---------------- reading stats ---------------- */

export const dayKey = (t = Date.now()) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export async function addReadingSeconds(paperId: string, secs: number) {
  const d = await db();
  await d.runAsync(
    `INSERT INTO reading_log (day, paper_id, seconds) VALUES (?,?,?)
     ON CONFLICT(day, paper_id) DO UPDATE SET seconds = seconds + excluded.seconds`,
    [dayKey(), paperId, secs],
  );
}

export interface Stats {
  totalSeconds: number;
  todaySeconds: number;
  weekSeconds: number;
  days: { day: string; label: string; seconds: number }[]; // last 7 days, oldest first
  finished: number;
  finishedThisWeek: number;
  reading: number;
  saved: number;
  streak: number;
  bestDaySeconds: number;
  avgPerFinished: number;
  top: { id: string; title: string; seconds: number }[];
}

export async function getStats(): Promise<Stats> {
  const d = await db();
  const total = (await d.getFirstAsync<{ s: number | null }>(`SELECT SUM(seconds) AS s FROM reading_log`))?.s ?? 0;
  const perDay = await d.getAllAsync<{ day: string; s: number }>(
    `SELECT day, SUM(seconds) AS s FROM reading_log GROUP BY day ORDER BY day DESC`,
  );
  const map = new Map(perDay.map((r) => [r.day, r.s]));

  const days: Stats['days'] = [];
  for (let i = 6; i >= 0; i--) {
    const t = Date.now() - i * 86400000;
    days.push({ day: dayKey(t), label: ['S', 'M', 'T', 'W', 'T', 'F', 'S'][new Date(t).getDay()], seconds: map.get(dayKey(t)) ?? 0 });
  }

  let streak = 0;
  for (let i = map.has(dayKey()) ? 0 : 1; ; i++) {
    if ((map.get(dayKey(Date.now() - i * 86400000)) ?? 0) > 0) streak++;
    else break;
  }

  const counts = await d.getAllAsync<{ status: string; n: number }>(
    `SELECT status, COUNT(*) AS n FROM papers WHERE in_library=1 GROUP BY status`,
  );
  const c = (k: string) => counts.find((r) => r.status === k)?.n ?? 0;
  const weekAgo = Date.now() - 7 * 86400000;
  const finishedThisWeek =
    (await d.getFirstAsync<{ n: number }>(
      `SELECT COUNT(*) AS n FROM papers WHERE in_library=1 AND status='finished' AND finished_at >= ?`,
      [weekAgo],
    ))?.n ?? 0;
  const finishedSecs =
    (await d.getFirstAsync<{ s: number | null }>(
      `SELECT SUM(l.seconds) AS s FROM reading_log l JOIN papers p ON p.id=l.paper_id WHERE p.status='finished' AND p.in_library=1`,
    ))?.s ?? 0;
  const top = await d.getAllAsync<{ id: string; title: string; seconds: number }>(
    `SELECT p.id, p.title, SUM(l.seconds) AS seconds FROM reading_log l JOIN papers p ON p.id=l.paper_id
     GROUP BY p.id ORDER BY seconds DESC LIMIT 5`,
  );

  return {
    totalSeconds: total,
    todaySeconds: map.get(dayKey()) ?? 0,
    weekSeconds: days.reduce((a, x) => a + x.seconds, 0),
    days,
    finished: c('finished'),
    finishedThisWeek,
    reading: c('reading'),
    saved: c('saved'),
    streak,
    bestDaySeconds: Math.max(0, ...perDay.map((r) => r.s)),
    avgPerFinished: c('finished') ? Math.round(finishedSecs / c('finished')) : 0,
    top,
  };
}
