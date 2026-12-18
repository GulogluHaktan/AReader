import * as DocumentPicker from 'expo-document-picker';
import { matchTitle } from './api/papers';
import { addToLibrary, saveOffline } from './db';
import { convertPdfBase64 } from './pdf/PdfConverter';
import { convertFromUrl, loadPdfBase64, wrapHtml } from './pdf/fetchPdf';
import type { Paper } from './types';

async function finish(title: string, body: string, fallback: Partial<Paper>): Promise<Paper> {
  // Try to attach real metadata (authors, id → recommendations) by matching the title.
  const match = title.length > 8 ? await matchTitle(title) : null;
  const paper: Paper =
    match ?? {
      id: `local:${Date.now()}`,
      title: title || fallback.title || 'Untitled PDF',
      authors: [],
      ...fallback,
    };
  await addToLibrary(paper);
  await saveOffline(paper.id, wrapHtml(paper.title, body), '');
  return paper;
}

export async function importPdfFile(onStatus: (s: string) => void): Promise<Paper | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
  if (res.canceled || !res.assets?.[0]) return null;
  const a = res.assets[0];
  onStatus('Reading PDF…');
  const b64 = await loadPdfBase64(a.uri);
  const out = await convertPdfBase64(b64, (p, t) => onStatus(`Converting page ${p} of ${t}…`));
  if (out.html.replace(/<[^>]+>/g, '').length < 1500) throw new Error('This PDF has no extractable text (scanned?)');
  return finish(out.title, out.html, { title: a.name.replace(/\.pdf$/i, '') });
}

export async function importPdfUrl(url: string, onStatus: (s: string) => void): Promise<Paper> {
  const out = await convertFromUrl(url, onStatus);
  return finish(out.title, out.html, { pdfUrl: url, title: url.split('/').pop()?.replace(/\.pdf$/i, '') });
}
