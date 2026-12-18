import type { Paper } from '../types';
import { log } from '../log';
import { parseInput, Parsed } from './resolve';

const S2 = 'https://api.semanticscholar.org';
const FIELDS =
  'paperId,title,abstract,authors,year,venue,externalIds,openAccessPdf,citationCount,tldr';
// The recommendations endpoint rejects `tldr`.
const REC_FIELDS = FIELDS.replace(',tldr', '');

let apiKey = '';
export const setApiKey = (k: string) => {
  apiKey = k.trim();
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function s2fetch(path: string, init?: RequestInit): Promise<any> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (apiKey) headers['x-api-key'] = apiKey;
  if (init?.body) headers['Content-Type'] = 'application/json';
  let lastStatus = 0;
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(S2 + path, { ...init, headers });
    if (res.ok) return res.json();
    lastStatus = res.status;
    log('s2', `HTTP ${res.status} ${path.split('?')[0].slice(0, 70)}`);
    if (res.status === 429 || res.status >= 500) {
      await sleep(700);
      continue;
    }
    break;
  }
  throw new Error(`Semantic Scholar ${lastStatus}`);
}

function fromS2(p: any): Paper | null {
  if (!p || !p.title) return null;
  const ext = p.externalIds ?? {};
  return {
    id: p.paperId ?? (ext.ArXiv ? `ARXIV:${ext.ArXiv}` : `DOI:${ext.DOI}`),
    arxivId: ext.ArXiv,
    doi: ext.DOI,
    title: String(p.title).replace(/\s+/g, ' ').trim(),
    abstract: p.abstract ?? undefined,
    tldr: p.tldr?.text ?? undefined,
    authors: (p.authors ?? []).map((a: any) => a.name).filter(Boolean),
    year: p.year ?? undefined,
    venue: p.venue || undefined,
    pdfUrl: p.openAccessPdf?.url || (ext.ArXiv ? `https://arxiv.org/pdf/${ext.ArXiv}` : undefined),
    citationCount: p.citationCount ?? undefined,
  };
}

/* ---------------- OpenAlex (fallback for global search) ---------------- */

function oaAbstract(inv?: Record<string, number[]>): string | undefined {
  if (!inv) return undefined;
  const words: string[] = [];
  for (const [w, pos] of Object.entries(inv)) pos.forEach((i) => (words[i] = w));
  return words.join(' ');
}

function fromOpenAlex(w: any): Paper | null {
  if (!w?.title) return null;
  const doi: string | undefined = w.doi?.replace('https://doi.org/', '');
  const loc = [w.primary_location, ...(w.locations ?? [])].find((l: any) =>
    /arxiv\.org/.test(l?.landing_page_url ?? ''),
  );
  const arxivId = loc?.landing_page_url?.match(/(\d{4}\.\d{4,5})/)?.[1];
  const id = arxivId ? `ARXIV:${arxivId}` : doi ? `DOI:${doi}` : null;
  if (!id) return null;
  return {
    id,
    arxivId,
    doi,
    title: w.title,
    abstract: oaAbstract(w.abstract_inverted_index),
    authors: (w.authorships ?? []).map((a: any) => a.author?.display_name).filter(Boolean),
    year: w.publication_year ?? undefined,
    venue: w.primary_location?.source?.display_name ?? undefined,
    pdfUrl: w.open_access?.oa_url ?? (arxivId ? `https://arxiv.org/pdf/${arxivId}` : undefined),
    citationCount: w.cited_by_count ?? undefined,
  };
}

async function openAlexSearch(query: string, limit: number): Promise<Paper[]> {
  const res = await fetch(
    `https://api.openalex.org/works?search=${encodeURIComponent(query)}&filter=open_access.is_oa:true&per-page=${limit}`,
  );
  if (!res.ok) throw new Error(`OpenAlex ${res.status}`);
  const j = await res.json();
  return (j.results ?? []).map(fromOpenAlex).filter(Boolean) as Paper[];
}

/* ---------------- arXiv API (fallback for brand-new papers) ---------------- */

async function arxivLookup(id: string): Promise<Paper | null> {
  const res = await fetch(`https://export.arxiv.org/api/query?id_list=${encodeURIComponent(id)}`);
  if (!res.ok) {
    log('arxiv', `API HTTP ${res.status} for ${id}`);
    return null;
  }
  const xml = await res.text();
  const entry = xml.match(/<entry>([\s\S]*?)<\/entry>/)?.[1];
  if (!entry) {
    log('arxiv', `API returned no entry for ${id}`);
    return null;
  }
  const tag = (t: string) =>
    entry.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`))?.[1]?.replace(/\s+/g, ' ').trim();
  const title = tag('title');
  if (!title) return null;
  const authors = [...entry.matchAll(/<author>\s*<name>([^<]+)<\/name>/g)].map((m) => m[1].trim());
  return {
    id: `ARXIV:${id}`,
    arxivId: id,
    title,
    abstract: tag('summary'),
    authors,
    year: Number(tag('published')?.slice(0, 4)) || undefined,
    pdfUrl: `https://arxiv.org/pdf/${id}`,
  };
}

/* ---------------- public API ---------------- */

/** Global search across all fields/venues, restricted to papers with a free PDF so they can be read. */
export async function searchPapers(query: string, limit = 25): Promise<Paper[]> {
  try {
    const j = await s2fetch(
      `/graph/v1/paper/search?query=${encodeURIComponent(query)}&limit=${limit}&fields=${FIELDS}&openAccessPdf`,
    );
    const out = (j.data ?? []).map(fromS2).filter(Boolean) as Paper[];
    if (out.length) return out;
  } catch {
    /* fall through to OpenAlex */
  }
  return openAlexSearch(query, limit);
}

export async function getPaper(key: string): Promise<Paper | null> {
  try {
    return fromS2(await s2fetch(`/graph/v1/paper/${encodeURIComponent(key)}?fields=${FIELDS}`));
  } catch (e) {
    log('lookup', `Semantic Scholar failed for ${key}`, e);
    if (key.startsWith('ARXIV:')) {
      const id = key.slice(6);
      try {
        const p = await arxivLookup(id);
        if (p) return p;
      } catch (e2) {
        log('lookup', `arXiv API failed for ${id}`, e2);
      }
      // Last resort: the paper exists (the user pasted its id) even if no index knows it yet — still readable.
      log('lookup', `using bare arXiv entry for ${id}`);
      return { id: key, arxivId: id, title: `arXiv:${id}`, authors: [], pdfUrl: `https://arxiv.org/pdf/${id}` };
    }
    return null;
  }
}

/** Resolve pasted link/ID. Returns a Paper, or null when it should be searched as text. */
export async function resolveInput(raw: string): Promise<{ paper: Paper | null; parsed: Parsed }> {
  const parsed = parseInput(raw);
  switch (parsed.kind) {
    case 'arxiv':
      return { parsed, paper: await getPaper(`ARXIV:${parsed.id}`) };
    case 'doi':
      return { parsed, paper: await getPaper(`DOI:${parsed.id}`) };
    case 's2':
      return { parsed, paper: await getPaper(parsed.id) };
    case 'url':
      return { parsed, paper: await getPaper(`URL:${parsed.url}`) };
    default:
      return { parsed, paper: null };
  }
}

/**
 * Papers similar to one paper (used right after finishing it). Uses the POST endpoint because
 * /forpaper only searches a "recent" pool and returns nothing for older papers.
 */
export async function similarTo(key: string, limit = 15, paper?: Seed): Promise<Paper[]> {
  return recommendFrom([key], [], limit, paper ? [paper] : []);
}

export interface Seed { id: string; arxivId?: string; doi?: string }

/** OpenAlex "related works" — used when Semantic Scholar is throttled or doesn't know the paper. */
async function openAlexRelated(seeds: Seed[], limit: number): Promise<Paper[]> {
  const ids = new Set<string>();
  for (const sd of seeds.slice(0, 4)) {
    const key = sd.doi ? `doi:${sd.doi}` : sd.arxivId ? `doi:10.48550/arXiv.${sd.arxivId}` : null;
    if (!key) continue;
    try {
      const r = await fetch(`https://api.openalex.org/works/${encodeURIComponent(key)}?select=related_works`);
      if (!r.ok) continue;
      ((await r.json()).related_works ?? []).slice(0, 12).forEach((u: string) => ids.add(u.split('/').pop()!));
    } catch {
      /* skip */
    }
  }
  if (!ids.size) return [];
  const r = await fetch(
    `https://api.openalex.org/works?filter=openalex:${[...ids].slice(0, 40).join('|')},open_access.is_oa:true&per-page=${limit}`,
  );
  if (!r.ok) return [];
  return ((await r.json()).results ?? []).map(fromOpenAlex).filter(Boolean) as Paper[];
}

const s2IdCache = new Map<string, string | null>();

/** The recommendations endpoint only accepts raw S2 paperIds, not ARXIV:/DOI: keys. */
async function toS2Id(key: string): Promise<string | null> {
  if (/^[0-9a-f]{40}$/i.test(key)) return key;
  if (s2IdCache.has(key)) return s2IdCache.get(key)!;
  let id: string | null = null;
  try {
    const j = await s2fetch(`/graph/v1/paper/${encodeURIComponent(key)}?fields=paperId`);
    id = j?.paperId ?? null;
  } catch {
    /* not indexed by S2 */
  }
  s2IdCache.set(key, id);
  return id;
}

export async function recommendFrom(
  posKeys: string[],
  negKeys: string[],
  limit = 25,
  seeds: Seed[] = [],
): Promise<Paper[]> {
  try {
    const out = await recommendFromS2(posKeys, negKeys, limit);
    if (out.length) return out;
  } catch {
    /* fall back below */
  }
  return openAlexRelated(seeds, limit);
}

async function recommendFromS2(posKeys: string[], negKeys: string[], limit: number): Promise<Paper[]> {
  const resolve = async (keys: string[]) =>
    (await Promise.all(keys.slice(-20).map(toS2Id))).filter(Boolean) as string[];
  const [positive, negative] = await Promise.all([resolve(posKeys), resolve(negKeys)]);
  if (!positive.length) return [];
  const j = await s2fetch(`/recommendations/v1/papers?limit=${limit}&fields=${REC_FIELDS}`, {
    method: 'POST',
    body: JSON.stringify({
      positivePaperIds: positive,
      negativePaperIds: negative,
    }),
  });
  return (j.recommendedPapers ?? []).map(fromS2).filter(Boolean) as Paper[];
}

/* ---------------- full text ---------------- */

export interface FullText {
  html: string;
  baseUrl: string;
}

/** Reflowable HTML: arxiv.org/html (recent papers) then ar5iv. Null → use PDF. */
export async function fetchFullText(arxivId: string): Promise<FullText | null> {
  const candidates = [
    `https://arxiv.org/html/${arxivId}`,
    `https://ar5iv.labs.arxiv.org/html/${arxivId}`,
  ];
  for (const url of candidates) {
    try {
      const r = await fetch(url);
      if (!r.ok) {
        log('fulltext', `HTTP ${r.status} ${url}`);
        continue;
      }
      const html = await r.text();
      if (html.length < 2000) {
        log('fulltext', `too short (${html.length}) ${url}`);
        continue;
      }
      log('fulltext', `ok ${html.length}B ${url}`);
      // arxiv.org/html writes images as "<id>v2/x.png" (relative to /html/), so the base must stay as-is;
      // honour an explicit <base href> if the page declares one.
      const declared = html.match(/<base[^>]+href=["']([^"']+)["']/i)?.[1];
      const baseUrl = declared ? new URL(declared, url).toString() : url.includes('ar5iv') ? url + '/' : url;
      return { html, baseUrl };
    } catch (e) {
      log('fulltext', `fetch failed ${url}`, e);
    }
  }
  return null;
}


/** Best-effort title → paper (used to attach metadata/recommendations to imported PDFs). */
export async function matchTitle(title: string): Promise<Paper | null> {
  try {
    const j = await s2fetch(
      `/graph/v1/paper/search/match?query=${encodeURIComponent(title.slice(0, 300))}&fields=${FIELDS}`,
    );
    return fromS2(j?.data?.[0]);
  } catch {
    return null;
  }
}

/** Every free-PDF URL we can find for a paper, best first. */
export async function pdfCandidates(p: Paper): Promise<string[]> {
  const urls: string[] = [];
  const add = (u?: string | null) => u && !urls.includes(u) && urls.push(u);
  if (p.arxivId) add(`https://arxiv.org/pdf/${p.arxivId}`);
  add(p.pdfUrl);
  try {
    const key = p.doi ? `doi:${p.doi}` : p.arxivId ? `doi:10.48550/arXiv.${p.arxivId}` : null;
    if (key) {
      const r = await fetch(`https://api.openalex.org/works/${encodeURIComponent(key)}`);
      if (r.ok) {
        const w = await r.json();
        add(w.best_oa_location?.pdf_url);
        (w.locations ?? []).forEach((l: any) => add(l.pdf_url));
        add(w.open_access?.oa_url);
      }
    }
  } catch {
    /* offline or not found */
  }
  return urls;
}

/** Keep only the paper body of an arxiv.org/html or ar5iv page (drops site header, dialogs, scripts). */
export function cleanPaperHtml(html: string): string {
  const a = html.indexOf('<article');
  const b = html.lastIndexOf('</article>');
  if (a === -1 || b === -1) return html;
  const body = html.slice(a, b + 10).replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<dialog[\s\S]*?<\/dialog>/gi, '');
  return `<!doctype html><html><head><meta charset="utf-8"></head><body>${body}</body></html>`;
}
