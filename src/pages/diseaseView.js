// يختار عرض المرض: نصي سريع، أو ثلاثي الأبعاد (يحمّل Three.js فقط عند الحاجة)
import { byId } from '../data/diseases.js';
export async function render(el, ctx) {
  const d = byId(ctx.params[0]);
  const m = d && d.no3d ? await import('./diseaseText.js') : await import('./disease.js');
  return m.render(el, ctx);
}
