// يختار عرض المرض: مشهد إقليمي (فك/مخاطية/غدد/مفصل)، أو سن واحدة، أو نصي عند تعذر WebGL
import { byId } from '../data/diseases.js';

const webgl = (() => {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
})();

export async function render(el, ctx) {
  const d = byId(ctx.params[0]);
  let m;
  if (!webgl) m = await import('./diseaseText.js');
  else if (d && d.no3d) {
    const { SCENES } = await import('../data/scenes.js');
    m = SCENES[d.id] ? await import('./diseaseRegional.js') : await import('./diseaseText.js');
  } else m = await import('./disease.js');
  return m.render(el, ctx);
}
