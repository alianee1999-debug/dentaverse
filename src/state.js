import { sb } from './supabase.js';

export const state = { session: null, profile: null };

export async function loadSession() {
  if (!sb) return;
  const { data } = await sb.auth.getSession();
  state.session = data.session;
  if (state.session) await loadProfile();
}

export async function loadProfile() {
  if (!sb || !state.session) { state.profile = null; return null; }
  const { data } = await sb.from('profiles').select('*').eq('id', state.session.user.id).maybeSingle();
  state.profile = data;
  return data;
}

export const isLogged  = () => !!state.session;
export const role      = () => state.profile?.role || 'guest';
export const isActive  = () => state.profile?.status === 'active';
export const isTeacher = () => isActive() && ['teacher', 'admin'].includes(role());
export const isAdmin   = () => isActive() && role() === 'admin';

export async function addXP(n) {
  if (!sb || !state.session) return;
  const { data } = await sb.rpc('add_xp', { amount: n });
  if (typeof data === 'number' && state.profile) state.profile.xp = data;
}

export function level(xp = 0) {
  const lvl = Math.floor(Math.sqrt(xp / 50)) + 1;
  const cur = 50 * (lvl - 1) ** 2, next = 50 * lvl ** 2;
  const titles = ['طالب مبتدئ', 'مستكشف الفم', 'صائد التسوس', 'خبير اللثة', 'جرّاح المستقبل', 'أستاذ الابتسامة', 'أسطورة DentaVerse'];
  return { lvl, pct: Math.round(((xp - cur) / (next - cur)) * 100), next, title: titles[Math.min(lvl - 1, titles.length - 1)] };
}
