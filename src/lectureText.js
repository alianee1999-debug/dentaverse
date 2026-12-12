// =====================================================================
//  استخراج نص المحاضرة داخل المتصفح: PDF و PowerPoint و Word
//  ملفات pptx/docx هي أرشيف ZIP — نقرؤها بأداة فك الضغط المدمجة في المتصفح
//  (DecompressionStream) بدون أي مكتبة خارجية.
// =====================================================================
const MAX = 60000;

export const TEXT_TYPES = ['pdf', 'pptx', 'docx'];
export const canRead = (type) => TEXT_TYPES.includes(type);

// src: File أو Blob أو رابط
async function bytes(src) {
  if (src instanceof Blob) return src.arrayBuffer();
  const r = await fetch(src);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.arrayBuffer();
}

// ---- قارئ ZIP صغير ----
async function unzip(buf, want) {
  const dv = new DataView(buf), dec = new TextDecoder();
  let e = buf.byteLength - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('NOT_ZIP');
  const count = dv.getUint16(e + 10, true);
  let p = dv.getUint32(e + 16, true);
  const out = {};
  for (let i = 0; i < count; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    const loff = dv.getUint32(p + 42, true);
    const name = dec.decode(new Uint8Array(buf, p + 46, nlen));
    p += 46 + nlen + xlen + clen;
    if (!want(name)) continue;
    const start = loff + 30 + dv.getUint16(loff + 26, true) + dv.getUint16(loff + 28, true);
    const data = new Uint8Array(buf, start, csize);
    if (method === 0) out[name] = dec.decode(data);
    else if (method === 8) {
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      out[name] = dec.decode(await new Response(stream).arrayBuffer());
    }
  }
  return out;
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unxml = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m));
// كل فقرة في سطر: نجمع نصوص <a:t> أو <w:t> داخل كل <a:p> أو <w:p>
function paragraphs(xml, ns) {
  return xml.split(`</${ns}:p>`).map((p) => [...p.matchAll(new RegExp(`<${ns}:t(?:\\s[^>]*)?>([^<]*)</${ns}:t>`, 'g'))].map((m) => unxml(m[1])).join(''))
    .map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
}
const num = (name) => +(/(\d+)\.xml$/.exec(name)?.[1] || 0);

async function pptxText(buf) {
  const files = await unzip(buf, (n) => /^ppt\/(slides\/slide|notesSlides\/notesSlide)\d+\.xml$/.test(n));
  const slides = Object.keys(files).filter((n) => n.includes('/slides/')).sort((a, b) => num(a) - num(b));
  const notes = Object.keys(files).filter((n) => n.includes('notesSlide')).sort((a, b) => num(a) - num(b));
  let text = '';
  slides.forEach((n, i) => { const t = paragraphs(files[n], 'a'); if (t.length) text += `\n--- شريحة ${i + 1} ---\n${t.join('\n')}`; });
  const nt = notes.map((n) => paragraphs(files[n], 'a').filter((s) => !/^\d+$/.test(s)).join(' ')).filter(Boolean);
  if (nt.length) text += `\n\n--- ملاحظات المحاضر ---\n${nt.join('\n')}`;
  return { text, pages: slides.length };
}

async function docxText(buf) {
  const files = await unzip(buf, (n) => n === 'word/document.xml');
  const t = paragraphs(files['word/document.xml'] || '', 'w');
  return { text: t.join('\n'), pages: Math.max(1, Math.round(t.join(' ').length / 3000)) };
}

export async function pdfText(src, maxPages = 80) {
  const pdfjs = await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.0.379/build/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.0.379/build/pdf.worker.min.mjs';
  const doc = await pdfjs.getDocument(src instanceof Blob ? { data: new Uint8Array(await src.arrayBuffer()) } : src).promise;
  let text = '';
  for (let i = 1; i <= Math.min(doc.numPages, maxPages); i++) {
    const c = await (await doc.getPage(i)).getTextContent();
    const t = c.items.map((it) => it.str).join(' ').replace(/\s+/g, ' ').trim();
    if (t) text += `\n--- صفحة ${i} ---\n${t}`;
    if (text.length > MAX) break;
  }
  return { text, pages: doc.numPages };
}

// النتيجة: { text, pages, scanned } — scanned = ملف صور بلا نص قابل للقراءة
export async function extractText(src, type) {
  let r;
  if (type === 'pdf') r = await pdfText(src);
  else if (type === 'pptx') r = await pptxText(await bytes(src));
  else if (type === 'docx') r = await docxText(await bytes(src));
  else return { text: '', pages: 0, scanned: false };
  const text = r.text.slice(0, MAX);
  const body = text.replace(/---[^\n]*---/g, '').trim().length;
  // PDF مصوَّر أو شرائح كلها صور: لا يوجد نص كافٍ ليقرأه الذكاء الاصطناعي
  const scanned = type === 'pdf' ? body < Math.max(150, r.pages * 15) : type === 'pptx' ? body < Math.max(40, r.pages * 8) : body === 0;
  return { text, pages: r.pages, scanned };
}
