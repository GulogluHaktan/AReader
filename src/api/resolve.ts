/** Turns whatever the user pasted (link, DOI, arXiv id, title) into a lookup key. */

export type Parsed =
  | { kind: 'arxiv'; id: string }
  | { kind: 'doi'; id: string }
  | { kind: 's2'; id: string }
  | { kind: 'url'; url: string }
  | { kind: 'text'; query: string };

const NEW_ARXIV = /(\d{4}\.\d{4,5})(?:v\d+)?/;
const OLD_ARXIV = /([a-z-]+(?:\.[A-Z]{2})?\/\d{7})(?:v\d+)?/;
const DOI = /\b(10\.\d{4,9}\/[^\s"<>?#]+)/i;

export function parseInput(raw: string): Parsed {
  const s = raw.trim();
  if (!s) return { kind: 'text', query: '' };

  const isUrl = /^https?:\/\//i.test(s);
  const host = isUrl ? (s.match(/^https?:\/\/([^/]+)/i)?.[1] ?? '').toLowerCase() : '';

  if (/arxiv|ar5iv|alphaxiv|huggingface\.co\/papers|paperswithcode/.test(host)) {
    const m = s.match(NEW_ARXIV) ?? s.match(OLD_ARXIV);
    if (m) return { kind: 'arxiv', id: m[1] };
  }
  if (/^arxiv:\s*/i.test(s)) {
    const m = s.match(NEW_ARXIV) ?? s.match(OLD_ARXIV);
    if (m) return { kind: 'arxiv', id: m[1] };
  }
  if (new RegExp(`^${NEW_ARXIV.source}$`).test(s)) return { kind: 'arxiv', id: s.replace(/v\d+$/, '') };
  if (new RegExp(`^${OLD_ARXIV.source}$`).test(s)) return { kind: 'arxiv', id: s.replace(/v\d+$/, '') };

  if (host.includes('semanticscholar.org')) {
    const m = s.match(/([0-9a-f]{40})/i);
    if (m) return { kind: 's2', id: m[1] };
  }
  const doi = s.match(DOI);
  if (doi && (isUrl || s.startsWith('10.') || /^doi:/i.test(s))) {
    return { kind: 'doi', id: doi[1].replace(/[.,;)]+$/, '') };
  }
  if (/^[0-9a-f]{40}$/i.test(s)) return { kind: 's2', id: s };
  if (isUrl) return { kind: 'url', url: s };
  return { kind: 'text', query: s };
}

/** True when the input should be opened directly instead of searched. */
export const isDirectLookup = (p: Parsed) => p.kind !== 'text';
