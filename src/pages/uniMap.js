// =====================================================================
//  خارطة الجامعة: العراق كاملاً أو محافظة المستخدم، بحدود حقيقية (Natural Earth)
//  مع دجلة والفرات والبحيرات، ودبوس لجامعة المستخدم، والضغط على أي محافظة أو كلية
// =====================================================================
import { MAP, project } from '../data/iraqMap.js';
import { locate, CAPITALS } from '../data/uniGeo.js';
import { esc } from '../ui.js';
import { isEn } from '../prefs.js';

const LS = 'dv_map_view';
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function mountUniMap(box, { unis = [], uni = null } = {}) {
  const en = isEn();
  const L = (ar, e) => (en ? e : ar);
  const G = Object.fromEntries(MAP.govs.map((g) => [g.id, g]));
  const gname = (g) => (g ? (en ? g.en : g.ar) : '');
  const uname = (u) => u.name;   // اسم الجامعة يُترجم تلقائياً بالقاموس

  const pins = (unis || []).map((u) => ({ u, at: locate(u, CAPITALS) })).filter((p) => p.at && G[p.at.gov])
    .map((p) => { const [x, y] = project(p.at.lat, p.at.lng); return { ...p, x, y }; });
  // كليتان في نفس المدينة تماماً: نبعدهما قليلاً حتى لا يتطابق الدبوسان
  pins.forEach((p, i) => pins.slice(0, i).forEach((q) => { if (Math.hypot(p.x - q.x, p.y - q.y) < 2) { p.x += 3; p.y += 2; } }));
  const me = pins.find((p) => p.u.id === uni) || null;
  const myGov = me ? me.at.gov : null;
  const inGov = (id) => pins.filter((p) => p.at.gov === id);
  const hasCollege = new Set(pins.map((p) => p.at.gov));

  // حدود العراق للعرض الكامل
  const ib = MAP.govs.reduce((a, g) => [Math.min(a[0], g.box[0]), Math.min(a[1], g.box[1]), Math.max(a[2], g.box[0] + g.box[2]), Math.max(a[3], g.box[1] + g.box[3])], [1e9, 1e9, -1e9, -1e9]);
  const IRAQ = [ib[0], ib[1], ib[2] - ib[0], ib[3] - ib[1]];

  let pref = null; try { pref = localStorage.getItem(LS); } catch { /* */ }
  let mode = myGov ? (pref === 'iraq' ? 'iraq' : 'gov') : 'iraq';
  let focus = mode === 'gov' ? myGov : null;     // المحافظة المعروضة حالياً (null = العراق)
  let sel = myGov;                                // المحافظة المحددة في بطاقة المعلومات

  box.classList.add('map-card');
  box.innerHTML = `
    <div class="map-head">
      <div style="min-width:0">
        <span class="eyebrow">📍 ${L('خارطة جامعتك', 'Your university map')}</span>
        <h3 id="mTitle"></h3>
      </div>
      ${myGov ? `<div class="seg chips map-seg" id="mSeg"><button data-v="gov">${L('محافظتي', 'My governorate')}</button><button data-v="iraq">${L('العراق', 'Iraq')}</button></div>` : ''}
    </div>
    <div class="map-wrap" id="mWrap">
      <svg id="mSvg" viewBox="${IRAQ.join(' ')}" role="img" aria-label="${L('خارطة العراق', 'Map of Iraq')}" preserveAspectRatio="xMidYMid meet">
        <defs>
          <filter id="mGlow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7"/></filter>
          <linearGradient id="mMineFill" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="rgb(var(--acc-rgb))" stop-opacity=".55"/><stop offset="1" stop-color="rgb(var(--acc2-rgb))" stop-opacity=".4"/></linearGradient>
        </defs>
        <rect class="m-sea" x="-200" y="-200" width="${MAP.w + 400}" height="${MAP.h + 400}"/>
        <g class="m-nb">${MAP.neighbors.map((n) => `<path d="${n.d}"/>`).join('')}</g>
        <g class="m-nbl">${MAP.neighbors.map((n) => `<text x="${n.label[0]}" y="${n.label[1]}">${en ? n.en : n.ar}</text>`).join('')}</g>
        ${myGov ? `<path class="m-mine-glow" d="${G[myGov].d}" filter="url(#mGlow)"/>` : ''}
        <g class="m-govs">${MAP.govs.map((g) => `<path data-id="${g.id}" class="m-gov${g.id === myGov ? ' mine' : ''}${hasCollege.has(g.id) ? ' has' : ''}" d="${g.d}"/>`).join('')}</g>
        <path class="m-border" d="${MAP.iraq}"/>
        <path class="m-lake" d="${MAP.lakes}"/>
        <path class="m-riv" d="${MAP.rivers}"/>
        <path class="m-can" d="${MAP.canals}"/>
        <g class="m-lbl">${MAP.govs.map((g) => `<text data-id="${g.id}" x="${g.label[0]}" y="${g.label[1]}">${gname(g)}</text>`).join('')}</g>
        <g class="m-pins">${pins.map((p, i) => `<g class="m-pin${p === me ? ' me' : ''}" data-i="${i}" transform="translate(${p.x.toFixed(1)},${p.y.toFixed(1)})"><g class="m-ps">${p === me
          ? '<circle class="m-pulse" r="14"/><circle class="m-pulse d2" r="14"/><path class="m-drop" d="M0,0C-6,-9 -11,-14 -11,-21A11,11 0 1 1 11,-21C11,-14 6,-9 0,0Z"/><circle class="m-dot" cy="-21" r="4.2"/>'
          : '<circle class="m-hit" r="12"/><circle class="m-cd" r="5"/>'}</g></g>`).join('')}</g>
      </svg>
      <div class="map-tag" id="mTag" hidden></div>
      <div class="map-ctl">
        <button id="mIn" aria-label="${L('تكبير', 'Zoom in')}">+</button>
        <button id="mOut" aria-label="${L('تصغير', 'Zoom out')}">−</button>
      </div>
    </div>
    <div class="map-info" id="mInfo"></div>
    <div class="map-legend small">
      <span><i class="lg-me"></i>${L('جامعتك', 'Your university')}</span>
      <span><i class="lg-cd"></i>${L('كلية طب أسنان', 'Dental college')}</span>
      <span><i class="lg-riv"></i>${L('دجلة والفرات', 'Tigris & Euphrates')}</span>
    </div>`;

  const svg = box.querySelector('#mSvg'), wrap = box.querySelector('#mWrap');
  const tag = box.querySelector('#mTag'), info = box.querySelector('#mInfo'), title = box.querySelector('#mTitle');
  const pinEls = [...svg.querySelectorAll('.m-pin')];
  let vb = [...IRAQ], anim = 0;

  // ---- حساب إطار العرض بنسبة أبعاد الحاوية ----
  function fit(b, pad, minW = 0) {
    const [x, y, w, h] = b, cx = x + w / 2, cy = y + h / 2;
    let fw = Math.max(w * (1 + 2 * pad), minW), fh = h * (1 + 2 * pad);
    const r = wrap.clientWidth / Math.max(wrap.clientHeight, 1) || 1;
    if (fw / fh > r) fh = fw / r; else fw = fh * r;
    return [cx - fw / 2, cy - fh / 2, fw, fh];
  }
  const targetFor = (gid) => (gid ? fit(G[gid].box, 0.28, 150) : fit(IRAQ, 0.03));

  // ---- تطبيق الإطار: حجم ثابت على الشاشة للدبابيس والنصوص ----
  function apply(v) {
    vb = v;
    svg.setAttribute('viewBox', v.map((n) => n.toFixed(2)).join(' '));
    const s = v[2] / Math.max(wrap.clientWidth, 1);
    svg.style.setProperty('--s', s);
    for (const el of pinEls) el.firstElementChild.setAttribute('transform', `scale(${s.toFixed(4)})`);
    placeTag();
  }
  function go(target, ms = 750) {
    cancelAnimationFrame(anim);
    const from = [...vb], t0 = performance.now();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) ms = 0;
    const step = (now) => {
      const k = ms ? Math.min(1, (now - t0) / ms) : 1, e = ease(k);
      apply(from.map((a, i) => a + (target[i] - a) * e));
      if (k < 1) anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
  }

  // ---- البطاقة العائمة فوق دبوس جامعتك ----
  function placeTag() {
    if (!me) return;
    const W = wrap.clientWidth, H = wrap.clientHeight;
    const x = ((me.x - vb[0]) / vb[2]) * W, y = ((me.y - vb[1]) / vb[3]) * H;
    const inView = x > 0 && x < W && y > 0 && y < H;
    tag.hidden = !inView;
    if (inView) { tag.style.left = `${x}px`; tag.style.top = `${y - 40}px`; }
    svg.querySelector(`.m-lbl text[data-id="${myGov}"]`)?.classList.toggle('hide', inView);
  }
  if (me) tag.innerHTML = `<b>${L('جامعتك', 'Your university')}</b><span>${esc(me.u.city || gname(G[myGov]))}</span>`;

  // ---- المعلومات ----
  function showGov(gid) {
    sel = gid;
    svg.querySelectorAll('.m-gov').forEach((p) => p.classList.toggle('sel', p.dataset.id === gid && gid !== myGov));
    const g = G[gid], list = inGov(gid);
    info.innerHTML = `
      <div class="mi-head"><b>${gname(g)}</b>${gid === myGov ? `<span class="badge acc">${L('محافظتك', 'Your governorate')}</span>` : ''}</div>
      ${list.length ? `<div class="mi-list">${list.map((p) => `<button class="mi-uni${p === me ? ' me' : ''}" data-i="${pins.indexOf(p)}">${p === me ? '📍' : '🏛️'} ${esc(uname(p.u))}</button>`).join('')}</div>`
        : `<p class="small muted" style="margin:6px 0 0">${L('لا توجد كلية طب أسنان مسجلة في هذه المحافظة بعد.', 'No dental college registered in this governorate yet.')}</p>`}`;
    info.querySelectorAll('.mi-uni').forEach((b) => (b.onclick = () => pulsePin(+b.dataset.i)));
  }
  function pulsePin(i) {
    const el = pinEls[i]; if (!el) return;
    el.classList.remove('flash'); void el.getBBox(); el.classList.add('flash');
    const p = pins[i]; if (focus !== p.at.gov) setFocus(p.at.gov);
  }
  function setTitle() {
    title.textContent = focus ? gname(G[focus]) : L('جمهورية العراق', 'Republic of Iraq');
    box.querySelectorAll('#mSeg button').forEach((b) => b.classList.toggle('on', (b.dataset.v === 'gov' && focus === myGov) || (b.dataset.v === 'iraq' && !focus)));
  }
  function setFocus(gid, save) {
    focus = gid || null;
    if (save) { mode = focus === myGov ? 'gov' : 'iraq'; try { localStorage.setItem(LS, mode); } catch { /* */ } }
    svg.classList.toggle('zoomed', !!focus);
    go(targetFor(focus)); setTitle(); showGov(focus || myGov || sel || MAP.govs.find((g) => g.id === 'IQ-BG').id);
  }

  // ---- التفاعل ----
  box.querySelectorAll('#mSeg button').forEach((b) => (b.onclick = () => setFocus(b.dataset.v === 'gov' ? myGov : null, true)));
  let downAt = null, drag = null;
  svg.addEventListener('click', (e) => {
    if (drag?.moved) return;
    const pin = e.target.closest('.m-pin');
    if (pin) { const p = pins[+pin.dataset.i]; showGov(p.at.gov); pulsePin(+pin.dataset.i); return; }
    const gp = e.target.closest('.m-gov');
    if (gp) { const id = gp.dataset.id; if (focus === id) showGov(id); else setFocus(id); }
  });
  box.querySelector('#mIn').onclick = () => zoomBy(0.7);
  box.querySelector('#mOut').onclick = () => zoomBy(1 / 0.7);
  function zoomBy(f, cx, cy) {
    const [x, y, w, h] = vb;
    cx ??= x + w / 2; cy ??= y + h / 2;
    const nw = Math.min(Math.max(w * f, 60), IRAQ[2] * 1.6), nh = nw * (h / w);
    go([cx - (cx - x) * (nw / w), cy - (cy - y) * (nh / h), nw, nh], 300);
  }
  // سحب بالماوس للتحريك، وعجلة للتكبير (على الهاتف: الأزرار والضغط على المحافظة)
  svg.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') return; downAt = [e.clientX, e.clientY, ...vb, e.pointerId]; drag = { moved: false }; });
  svg.addEventListener('pointermove', (e) => {
    if (!downAt) return;
    const dx = e.clientX - downAt[0], dy = e.clientY - downAt[1];
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 4) { drag.moved = true; try { svg.setPointerCapture(downAt[6]); } catch { /* */ } }
    if (!drag.moved) return;
    const s = downAt[4] / wrap.clientWidth;
    cancelAnimationFrame(anim); apply([downAt[2] - dx * s, downAt[3] - dy * s, downAt[4], downAt[5]]);
  });
  svg.addEventListener('pointerup', () => { downAt = null; setTimeout(() => { drag = null; }, 0); });
  svg.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = svg.getBoundingClientRect();
    zoomBy(e.deltaY > 0 ? 1.15 : 0.87, vb[0] + ((e.clientX - r.left) / r.width) * vb[2], vb[1] + ((e.clientY - r.top) / r.height) * vb[3]);
  }, { passive: false });

  const ro = new ResizeObserver(() => { cancelAnimationFrame(anim); apply(targetFor(focus)); });
  ro.observe(wrap);

  apply(fit(IRAQ, 0.03));
  setTitle(); showGov(focus || myGov || 'IQ-BG');
  svg.classList.toggle('zoomed', !!focus);
  // دخول سينمائي: يبدأ بالعراق ثم يقترب من محافظتك
  if (focus) setTimeout(() => go(targetFor(focus), 1100), 450);

  return { destroy() { ro.disconnect(); cancelAnimationFrame(anim); } };
}
