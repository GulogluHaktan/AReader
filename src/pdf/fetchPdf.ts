import { convertPdfBase64, Converted } from './PdfConverter';

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onerror = () => reject(new Error('Could not read file'));
    fr.onload = () => resolve(String(fr.result).split(',')[1] ?? '');
    fr.readAsDataURL(blob);
  });
}

/** Download (or read a local file://) and return base64, verifying it really is a PDF. */
export async function loadPdfBase64(url: string): Promise<string> {
  const res = await fetch(url, { headers: { Accept: 'application/pdf,*/*' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const b64 = await blobToBase64(await res.blob());
  if (!b64.startsWith('JVBER')) throw new Error('Not a PDF');
  return b64;
}

export async function convertFromUrl(
  url: string,
  onStatus?: (s: string) => void,
): Promise<Converted> {
  onStatus?.('Downloading PDF…');
  const b64 = await loadPdfBase64(url);
  onStatus?.('Converting…');
  const out = await convertPdfBase64(b64, (p, t) => onStatus?.(`Converting page ${p} of ${t}…`));
  if (out.html.replace(/<[^>]+>/g, '').length < 1500) {
    throw new Error('This PDF has no extractable text (scanned?)');
  }
  return out;
}

/** Wrap converted body in a minimal document so the reader styles apply. */
export const wrapHtml = (title: string, body: string) =>
  `<!doctype html><html><head><meta charset="utf-8"><title>${title.replace(/</g, '&lt;')}</title></head><body class="areader">${body}</body></html>`;
