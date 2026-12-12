// محتوى سريري إنجليزي — يُحمَّل فقط عند اختيار الإنجليزية (لا يثقل التطبيق على المستخدم العربي)
import { DISEASES } from '../data/diseases.js';

export const enOn = () => { try { return JSON.parse(localStorage.getItem('dv_prefs') || '{}').lang === 'en'; } catch { return false; } };
export const EN_QB = {};
let loading = null;

export function loadEnContent() {
  if (!loading) {
    loading = Promise.all([import('./dz_en1.js'), import('./dz_en2.js'), import('./qb_en1.js'), import('./qb_en2.js')])
      .then(([a, b, c, d]) => {
        const dz = { ...a.DZ_EN1, ...b.DZ_EN2 };
        for (const x of DISEASES) { const e = dz[x.id]; if (e) x.en_ = { def: e[0], cause: e[1], signs: e[2], dx: e[3], tx: e[4] }; }
        Object.assign(EN_QB, c.QB_EN1, d.QB_EN2);
      })
      .catch((e) => { loading = null; throw e; });
  }
  return loading;
}

// نص المرض باللغة الحالية: T(d, 'name' | 'def' | 'cause' | 'signs' | 'dx' | 'tx')
export function T(d, k) {
  if (k === 'name') return enOn() ? d.en : d.ar;
  return enOn() && d.en_ ? d.en_[k] : d[k];
}
