// The home profile in the browser (no React here, so page tracking stays tiny): kept on this device (localStorage) so answers
// carry across pages and visits, shared live between every island on a page.
// "Clear my answers" wipes it. Nothing leaves the device until the phone step.
import { emptyProfile, type Profile } from './engine';

export const KEY = 'hl-home-v1';
export const EVENT = 'hl:profile';

const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function loadProfile(): Profile {
  if (typeof window === 'undefined') return emptyProfile();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as Profile;
      if (p && p.v === 1) return { ...emptyProfile(p.vid), ...p, seen: { ...emptyProfile().seen, ...p.seen }, answers: { ...p.answers } };
    }
  } catch {}
  return emptyProfile(newId());
}

export function saveProfile(p: Profile) {
  if (typeof window === 'undefined') return;
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {}
  window.dispatchEvent(new CustomEvent(EVENT, { detail: p }));
}

/** Change the profile and tell every island on the page. */
export function updateProfile(fn: (p: Profile) => void): Profile {
  const p = loadProfile();
  fn(p);
  saveProfile(p);
  return p;
}

export function setAnswers(a: Partial<Profile['answers']>) {
  return updateProfile((p) => { p.answers = { ...p.answers, ...a }; });
}

export function markSeen(k: 'estimate' | 'reminders' | 'visit' | 'phone') {
  return updateProfile((p) => { p.seen[k] = true; });
}

export function clearProfile() {
  if (typeof window === 'undefined') return;
  try { localStorage.removeItem(KEY); } catch {}
  saveProfile(emptyProfile(newId()));
}

export function hasAnswers(p: Profile) {
  return Object.keys(p.answers).length > 0 || p.seen.phone;
}
