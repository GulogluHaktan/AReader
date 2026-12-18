#!/usr/bin/env node
// Run the PDF -> readable-HTML converter on a PDF from the command line (same code the app runs in its WebView).
//   npm i --no-save pdfjs-dist@3.11.174
//   node scripts/test-convert.cjs paper.pdf [previewChars]
const fs = require('fs');
const path = require('path');
const pdfjs = require('pdfjs-dist/legacy/build/pdf.js');
const { convertPdf } = require(path.join(__dirname, '../src/pdf/convert.js'));

(async () => {
  const file = process.argv[2];
  if (!file) return console.error('usage: node scripts/test-convert.cjs paper.pdf [previewChars]');
  const r = await convertPdf(pdfjs, new Uint8Array(fs.readFileSync(file)));
  fs.writeFileSync(file + '.html', r.html);
  console.log(`title: ${r.title}\npages: ${r.pages}  html chars: ${r.chars}  -> ${file}.html\n`);
  const txt = r.html
    .replace(/<h(\d)>/g, '\n\n# ').replace(/<\/h\d>/g, '\n')
    .replace(/<p class="(\w+)">/g, '\n[$1] ').replace(/<\/p>/g, '').replace(/&amp;/g, '&');
  console.log(txt.slice(0, Number(process.argv[3] || 2500)));
})();
