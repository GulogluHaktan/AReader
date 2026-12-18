// PDF -> reflowable HTML. Pure JS: runs inside the hidden WebView (pdf.js) and in Node for tests.
// Exposes: convertPdf(pdfjsLib, data(Uint8Array), onProgress) -> { title, html, pages }
(function (root) {
  function esc(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function median(a) {
    if (!a.length) return 0;
    const b = a.slice().sort((x, y) => x - y);
    return b[Math.floor(b.length / 2)];
  }

  // One page -> ordered lines [{text, size, x, y, w, col}]
  function pageLines(items, W, H) {
    const its = items
      .filter((i) => i.str && i.str.trim() !== '' || i.str === ' ')
      .map((i) => ({
        s: i.str,
        x: i.transform[4],
        y: i.transform[5],
        h: Math.abs(i.transform[3]) || i.height || 0,
        w: i.width || 0,
      }))
      .filter((i) => i.h > 0);
    if (!its.length) return [];

    // group into visual lines by baseline y, split on big horizontal gaps (columns)
    its.sort((a, b) => b.y - a.y || a.x - b.x);
    const rows = [];
    for (const it of its) {
      const r = rows.find((r) => Math.abs(r.y - it.y) < Math.max(1.5, it.h * 0.35));
      if (r) r.items.push(it);
      else rows.push({ y: it.y, items: [it] });
    }
    const lines = [];
    for (const r of rows) {
      r.items.sort((a, b) => a.x - b.x);
      let cur = null;
      for (const it of r.items) {
        const gap = cur ? it.x - (cur.x + cur.w) : 0;
        const split = cur && gap > Math.max(it.h * 2.2, 14);
        if (!cur || split) {
          cur = { x: it.x, y: r.y, w: it.w, size: it.h, text: it.s, sizes: [[it.h, it.s.length]] };
          lines.push(cur);
        } else {
          const needSpace = gap > it.h * 0.15 && !/\s$/.test(cur.text) && !/^\s/.test(it.s);
          cur.text += (needSpace ? ' ' : '') + it.s;
          cur.w = it.x + it.w - cur.x;
          cur.sizes.push([it.h, it.s.length]);
        }
      }
    }
    for (const l of lines) {
      // dominant size = size covering most characters
      const m = {};
      l.sizes.forEach(([h, n]) => { const k = Math.round(h * 2) / 2; m[k] = (m[k] || 0) + n; });
      l.size = +Object.keys(m).sort((a, b) => m[b] - m[a])[0];
      l.text = l.text.replace(/\s+/g, ' ').trim();
    }
    const L = lines.filter((l) => l.text);

    // two-column detection
    const mid = W / 2;
    const narrow = L.filter((l) => l.w < W * 0.55 && l.text.length > 12);
    const left = narrow.filter((l) => l.x + l.w / 2 < mid);
    const right = narrow.filter((l) => l.x + l.w / 2 >= mid);
    const spanning = L.filter((l) => l.x < mid * 0.9 && l.x + l.w > mid * 1.1 && l.w > W * 0.55);
    const twoCol = left.length >= 8 && right.length >= 8 && spanning.length < L.length * 0.25;
    L.forEach((l) => {
      l.col = !twoCol ? 0 : l.w > W * 0.55 || (l.x < mid * 0.92 && l.x + l.w > mid * 1.08) ? 'full' : l.x + l.w / 2 < mid ? 0 : 1;
    });
    if (!twoCol) return L.sort((a, b) => b.y - a.y);

    L.sort((a, b) => b.y - a.y);
    const out = [];
    let c0 = [], c1 = [];
    const flush = () => {
      out.push(...c0.sort((a, b) => b.y - a.y), ...c1.sort((a, b) => b.y - a.y));
      c0 = []; c1 = [];
    };
    for (const l of L) {
      if (l.col === 'full') { flush(); out.push(l); }
      else if (l.col === 0) c0.push(l);
      else c1.push(l);
    }
    flush();
    return out;
  }

  // Figure regions: for each "Figure N:" caption, the area between the nearest body-text line above and the caption.
  const FIG_CAP = /^(figure|fig\.)\s*\d+[.:]/i;
  function findFigures(L, W, H) {
    const figs = [];
    if (!L.length) return figs;
    const minX = Math.min(...L.map((l) => l.x));
    const maxX = Math.max(...L.map((l) => l.x + l.w));
    const mid = W / 2;
    const twoCol = L.some((l) => l.col === 1);
    for (const c of L) {
      if (!FIG_CAP.test(c.text)) continue;
      let bx0 = minX, bx1 = maxX;
      if (twoCol && c.col === 0) bx1 = mid;
      else if (twoCol && c.col === 1) bx0 = mid;
      const inB = (l) => { const cx = l.x + l.w / 2; return cx >= bx0 - 2 && cx <= bx1 + 2; };
      const above = L.filter((l) => l !== c && l.y > c.y + c.size * 0.5 && inB(l));
      const body = above
        .filter((l) => l.text.length >= 45 && l.w >= (bx1 - bx0) * 0.7)
        .sort((a, b) => a.y - b.y)[0];
      const bottom = c.y + c.size * 0.95;
      const top = body ? body.y - 3 : above.length ? Math.min(H - 10, Math.max(...above.map((l) => l.y + l.size)) + 4) : H - 30;
      const h = top - bottom;
      if (h < 50 || h > H * 0.8) continue;
      const x0 = Math.max(0, bx0 - 4), x1 = Math.min(W, bx1 + 4);
      L.forEach((l) => { if (l !== c && l.y > bottom && l.y < top && inB(l)) l.drop = true; });
      figs.push({ cap: c, x0, x1, y0: bottom, y1: top });
    }
    return figs;
  }

  // Render the page once, crop each figure region to a JPEG data URL (needs a DOM canvas; skipped in Node).
  async function renderFigures(page, vp1, figs) {
    const s = Math.min(2.2, 1500 / vp1.width);
    const vp = page.getViewport({ scale: s });
    const cv = document.createElement('canvas');
    cv.width = Math.ceil(vp.width);
    cv.height = Math.ceil(vp.height);
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, cv.width, cv.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    for (const f of figs) {
      const sx = Math.floor(f.x0 * s), sy = Math.floor((vp1.height - f.y1) * s);
      const sw = Math.ceil((f.x1 - f.x0) * s), sh = Math.ceil((f.y1 - f.y0) * s);
      const out = document.createElement('canvas');
      out.width = sw;
      out.height = sh;
      out.getContext('2d').drawImage(cv, sx, sy, sw, sh, 0, 0, sw, sh);
      f.cap.figSrc = out.toDataURL('image/jpeg', 0.82);
    }
    cv.width = cv.height = 0;
  }

  const HEAD_WORDS = /^(abstract|references|bibliography|acknowledg(e)?ments?|appendix|introduction|conclusions?|related work|discussion|results|methods?|background)\b/i;
  const NUM_HEAD = /^(\d{1,2}(\.\d{1,2}){0,2}|[A-Z](\.\d{1,2})?|[IVX]{1,5})[.)]?\s+[A-Z][^.]{1,90}$/;

  async function convertPdf(pdfjsLib, data, onProgress) {
    const pdf = await pdfjsLib.getDocument({ data, useSystemFonts: true, disableFontFace: true }).promise;
    const n = pdf.numPages;
    const pages = [];
    for (let p = 1; p <= n; p++) {
      const page = await pdf.getPage(p);
      const vp = page.getViewport({ scale: 1 });
      const tc = await page.getTextContent();
      const lines = pageLines(tc.items, vp.width, vp.height);
      lines.forEach((l) => { l.rel = l.y / vp.height; l.page = p; });
      const figs = findFigures(lines, vp.width, vp.height);
      if (figs.length && typeof document !== 'undefined') {
        try { await renderFigures(page, vp, figs); } catch (e) { figs.forEach((f) => { f.cap.figSrc = null; }); }
      }
      pages.push(lines);
      if (onProgress) onProgress(p, n);
    }
    let meta = {};
    try { meta = (await pdf.getMetadata()).info || {}; } catch (e) {}

    // drop running headers/footers + page numbers
    const freq = {};
    const norm = (t) => t.replace(/\d+/g, '#').toLowerCase();
    pages.forEach((ls) => ls.forEach((l) => {
      if (l.rel > 0.93 || l.rel < 0.07) freq[norm(l.text)] = (freq[norm(l.text)] || 0) + 1;
    }));
    const kept = [];
    pages.forEach((ls) => ls.forEach((l) => {
      if (l.drop) return;
      const edge = l.rel > 0.93 || l.rel < 0.07;
      if (edge && (/^\d{1,4}$/.test(l.text) || (n > 3 && freq[norm(l.text)] >= Math.max(3, n * 0.4)))) return;
      if (/^arxiv:\d{4}\.\d{4,5}/i.test(l.text) && l.size < 12) return;
      kept.push(l);
    }));

    const body = median(kept.map((l) => l.size)) || 10;

    // title: biggest text on page 1
    const first = kept.filter((l) => l.page === 1);
    const maxSize = Math.max(...first.map((l) => l.size), 0);
    let title = (meta.Title && meta.Title.trim().length > 6 ? meta.Title.trim() : '');
    const titleLines = first.filter((l) => l.size >= maxSize - 0.6 && l.size > body * 1.25).slice(0, 4);
    if (!title) title = titleLines.map((l) => l.text).join(' ').trim();
    const titleSet = new Set(titleLines);

    // build blocks
    const blocks = [];
    let para = null;
    let inRefs = false;
    const endPara = () => { if (para) { blocks.push(para); para = null; } };
    let prev = null;
    for (const l of kept) {
      if (titleSet.has(l)) { prev = l; continue; }
      const t = l.text;
      const isBig = l.size >= body * 1.12 && t.length < 100 && !/[.,;]$/.test(t);
      const isHead = !/[=<>∑∫]/.test(t) && (isBig || ((NUM_HEAD.test(t) || HEAD_WORDS.test(t)) && t.length < 80 && !/[.,;]$/.test(t) && l.size >= body * 0.95 && /^[A-Z\d]/.test(t))) &&
        !/^(figure|fig\.|table)\s*\d/i.test(t);
      if (isHead && t.length > 2) {
        endPara();
        const level = l.size >= body * 1.45 ? 2 : (/^\d{1,2}\.\d/.test(t) || /^[A-Z]\.\d/.test(t) ? 4 : 3);
        // merge consecutive heading lines of same size
        const last = blocks[blocks.length - 1];
        if (last && last.type === 'h' && last.size === l.size && last.page === l.page && prev && prev.y - l.y < l.size * 2) last.text += ' ' + t;
        else blocks.push({ type: 'h', level, text: t, size: l.size, page: l.page });
        inRefs = /^(\d+\.?\s*)?(references|bibliography)$/i.test(t);
        prev = l;
        continue;
      }
      const gap = prev && prev.page === l.page ? prev.y - l.y : 0;
      const newPara =
        !para ||
        (prev && prev.page === l.page && gap > l.size * 1.75) ||
        (inRefs && /^(\[\d+\]|\d+\.\s|[A-Z][a-z]+,\s[A-Z]\.)/.test(t)) ||
        (/^(figure|fig\.|table)\s*\d+[.:]/i.test(t)) ||
        (prev && prev.col === l.col && prev.page === l.page && l.x - prev.x > l.size * 0.8 && prev.w < 0 );
      if (newPara) {
        endPara();
        if (l.figSrc) blocks.push({ type: 'img', src: l.figSrc });
        para = { type: /^(figure|fig\.|table)\s*\d+[.:]/i.test(t) ? 'cap' : inRefs ? 'ref' : 'p', text: t };
      } else if (para) {
        if (/[-‐­]$/.test(para.text) && /^[a-z]/.test(t)) para.text = para.text.replace(/[-‐­]$/, '') + t;
        else para.text += ' ' + t;
      }
      prev = l;
    }
    endPara();

    // merge paragraphs split across columns/pages (previous doesn't end a sentence, next starts lowercase)
    const merged = [];
    for (const b of blocks) {
      const last = merged[merged.length - 1];
      if (b.type === 'p' && last && last.type === 'p' && !/[.!?:)\]"”]$/.test(last.text) && /^[a-z]/.test(b.text)) last.text += ' ' + b.text;
      else merged.push(b);
    }

    const junk = (t) => {
      const w = t.split(' ');
      const short = w.filter((x) => x.length <= 3).length / w.length;
      return t.length < 160 && (short > 0.7 && w.length > 2 || /^[\d\s.,%()\-+−×/]+$/.test(t));
    };
    for (let i = merged.length - 1; i >= 0; i--) if (merged[i].type === 'p' && junk(merged[i].text)) merged.splice(i, 1);

    let html = '';
    if (title) html += '<h1>' + esc(title) + '</h1>';
    for (const b of merged) {
      if (b.type === 'img') html += '<img class="pfig" src="' + b.src + '">';
      else if (b.type === 'h') html += '<h' + b.level + '>' + esc(b.text) + '</h' + b.level + '>';
      else html += '<p class="' + b.type + '">' + esc(b.text) + '</p>';
    }
    return { title, html, pages: n, chars: html.length };
  }

  root.convertPdf = convertPdf;
  if (typeof module !== 'undefined') module.exports = { convertPdf };
})(typeof window !== 'undefined' ? window : globalThis);
