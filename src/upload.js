// =====================================================================
//  رفع الملفات إلى Supabase Storage بتقدّم حقيقي
//  • الملفات الصغيرة (≤ 6 ميغابايت): طلب واحد مع شريط تقدّم
//  • الكبيرة: رفع على أجزاء (بروتوكول TUS) — يستأنف تلقائياً إذا انقطع الإنترنت
//  • احتياط أخير: مكتبة Supabase العادية
// =====================================================================
import { sb } from './supabase.js';
import { CONFIG } from './config.js';

export const MAX_MB = 50;                       // حد Supabase المجاني لكل ملف
const CHUNK = 6 * 1024 * 1024;                  // Supabase يشترط 6 ميغابايت بالضبط لكل جزء

const MIME = {
  pdf: 'application/pdf', ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', m4v: 'video/mp4',
};
export const extOf = (name) => (name.toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';
// بعض هواتف أندرويد ترسل نوعاً فارغاً لملفات PowerPoint و Word — نحدده من الامتداد
export const mimeOf = (file) => MIME[extOf(file.name)] || file.type || 'application/octet-stream';

export function kindOfFile(file) {
  const e = extOf(file.name);
  if (e === 'pdf') return 'pdf';
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'heic'].includes(e)) return 'image';
  if (['mp4', 'webm', 'mov', 'm4v'].includes(e)) return 'video';
  if (e === 'pptx' || e === 'ppt') return e;
  if (e === 'docx' || e === 'doc') return e;
  return e || 'file';
}

export const sizeText = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

// مسار آمن: رقم المستخدم/الوقت_اسم-لاتيني.امتداد
export function storagePath(uid, file) {
  const e = extOf(file.name);
  const base = file.name.replace(/\.[^.]+$/, '').normalize('NFKD').replace(/[^\w\-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60);
  return `${uid}/${Date.now()}_${base || 'lecture'}${e ? '.' + e : ''}`;
}

const b64 = (s) => btoa(unescape(encodeURIComponent(s)));

export class UploadError extends Error {
  constructor(msg, code) { super(msg); this.code = code; }
}
function friendly(status, text) {
  if (status === 413 || /maximum allowed size|Payload too large|too large/i.test(text || '')) return new UploadError(`الملف أكبر من الحد المسموح (${MAX_MB} ميغابايت)`, 'too_large');
  if (status === 401 || status === 403) return new UploadError('انتهت الجلسة أو لا تملك صلاحية الرفع — سجّل الدخول مرة أخرى', 'auth');
  if (status === 409) return new UploadError('يوجد ملف بالاسم نفسه، أعد المحاولة', 'exists');
  if (status === 0) return new UploadError('انقطع الاتصال بالإنترنت', 'network');
  return new UploadError(`تعذر الرفع (${status}) ${String(text || '').slice(0, 120)}`, 'http');
}

// يرفع ملفاً ويعيد المسار. onProgress(0..1)، signal لإلغاء الرفع
export async function uploadFile(bucket, path, file, { onProgress = () => {}, signal } = {}) {
  if (file.size > MAX_MB * 1048576) throw new UploadError(`الملف ${sizeText(file.size)} — الحد الأقصى ${MAX_MB} ميغابايت`, 'too_large');
  const { data } = await sb.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new UploadError('سجّل الدخول أولاً', 'auth');
  const type = mimeOf(file);
  const headers = { authorization: `Bearer ${token}`, apikey: CONFIG.SUPABASE_ANON_KEY };
  try {
    if (file.size <= CHUNK) await simple(bucket, path, file, type, headers, onProgress, signal);
    else await tus(bucket, path, file, type, headers, onProgress, signal);
  } catch (e) {
    if (e.name === 'AbortError' || e.code === 'too_large' || e.code === 'auth') throw e;
    // احتياط: الطريقة العادية (بدون تقدّم دقيق)
    onProgress(0.05);
    console.warn('upload fallback', e);
    const { error } = await sb.storage.from(bucket).upload(path, file, { contentType: type });
    if (error) throw friendly(error.statusCode ? +error.statusCode : 0, error.message);
  }
  onProgress(1);
  return path;
}

function xhr(method, url, { headers = {}, body = null, signal, onUp } = {}) {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open(method, url);
    for (const [k, v] of Object.entries(headers)) x.setRequestHeader(k, v);
    if (onUp) x.upload.onprogress = (e) => e.lengthComputable && onUp(e.loaded);
    x.onload = () => resolve(x);
    x.onerror = () => reject(friendly(0));
    x.ontimeout = () => reject(friendly(0));
    if (signal) { if (signal.aborted) { reject(new DOMException('aborted', 'AbortError')); return; } signal.addEventListener('abort', () => { x.abort(); reject(new DOMException('aborted', 'AbortError')); }, { once: true }); }
    x.send(body);
  });
}

async function simple(bucket, path, file, type, headers, onProgress, signal) {
  const url = `${CONFIG.SUPABASE_URL}/storage/v1/object/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`;
  const r = await xhr('POST', url, { headers: { ...headers, 'content-type': type, 'x-upsert': 'false', 'cache-control': 'max-age=3600' }, body: file, signal, onUp: (n) => onProgress(n / file.size) });
  if (r.status >= 300) throw friendly(r.status, r.responseText);
}

async function tus(bucket, path, file, type, headers, onProgress, signal) {
  const base = `${CONFIG.SUPABASE_URL}/storage/v1/upload/resumable`;
  const create = await xhr('POST', base, {
    signal,
    headers: { ...headers, 'Tus-Resumable': '1.0.0', 'Upload-Length': String(file.size), 'x-upsert': 'false',
      'Upload-Metadata': `bucketName ${b64(bucket)},objectName ${b64(path)},contentType ${b64(type)},cacheControl ${b64('3600')}` },
  });
  if (create.status !== 201) throw friendly(create.status, create.responseText);
  let loc = create.getResponseHeader('Location');
  if (!loc) throw new Error('NO_LOCATION');
  if (loc.startsWith('/')) loc = CONFIG.SUPABASE_URL + loc;
  let offset = 0, fails = 0;
  while (offset < file.size) {
    const end = Math.min(offset + CHUNK, file.size);
    try {
      const r = await xhr('PATCH', loc, {
        signal, body: file.slice(offset, end),
        headers: { ...headers, 'Tus-Resumable': '1.0.0', 'Upload-Offset': String(offset), 'Content-Type': 'application/offset+octet-stream' },
        onUp: (n) => onProgress((offset + n) / file.size),
      });
      if (r.status !== 204) throw friendly(r.status, r.responseText);
      offset = +r.getResponseHeader('Upload-Offset') || end;
      fails = 0;
    } catch (e) {
      if (e.name === 'AbortError' || (e.code && e.code !== 'network')) throw e;
      // انقطع الاتصال: ننتظر ثم نسأل الخادم أين توقفنا ونكمل من هناك
      if (++fails > 6) throw friendly(0);
      await new Promise((res) => setTimeout(res, Math.min(1000 * 2 ** fails, 15000)));
      try {
        const h = await xhr('HEAD', loc, { signal, headers: { ...headers, 'Tus-Resumable': '1.0.0' } });
        if (h.status === 200) offset = +h.getResponseHeader('Upload-Offset') || offset;
      } catch (e2) { if (e2.name === 'AbortError') throw e2; }
    }
  }
}
