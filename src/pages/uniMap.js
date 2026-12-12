// =====================================================================
//  خارطة العراق التفاعلية (Natural Earth): محافظات بحدود حقيقية، دجلة والفرات
//  — مجسّمة بظل وعمق، دخول متحرك، أنهار متدفقة، تجميع الدبابيس، تلميح عند المرور،
//    سحب وتكبير بالإصبعين، ملء الشاشة، بوصلة ومقياس رسم، خارطة مصغّرة، وبحث
//  الواجهة: mountUniMap(box, { unis, uni }) → { destroy }
// =====================================================================
import { MAP, project } from '../data/iraqMap.js';
import { locate, CAPITALS } from '../data/uniGeo.js';
import { esc } from '../ui.js';
import { isEn, translateText } from '../prefs.js';

const LS = 'dv_map_view';
const KM = 1.112;                                   // كم لكل وحدة رسم تقريباً
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const CAP = {
  'IQ-DA': ['دهوك', 'Duhok'], 'IQ-AR': ['أربيل', 'Erbil'], 'IQ-BA': ['البصرة', 'Basra'], 'IQ-MU': ['السماوة', 'Samawah'],
  'IQ-SU': ['السليمانية', 'Sulaymaniyah'], 'IQ-DI': ['بعقوبة', 'Baqubah'], 'IQ-WA': ['الكوت', 'Kut'], 'IQ-MA': ['العمارة', 'Amarah'],
  'IQ-AN': ['الرمادي', 'Ramadi'], 'IQ-NA': ['النجف', 'Najaf'], 'IQ-NI': ['الموصل', 'Mosul'], 'IQ-SD': ['تكريت', 'Tikrit'],
  'IQ-TS': ['كركوك', 'Kirkuk'], 'IQ-BG': ['بغداد', 'Baghdad'], 'IQ-BB': ['الحلة', 'Hillah'], 'IQ-QA': ['الديوانية', 'Diwaniyah'],
  'IQ-DQ': ['الناصرية', 'Nasiriyah'], 'IQ-KA': ['كربلاء', 'Karbala'],
};
const REGION = { // الإقليم الجغرافي للتلوين الخفيف
  'IQ-DA': 'n', 'IQ-AR': 'n', 'IQ-SU': 'n', 'IQ-NI': 'n', 'IQ-TS': 'n',
  'IQ-AN': 'w', 'IQ-SD': 'c', 'IQ-DI': 'c', 'IQ-BG': 'c', 'IQ-BB': 'c', 'IQ-KA': 'c', 'IQ-WA': 'c',
  'IQ-NA': 's', 'IQ-QA': 's', 'IQ-MU': 's', 'IQ-DQ': 's', 'IQ-MA': 's', 'IQ-BA': 's',
};
const NS = 'http://www.w3.org/2000/svg';
const km = (a, b) => { // المسافة الجوية بين نقطتين (haversine)
  const R = 6371, t = Math.PI / 180, dLa = (b[0] - a[0]) * t, dLo = (b[1] - a[1]) * t;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * t) * Math.cos(b[0] * t) * Math.sin(dLo / 2) ** 2;
  return Math.round((2 * R * Math.asin(Math.sqrt(h))) / 5) * 5;
};

export function mountUniMap(box, { unis = [], uni = null } = {}) {
  const en = isEn();
  const L = (ar, e) => (en ? e : ar);
  const G = Object.fromEntries(MAP.govs.map((g) => [g.id, g]));
  const gname = (g) => (g ? (en ? g.en : g.ar) : '');
  const short = (u) => { const n = String(u.name || ''); return (en ? (translateText(n) || n) : n).split(/\s+[—–-]\s+/)[0]; };

  // ---------- الدبابيس ----------
  const pins = (unis || []).map((u) => ({ u, at: locate(u, CAPITALS) })).filter((p) => p.at && G[p.at.gov])
    .map((p) => { const [x, y] = project(p.at.lat, p.at.lng); return { ...p, x, y }; });
  pins.forEach((p, i) => pins.slice(0, i).forEach((q) => { if (Math.hypot(p.x - q.x, p.y - q.y) < 2) { p.x += 3; p.y += 2; } }));
  const me = pins.find((p) => p.u.id === uni) || null;
  const myGov = me ? me.at.gov : null;
  const inGov = (id) => pins.filter((p) => p.at.gov === id);
  const count = Object.fromEntries(MAP.govs.map((g) => [g.id, inGov(g.id).length]));
  const maxC = Math.max(1, ...Object.values(count));
  const rank = MAP.govs.filter((g) => count[g.id]).sort((a, b) => count[b.id] - count[a.id] || gname(a).localeCompare(gname(b)));

  const ib = MAP.govs.reduce((a, g) => [Math.min(a[0], g.box[0]), Math.min(a[1], g.box[1]), Math.max(a[2], g.box[0] + g.box[2]), Math.max(a[3], g.box[1] + g.box[3])], [1e9, 1e9, -1e9, -1e9]);
  const IRAQ = [ib[0], ib[1], ib[2] - ib[0], ib[3] - ib[1]];
  const IC = [IRAQ[0] + IRAQ[2] / 2, IRAQ[1] + IRAQ[3] / 2];
  const center = (g) => [g.box[0] + g.box[2] / 2, g.box[1] + g.box[3] / 2];

  let pref = null; try { pref = localStorage.getItem(LS); } catch { /* */ }
  let focus = myGov && pref !== 'iraq' ? myGov : null;
  let sel = null;

  // شبكة خطوط الطول والعرض
  const grat = [];
  for (let lat = 29; lat <= 38; lat++) { const [x1, y] = project(lat, 37); const [x2] = project(lat, 50); grat.push(`M${x1.toFixed(1)},${y.toFixed(1)}H${x2.toFixed(1)}`); }
  for (let lng = 38; lng <= 49; lng++) { const [x, y1] = project(38.5, lng); const [, y2] = project(28.5, lng); grat.push(`M${x.toFixed(1)},${y1.toFixed(1)}V${y2.toFixed(1)}`); }
  const [gx, gy] = project(29.45, 49.2);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  box.classList.add('map-card');
  box.innerHTML = `
    <div class="map-head">
      <div style="min-width:0">
        <span class="eyebrow">🗺️ ${L('خارطة العراق التفاعلية', 'Interactive map of Iraq')}</span>
        <h3 id="mTitle"></h3>
        <div class="map-stats small" id="mStats"></div>
      </div>
      <div class="map-tools">
        <div class="map-search"><input id="mQ" type="search" autocomplete="off" placeholder="🔍 ${L('ابحث عن محافظة أو كلية', 'Search a governorate or college')}" aria-label="${L('بحث', 'Search')}"><div class="map-sug" id="mSug" hidden></div></div>
        ${myGov ? `<div class="seg chips map-seg" id="mSeg"><button data-v="gov">${L('محافظتي', 'My governorate')}</button><button data-v="iraq">${L('العراق', 'Iraq')}</button></div>` : ''}
      </div>
    </div>
    <div class="map-wrap${reduced ? '' : ' intro'}" id="mWrap" tabindex="-1">
      <svg id="mSvg" viewBox="${IRAQ.join(' ')}" role="application" aria-label="${L('خارطة العراق', 'Map of Iraq')}" preserveAspectRatio="xMidYMid meet">
        <defs>
          <radialGradient id="mSeaG" cx="55%" cy="45%" r="75%"><stop offset="0" stop-color="var(--m-sea1)"/><stop offset="1" stop-color="var(--m-sea2)"/></radialGradient>
          <linearGradient id="mGloss" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/></linearGradient>
          <linearGradient id="mMineFill" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="rgb(var(--acc-rgb))" stop-opacity=".75"/><stop offset="1" stop-color="rgb(var(--acc2-rgb))" stop-opacity=".55"/></linearGradient>
          <filter id="mShadow" x="-10%" y="-10%" width="120%" height="130%"><feGaussianBlur stdDeviation="9"/></filter>
          <filter id="mGlow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="6"/></filter>
          <clipPath id="mClip"><path d="${MAP.iraq}"/></clipPath>
        </defs>
        <rect class="m-sea" x="-400" y="-400" width="${MAP.w + 800}" height="${MAP.h + 800}" fill="url(#mSeaG)"/>
        <path class="m-grat" d="${grat.join('')}"/>
        <g class="m-nb">${MAP.neighbors.map((n) => `<path d="${n.d}"/>`).join('')}</g>
        <g class="m-nbl">${MAP.neighbors.map((n) => `<text x="${n.label[0]}" y="${n.label[1]}">${en ? n.en : n.ar}</text>`).join('')}<text class="gulf" x="${gx.toFixed(1)}" y="${gy.toFixed(1)}">${L('الخليج العربي', 'Arabian Gulf')}</text></g>
        <path class="m-shadow" d="${MAP.iraq}" filter="url(#mShadow)"/>
        <path class="m-slab" d="${MAP.iraq}"/>
        <g class="m-govs">${MAP.govs.map((g) => {
          const c = center(g), dist = Math.hypot(c[0] - IC[0], c[1] - IC[1]);
          const lv = count[g.id] ? 1 + Math.round((count[g.id] / maxC) * 3) : 0;
          return `<path data-id="${g.id}" tabindex="0" role="button" aria-label="${esc(gname(g))}" class="m-gov r-${REGION[g.id]} c${lv}${g.id === myGov ? ' mine' : ''}" style="--d:${(dist / 520).toFixed(2)}s;transform-origin:${c[0].toFixed(0)}px ${c[1].toFixed(0)}px" d="${g.d}"/>`;
        }).join('')}</g>
        ${myGov ? `<path class="m-mine-glow" d="${G[myGov].d}" filter="url(#mGlow)"/>` : ''}
        <rect class="m-gloss" x="${IRAQ[0]}" y="${IRAQ[1]}" width="${IRAQ[2]}" height="${IRAQ[3]}" fill="url(#mGloss)" clip-path="url(#mClip)"/>
        <g class="m-hover" id="mHover"></g>
        <path class="m-border" d="${MAP.iraq}" pathLength="1"/>
        <path class="m-lake" d="${MAP.lakes}"/>
        <path class="m-riv" d="${MAP.rivers}"/>
        <path class="m-riv flow" d="${MAP.rivers}"/>
        <path class="m-can" d="${MAP.canals}"/>
        <g class="m-lbl">${MAP.govs.map((g) => `<text data-id="${g.id}" x="${g.label[0]}" y="${g.label[1]}">${gname(g)}</text>`).join('')}</g>
        <g class="m-clusters" id="mCl"></g>
        <g class="m-pins">${pins.map((p, i) => `<g class="m-pin${p === me ? ' me' : ''}" data-i="${i}" tabindex="0" role="button" aria-label="${esc(p.u.name)}" transform="translate(${p.x.toFixed(1)},${p.y.toFixed(1)})"><g class="m-ps">${p === me
          ? '<circle class="m-pulse" r="14"/><circle class="m-pulse d2" r="14"/><ellipse class="m-pshadow" rx="7" ry="2.4"/><path class="m-drop" d="M0,0C-6,-9 -11,-14 -11,-21A11,11 0 1 1 11,-21C11,-14 6,-9 0,0Z"/><circle class="m-dot" cy="-21" r="4.2"/>'
          : '<circle class="m-hit" r="13"/><circle class="m-halo" r="9"/><circle class="m-cd" r="5"/>'}<text class="m-pl" x="12" y="0">${esc(short(p.u))}</text></g></g>`).join('')}</g>
      </svg>
      <div class="map-tip" id="mTip" hidden></div>
      <div class="map-tag" id="mTag" hidden></div>
      <svg class="map-mini" id="mMini" viewBox="${IRAQ.join(' ')}" hidden aria-hidden="true"><path d="${MAP.iraq}"/>${myGov ? `<path class="mm-mine" d="${G[myGov].d}"/>` : ''}<rect id="mMiniR"/></svg>
      <div class="map-scale" aria-hidden="true">
        <svg class="map-compass" viewBox="-20 -20 40 40"><circle r="18"/><path class="n" d="M0,-15L4.5,0H-4.5Z"/><path class="s" d="M0,15L4.5,0H-4.5Z"/><text y="-6.5">N</text></svg>
        <div><i id="mBar"></i><span id="mKm"></span></div>
      </div>
      <div class="map-ctl">
        <button id="mIn" aria-label="${L('تكبير', 'Zoom in')}" title="${L('تكبير', 'Zoom in')}">+</button>
        <button id="mOut" aria-label="${L('تصغير', 'Zoom out')}" title="${L('تصغير', 'Zoom out')}">−</button>
        <button id="mHome" aria-label="${L('العراق كاملاً', 'Whole Iraq')}" title="${L('العراق كاملاً', 'Whole Iraq')}">⌂</button>
        <button id="mFull" aria-label="${L('ملء الشاشة', 'Full screen')}" title="${L('ملء الشاشة', 'Full screen')}">⛶</button>
      </div>
      <div class="map-hint" id="mHint">${L('استخدم إصبعين للتحريك والتكبير', 'Use two fingers to pan & zoom')}</div>
    </div>
    <div class="map-info" id="mInfo"></div>
    <div class="map-legend small">
      ${me ? `<span><i class="lg-me"></i>${L('جامعتك', 'Your university')}</span>` : ''}
      <span><i class="lg-cd"></i>${L('كلية طب أسنان', 'Dental college')}</span>
      <span><i class="lg-ramp"></i>${L('عدد الكليات', 'Number of colleges')}</span>
      <span><i class="lg-riv"></i>${L('دجلة والفرات', 'Tigris & Euphrates')}</span>
    </div>`;

  const $ = (s) => box.querySelector(s);
  const svg = $('#mSvg'), wrap = $('#mWrap'), tip = $('#mTip'), tag = $('#mTag'), info = $('#mInfo'), title = $('#mTitle');
  const hoverG = $('#mHover'), clG = $('#mCl'), mini = $('#mMini'), miniR = $('#mMiniR');
  const pinEls = [...svg.querySelectorAll('.m-pin')];
  const lblEls = Object.fromEntries([...svg.querySelectorAll('.m-lbl text')].map((t) => [t.dataset.id, t]));
  let vb = [...IRAQ], anim = 0, S = 1, clKey = '';

  $('#mStats').innerHTML = `<span>🏛️ ${pins.length} ${L('كلية', 'colleges')}</span><span>📍 ${rank.length} ${L('محافظة فيها كليات', 'governorates with colleges')}</span><span>🗺️ 18 ${L('محافظة', 'governorates')}</span>`;

  // ---------- الإطار ----------
  function fit(b, pad, minW = 0) {
    const [x, y, w, h] = b, cx = x + w / 2, cy = y + h / 2;
    let fw = Math.max(w * (1 + 2 * pad), minW), fh = h * (1 + 2 * pad);
    const r = wrap.clientWidth / Math.max(wrap.clientHeight, 1) || 1;
    if (fw / fh > r) fh = fw / r; else fw = fh * r;
    return [cx - fw / 2, cy - fh / 2, fw, fh];
  }
  const targetFor = (gid) => (gid ? fit(G[gid].box, 0.28, 150) : fit(IRAQ, 0.03));
  const clampVb = (v) => {
    const w = Math.min(Math.max(v[2], 40), IRAQ[2] * 1.8), h = w * (v[3] / v[2]);
    const cx = Math.min(Math.max(v[0] + v[2] / 2, IRAQ[0]), IRAQ[0] + IRAQ[2]);
    const cy = Math.min(Math.max(v[1] + v[3] / 2, IRAQ[1]), IRAQ[1] + IRAQ[3]);
    return [cx - w / 2, cy - h / 2, w, h];
  };

  function apply(v) {
    vb = v;
    svg.setAttribute('viewBox', v.map((n) => n.toFixed(2)).join(' '));
    S = v[2] / Math.max(wrap.clientWidth, 1);
    svg.style.setProperty('--s', S);
    const zoom = IRAQ[2] / v[2];
    svg.classList.toggle('near', zoom > 2.2);
    for (const el of pinEls) el.firstElementChild.setAttribute('transform', `scale(${S.toFixed(4)})`);
    cluster(); labels(); scaleBar(); minimap(zoom); placeTag();
  }
  function go(target, ms = 800) {
    cancelAnimationFrame(anim);
    tip.hidden = true; tip.dataset.id = ''; lift(null);
    const from = [...vb], t0 = performance.now();
    if (reduced) ms = 0;
    const step = (now) => {
      const k = ms ? Math.min(1, (now - t0) / ms) : 1, e = ease(k);
      apply(from.map((a, i) => a + (target[i] - a) * e));
      if (k < 1) anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
  }

  // ---------- تجميع الدبابيس المتقاربة ----------
  function cluster() {
    const R = 18 * S, groups = [];
    pins.forEach((p, i) => {
      if (p === me) return;
      const g = groups.find((c) => Math.hypot(c.x - p.x, c.y - p.y) < R);
      if (g) { g.m.push(i); g.x = (g.x * (g.m.length - 1) + p.x) / g.m.length; g.y = (g.y * (g.m.length - 1) + p.y) / g.m.length; }
      else groups.push({ x: p.x, y: p.y, m: [i] });
    });
    const multi = groups.filter((g) => g.m.length > 1);
    const key = multi.map((g) => g.m.join(',')).join('|');
    const hidden = new Set(multi.flatMap((g) => g.m));
    pinEls.forEach((el, i) => el.classList.toggle('gone', hidden.has(i)));
    if (key !== clKey) {
      clKey = key;
      clG.innerHTML = multi.map((g, k) => `<g class="m-cl" data-k="${k}" tabindex="0" role="button" aria-label="${g.m.length}"><g class="m-cs"><circle class="m-clr" r="15"/><circle class="m-clc" r="11"/><text>${g.m.length}</text></g></g>`).join('');
      clG._groups = multi;
    }
    [...clG.children].forEach((el, k) => {
      const g = clG._groups[k], gg = multi[k] || g;
      el.setAttribute('transform', `translate(${gg.x.toFixed(1)},${gg.y.toFixed(1)})`);
      el.firstElementChild.setAttribute('transform', `scale(${S.toFixed(4)})`);
    });
    clG._groups = multi;
  }

  // ---------- الأسماء: تُزاح تحت الدبوس إن تداخلت ----------
  function labels() {
    for (const g of MAP.govs) {
      const t = lblEls[g.id]; let dy = 0;
      if (pins.some((p) => Math.hypot(p.x - g.label[0], p.y - g.label[1]) < 14 * S)) dy = 15 * S;
      t.setAttribute('y', (g.label[1] + dy).toFixed(2));
    }
  }

  // ---------- مقياس الرسم ----------
  function scaleBar() {
    const kmPerPx = S * KM, target = kmPerPx * 80;
    const nice = [5, 10, 20, 25, 50, 100, 200, 250, 500].find((n) => n >= target * 0.6) || 500;
    $('#mBar').style.width = `${(nice / kmPerPx).toFixed(0)}px`;
    $('#mKm').textContent = `${nice} ${L('كم', 'km')}`;
  }

  // ---------- الخارطة المصغّرة ----------
  function minimap(zoom) {
    const show = zoom > 1.6;
    mini.hidden = !show;
    if (show) { miniR.setAttribute('x', vb[0]); miniR.setAttribute('y', vb[1]); miniR.setAttribute('width', vb[2]); miniR.setAttribute('height', vb[3]); }
  }

  // ---------- بطاقة "جامعتك" ----------
  function placeTag() {
    if (!me) return;
    const W = wrap.clientWidth, H = wrap.clientHeight;
    const x = ((me.x - vb[0]) / vb[2]) * W, y = ((me.y - vb[1]) / vb[3]) * H;
    const ok = x > 40 && x < W - 40 && y > 60 && y < H;
    tag.hidden = !ok;
    if (ok) { tag.style.left = `${x}px`; tag.style.top = `${y - 44}px`; }
    lblEls[myGov]?.classList.toggle('hide', ok);
  }
  if (me) tag.innerHTML = `<b>${L('جامعتك', 'Your university')}</b><span>${esc(me.u.city || gname(G[myGov]))}</span>`;

  // ---------- تمييز المحافظة (رفع ثلاثي الأبعاد) ----------
  function lift(gid, cls = 'hov') {
    hoverG.querySelectorAll('.' + cls).forEach((n) => n.remove());
    if (!gid) return;
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', G[gid].d); p.setAttribute('class', `m-lift ${cls}${gid === myGov ? ' mine' : ''}`);
    hoverG.appendChild(p);
  }

  // ---------- المعلومات ----------
  function showGov(gid) {
    sel = gid;
    lift(gid && gid !== myGov ? gid : null, 'sel');
    if (!gid) return showIraq();
    const g = G[gid], list = inGov(gid), cap = CAP[gid];
    info.innerHTML = `
      <div class="mi-head"><b>${gname(g)}</b>${gid === myGov ? `<span class="badge acc">${L('محافظتك', 'Your governorate')}</span>` : ''}</div>
      <div class="mi-facts">
        <div><small>${L('المركز', 'Capital')}</small><b>${cap ? (en ? cap[1] : cap[0]) : '—'}</b></div>
        <div><small>${L('كليات طب الأسنان', 'Dental colleges')}</small><b>${list.length}</b></div>
        <div><small>${L('البعد عن بغداد', 'From Baghdad')}</small><b>${gid === 'IQ-BG' ? L('العاصمة', 'Capital') : `${km(CAPITALS[gid], CAPITALS['IQ-BG'])} ${L('كم', 'km')}`}</b></div>
      </div>
      ${list.length ? `<div class="mi-list">${list.map((p) => `<button class="mi-uni${p === me ? ' me' : ''}" data-i="${pins.indexOf(p)}">${p === me ? '📍' : '🏛️'} ${esc(p.u.name)}</button>`).join('')}</div>`
        : `<p class="small muted" style="margin:6px 0 0">${L('لا توجد كلية طب أسنان مسجلة في هذه المحافظة بعد.', 'No dental college registered in this governorate yet.')}</p>`}`;
    info.querySelectorAll('.mi-uni').forEach((b) => (b.onclick = () => flyPin(+b.dataset.i)));
    info.style.animation = 'none'; void info.offsetWidth; info.style.animation = '';
  }
  function showIraq(all = false) {
    const list = all ? rank : rank.slice(0, 6);
    info.innerHTML = `
      <div class="mi-head"><b>${L('المحافظات حسب عدد الكليات', 'Governorates by number of colleges')}</b></div>
      ${rank.length ? `<div class="mi-bars">${list.map((g) => `<button class="mi-bar" data-g="${g.id}"><span>${gname(g)}</span><i style="--w:${(count[g.id] / maxC) * 100}%"></i><b>${count[g.id]}</b></button>`).join('')}</div>${rank.length > 6 ? `<button class="btn ghost sm mi-more">${all ? L('عرض أقل', 'Show less') : L(`عرض الكل (${rank.length})`, `Show all (${rank.length})`)}</button>` : ''}`
        : `<p class="small muted">${L('لم تُسجَّل كليات بعد.', 'No colleges registered yet.')}</p>`}`;
    info.querySelector('.mi-more')?.addEventListener('click', () => showIraq(!all));
    info.querySelectorAll('.mi-bar').forEach((b) => (b.onclick = () => setFocus(b.dataset.g)));
  }
  function flyPin(i) {
    const p = pins[i]; if (!p) return;
    if (focus !== p.at.gov) setFocus(p.at.gov);
    else { const el = pinEls[i]; el.classList.remove('flash'); void el.getBBox(); el.classList.add('flash'); }
    setTimeout(() => { const el = pinEls[i]; el.classList.remove('flash'); void el.getBBox(); el.classList.add('flash'); }, reduced ? 0 : 820);
  }
  function setTitle() {
    title.textContent = focus ? gname(G[focus]) : L('جمهورية العراق', 'Republic of Iraq');
    box.querySelectorAll('#mSeg button').forEach((b) => b.classList.toggle('on', (b.dataset.v === 'gov' && focus === myGov) || (b.dataset.v === 'iraq' && !focus)));
  }
  function setFocus(gid, save) {
    focus = gid || null;
    if (save) { try { localStorage.setItem(LS, focus ? 'gov' : 'iraq'); } catch { /* */ } }
    svg.classList.toggle('zoomed', !!focus);
    svg.querySelectorAll('.m-gov').forEach((p) => p.classList.toggle('dim', !!focus && p.dataset.id !== focus));
    go(targetFor(focus)); setTitle(); showGov(focus);
  }

  // ---------- التلميح عند المرور ----------
  function showTip(gid, e) {
    if (!gid) { tip.hidden = true; lift(null); return; }
    const g = G[gid], c = count[gid];
    tip.innerHTML = `<b>${gname(g)}</b><span>${c ? `🏛️ ${c} ${L(c === 1 ? 'كلية' : 'كليات', c === 1 ? 'college' : 'colleges')}` : L('لا كليات مسجلة', 'No colleges yet')}</span>`;
    const r = wrap.getBoundingClientRect();
    tip.style.left = `${e.clientX - r.left}px`; tip.style.top = `${e.clientY - r.top - 14}px`;
    tip.hidden = false;
    if (tip.dataset.id !== gid) { tip.dataset.id = gid; lift(gid === sel ? null : gid); }
  }

  // ---------- التفاعل ----------
  box.querySelectorAll('#mSeg button').forEach((b) => (b.onclick = () => setFocus(b.dataset.v === 'gov' ? myGov : null, true)));
  let drag = null, pinch = null, lastTap = 0;
  const toSvg = (cx, cy) => { const r = svg.getBoundingClientRect(); return [vb[0] + ((cx - r.left) / r.width) * vb[2], vb[1] + ((cy - r.top) / r.height) * vb[3]]; };

  function activate(target) {
    const cl = target.closest('.m-cl');
    if (cl) { const g = clG._groups[+cl.dataset.k]; if (g) { const xs = g.m.map((i) => pins[i].x), ys = g.m.map((i) => pins[i].y); const b = [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
      let md = 1e9; g.m.forEach((i) => g.m.forEach((j) => { if (i < j) md = Math.min(md, Math.hypot(pins[i].x - pins[j].x, pins[i].y - pins[j].y)); }));
      const t = fit(b, 0.6, 30), maxW = (wrap.clientWidth * md) / 30;
      go(t[2] > maxW ? fit([t[0] + t[2] / 2, t[1] + t[3] / 2, 0, 0], 0, maxW) : t); } return true; }
    const pin = target.closest('.m-pin');
    if (pin) { const p = pins[+pin.dataset.i]; if (focus !== p.at.gov) setFocus(p.at.gov); else showGov(p.at.gov); pin.classList.remove('flash'); void pin.getBBox(); pin.classList.add('flash'); return true; }
    const gp = target.closest('.m-gov');
    if (gp) { const id = gp.dataset.id; if (focus === id) showGov(id); else setFocus(id); return true; }
    return false;
  }
  svg.addEventListener('click', (e) => {
    if (drag?.moved || pinch) return;
    const now = performance.now();
    if (now - lastTap < 300 && !e.target.closest('.m-pin,.m-cl')) { const [x, y] = toSvg(e.clientX, e.clientY); zoomBy(0.55, x, y); lastTap = 0; return; }
    lastTap = now;
    activate(e.target);
  });
  svg.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { if (activate(e.target)) e.preventDefault(); }
    if (e.key === 'Escape') setFocus(null);
  });
  svg.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || drag?.moved) return;
    const gp = e.target.closest('.m-gov');
    showTip(gp && !e.target.closest('.m-pin') ? gp.dataset.id : null, e);
  });
  svg.addEventListener('pointerleave', () => { tip.hidden = true; tip.dataset.id = ''; lift(null); });

  function zoomBy(f, cx, cy) {
    const [x, y, w, h] = vb;
    cx ??= x + w / 2; cy ??= y + h / 2;
    const nw = Math.min(Math.max(w * f, 40), IRAQ[2] * 1.8), nh = nw * (h / w);
    go(clampVb([cx - (cx - x) * (nw / w), cy - (cy - y) * (nh / h), nw, nh]), 320);
  }
  $('#mIn').onclick = () => zoomBy(0.65);
  $('#mOut').onclick = () => zoomBy(1 / 0.65);
  $('#mHome').onclick = () => setFocus(null);

  // ملء الشاشة (فئة CSS — تعمل على iOS أيضاً)
  let full = false;
  const onKey = (e) => { if (e.key === 'Escape' && full) toggleFull(); };
  function toggleFull() {
    full = !full;
    box.classList.toggle('map-full', full);
    document.documentElement.classList.toggle('map-lock', full);
    $('#mFull').textContent = full ? '✕' : '⛶';
    requestAnimationFrame(() => apply(clampVb(fit([vb[0], vb[1], vb[2], vb[3]], 0))));
  }
  $('#mFull').onclick = toggleFull;
  addEventListener('keydown', onKey);

  // سحب بالماوس، أو بإصبع واحد في ملء الشاشة
  svg.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' && !full) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, vb: [...vb], id: e.pointerId, moved: false };
  });
  svg.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId || pinch) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 5) { drag.moved = true; try { svg.setPointerCapture(drag.id); } catch { /* */ } tip.hidden = true; }
    if (!drag.moved) return;
    const s = drag.vb[2] / wrap.clientWidth;
    cancelAnimationFrame(anim); apply(clampVb([drag.vb[0] - dx * s, drag.vb[1] - dy * s, drag.vb[2], drag.vb[3]]));
  });
  const endDrag = () => { setTimeout(() => { drag = null; }, 0); };
  svg.addEventListener('pointerup', endDrag); svg.addEventListener('pointercancel', endDrag);
  svg.addEventListener('wheel', (e) => {
    e.preventDefault();
    const [x, y] = toSvg(e.clientX, e.clientY);
    const [vx, vy, w, h] = vb, f = Math.exp(e.deltaY * 0.0022);
    const nw = Math.min(Math.max(w * f, 40), IRAQ[2] * 1.8), nh = nw * (h / w);
    cancelAnimationFrame(anim); apply(clampVb([x - (x - vx) * (nw / w), y - (y - vy) * (nh / h), nw, nh]));
  }, { passive: false });

  // إصبعان: تحريك وتكبير (إصبع واحد يبقى لتمرير الصفحة خارج ملء الشاشة)
  const mid = (t) => [(t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2];
  const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  let hintT = 0;
  svg.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) { e.preventDefault(); const m = mid(e.touches); pinch = { m, d: dist(e.touches), vb: [...vb], p: toSvg(...m) }; drag = null; cancelAnimationFrame(anim); }
  }, { passive: false });
  svg.addEventListener('touchmove', (e) => {
    if (e.touches.length === 2 && pinch) {
      e.preventDefault();
      const m = mid(e.touches), f = pinch.d / Math.max(dist(e.touches), 1);
      const [x, y, w, h] = pinch.vb, nw = Math.min(Math.max(w * f, 40), IRAQ[2] * 1.8), nh = nw * (h / w);
      const r = svg.getBoundingClientRect();
      const nx = pinch.p[0] - ((m[0] - r.left) / r.width) * nw, ny = pinch.p[1] - ((m[1] - r.top) / r.height) * nh;
      apply(clampVb([nx, ny, nw, nh])); void x; void y;
    } else if (e.touches.length === 1 && !full && (IRAQ[2] / vb[2]) > 1.05) {
      const h = $('#mHint'); h.classList.add('on'); clearTimeout(hintT); hintT = setTimeout(() => h.classList.remove('on'), 1400);
    }
  }, { passive: false });
  svg.addEventListener('touchend', (e) => { if (e.touches.length < 2 && pinch) setTimeout(() => { pinch = null; }, 60); });

  // ---------- البحث ----------
  const items = [
    ...MAP.govs.map((g) => ({ t: gname(g), s: L('محافظة', 'Governorate'), ic: '🗺️', go: () => setFocus(g.id) })),
    ...pins.map((p, i) => ({ t: p.u.name, s: gname(G[p.at.gov]), ic: p === me ? '📍' : '🏛️', go: () => flyPin(i) })),
  ];
  const norm = (s) => String(s).toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/^ال/, '');
  const q = $('#mQ'), sug = $('#mSug');
  let hits = [], hi = 0;
  const drawSug = () => {
    sug.hidden = !hits.length;
    sug.innerHTML = hits.map((h, k) => `<button class="${k === hi ? 'on' : ''}" data-k="${k}"><span>${h.ic}</span><b>${esc(h.t)}</b><small>${esc(h.s)}</small></button>`).join('');
    sug.querySelectorAll('button').forEach((b) => (b.onmousedown = (e) => { e.preventDefault(); pick(+b.dataset.k); }));
  };
  const pick = (k) => { const h = hits[k]; if (!h) return; h.go(); q.value = ''; hits = []; drawSug(); q.blur(); wrap.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' }); };
  q.addEventListener('input', () => {
    const v = norm(q.value.trim()); hi = 0;
    hits = v ? items.filter((it) => norm(it.t).includes(v) || it.t.toLowerCase().includes(q.value.trim().toLowerCase())).slice(0, 7) : [];
    drawSug();
  });
  q.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { hi = Math.min(hi + 1, hits.length - 1); drawSug(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { hi = Math.max(hi - 1, 0); drawSug(); e.preventDefault(); }
    else if (e.key === 'Enter') { pick(hi); e.preventDefault(); }
    else if (e.key === 'Escape') { hits = []; drawSug(); }
  });
  q.addEventListener('blur', () => setTimeout(() => { hits = []; drawSug(); }, 120));

  // ---------- البدء ----------
  const ro = new ResizeObserver(() => { cancelAnimationFrame(anim); apply(targetFor(focus)); });
  ro.observe(wrap);
  apply(fit(IRAQ, 0.03));
  setTitle(); showGov(null);
  if (focus) {
    svg.querySelectorAll('.m-gov').forEach((p) => p.classList.toggle('dim', p.dataset.id !== focus));
    setTimeout(() => { svg.classList.add('zoomed'); go(targetFor(focus), 1300); showGov(focus); }, reduced ? 0 : 1300);
  }
  setTimeout(() => wrap.classList.remove('intro'), 2600);

  return {
    destroy() {
      ro.disconnect(); cancelAnimationFrame(anim); removeEventListener('keydown', onKey);
      document.documentElement.classList.remove('map-lock');
    },
  };
}
