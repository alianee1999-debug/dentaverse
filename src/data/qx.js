// =====================================================================
//  بنك الأسئلة الموسّع (يُحمَّل عند الحاجة حسب القسم)
//  كل مرض: [المستوى, نسخة عربية, نسخة إنكليزية]
//  المستوى: 1 سهل، 2 متوسط، 3 صعب (مستوى البورد)
//  النسخة بطول 7 = حالة سريرية [الحالة, السؤال, الصحيح, خطأ1, خطأ2, خطأ3, الشرح]
//  النسخة بطول 6 = MCQ        [السؤال, الصحيح, خطأ1, خطأ2, خطأ3, الشرح]
// =====================================================================
const FILES = {
  perio: () => import('./qx_perio.js'),
  implant: () => import('./qx_implant.js'),
  pulp: () => import('./qx_pulp.js'),
  caries: () => import('./qx_caries.js'),
  trauma: () => import('./qx_trauma.js'),
  infect: () => import('./qx_infect.js'),
  cyst: () => import('./qx_cyst.js'),
  tumor: () => import('./qx_tumor.js'),
  bone: () => import('./qx_bone.js'),
  saliva: () => import('./qx_saliva.js'),
  tmj: () => import('./qx_tmj.js'),
  dev: () => import('./qx_dev.js'),
  mucosa: () => import('./qx_mucosa.js'),
};
export const QX = {};
const done = new Map();
export const QX_CATS = Object.keys(FILES);
export function loadQX(cats) {
  return Promise.all(cats.filter((c) => FILES[c]).map((c) => {
    if (!done.has(c)) done.set(c, FILES[c]().then((m) => { Object.assign(QX, m.default); }).catch((e) => { done.delete(c); console.warn('qx', c, e); }));
    return done.get(c);
  }));
}
export const loadAllQX = () => loadQX(QX_CATS);
