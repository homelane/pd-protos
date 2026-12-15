import { now } from './clock';
// Back-schedules a home from the keys date. Shared by the server (static copy)
// and the islands. Durations come in as public facts; nothing here is a price.

export type TimelineFacts = {
  designDays: number; // booking to design sign-off, keys already in hand
  afterKeysDays: number; // design steps that need the keys
  buildDays: number; // sign-off to installation done (Type A)
  handoverDays: number; // installation done to handover
};

export type KeysWhen = 'have' | '1-3' | '3-6' | '6+';

export const KEYS_OPTIONS: { id: KeysWhen; label: string }[] = [
  { id: 'have', label: 'I have them' },
  { id: '1-3', label: 'In 1 to 3 months' },
  { id: '3-6', label: 'In 3 to 6 months' },
  { id: '6+', label: 'Later than that' },
];

const DAY = 86_400_000;

/** Middle of each window, in days from today. */
const KEYS_IN: Record<KeysWhen, number> = { have: 0, '1-3': 60, '3-6': 135, '6+': 210 };

export type Plan = {
  keys: Date;
  startDesignBy: Date;
  signOff: Date;
  installed: Date;
  handover: Date;
  weeksFromKeys: number;
  designBeforeKeys: boolean;
};

export function plan(when: KeysWhen, f: TimelineFacts, today = now()): Plan {
  const keys = new Date(today.getTime() + KEYS_IN[when] * DAY);
  // Design work that does not need the keys can happen before them.
  const preKeys = Math.max(0, f.designDays - f.afterKeysDays);
  const designBeforeKeys = when !== 'have';
  const signOff = designBeforeKeys
    ? new Date(keys.getTime() + f.afterKeysDays * DAY)
    : new Date(today.getTime() + f.designDays * DAY);
  const startDesignBy = designBeforeKeys ? new Date(keys.getTime() - preKeys * DAY) : today;
  const installed = new Date(signOff.getTime() + f.buildDays * DAY);
  const handover = new Date(installed.getTime() + f.handoverDays * DAY);
  const weeksFromKeys = Math.round((handover.getTime() - keys.getTime()) / DAY / 7);
  return { keys, startDesignBy, signOff, installed, handover, weeksFromKeys, designBeforeKeys };
}

export const monthYear = (d: Date) => d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
export const dayMonth = (d: Date) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long' });
