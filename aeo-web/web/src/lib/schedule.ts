import { BRAND } from '../brand';
// Move-in planner: works a home back from the move-in date, or forward from
// today when there is no date. Durations arrive as public facts; no prices.

export type Durations = {
  visitLead: number; // studio visit before booking
  design: number; // booking to design sign-off, keys in hand
  afterKeys: number; // design steps that need the keys
  build: number; // sign-off to installation done (most items)
  buildB: number; // with loose furniture or painted doors
  civil: number; // extra for wall or plumbing changes
  handover: number; // installation done to handover
  buffer: number; // handover to move-in
  measureAfter?: number; // booking to site measurement
  payDesign?: number; // booking to the second payment
  dispatchAfter?: number; // sign-off to dispatch
  siteReadyBefore?: number; // home ready, days before dispatch
};

export type PlanInput = {
  today: Date;
  moveIn: Date | null;
  keys: Date | null; // null: already have them
  civil: boolean;
  loose: boolean;
};

export type Step = { id: 'visit' | 'book' | 'keys' | 'signoff' | 'installed' | 'handover' | 'movein'; date: Date; label: string; detail: string };

export type PlanResult = {
  status: 'comfortable' | 'tight' | 'late' | 'open';
  slackDays: number | null;
  earliestMoveIn: Date;
  reason: 'keys' | 'time' | null;
  steps: Step[];
  totalWeeks: number; // first studio visit to move-in, in this plan
  marks: { book: Date; measure: Date; designPay: Date; signOff: Date; dispatch: Date; siteReady: Date };
};

const DAY = 86_400_000;
const add = (d: Date, n: number) => new Date(d.getTime() + n * DAY);
const days = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / DAY);
const noon = (d: Date) => { const x = new Date(d); x.setHours(12, 0, 0, 0); return x; };

export function parseDate(s: string | null | undefined): Date | null {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}
export const isoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function schedule(input: PlanInput, f: Durations): PlanResult {
  const today = noon(input.today);
  const keys = input.keys ? noon(input.keys) : null;
  const build = (input.loose ? f.buildB : f.build) + (input.civil ? f.civil : 0);

  // Earliest: visit this week, book a week later, design as fast as the keys allow.
  const earliestBook = add(today, f.visitLead);
  const signOffFromDesign = add(earliestBook, f.design);
  const signOffFromKeys = keys ? add(keys, f.afterKeys) : signOffFromDesign;
  const earliestSignOff = signOffFromKeys > signOffFromDesign ? signOffFromKeys : signOffFromDesign;
  const earliestMoveIn = add(earliestSignOff, build + f.handover + f.buffer);
  const reason: PlanResult['reason'] = keys && signOffFromKeys > signOffFromDesign ? 'keys' : 'time';

  const target = input.moveIn ? noon(input.moveIn) : null;
  const slackDays = target ? days(earliestMoveIn, target) : null;
  const late = target !== null && slackDays! < 0;

  // Dates to show: worked back from their date when it can be met; else the earliest plan.
  let moveIn: Date, handover: Date, installed: Date, signOff: Date, book: Date, visit: Date;
  if (target && !late) {
    moveIn = target;
    handover = add(moveIn, -f.buffer);
    installed = add(handover, -f.handover);
    signOff = add(installed, -build);
    book = add(signOff, -f.design);
    visit = add(book, -f.visitLead);
  } else {
    // Earliest plan, timed so design is ready when the keys arrive (no booking months early).
    signOff = earliestSignOff;
    book = add(signOff, -f.design);
    visit = add(book, -f.visitLead);
    installed = add(signOff, build);
    handover = add(installed, f.handover);
    moveIn = add(handover, f.buffer);
  }
  const keysNeeded = add(signOff, -f.afterKeys);

  // DesignCafe's steps and words, from designcafe.com/how-it-works
  const DC = BRAND.id === 'designcafe';
  const steps: Step[] = [
    { id: 'visit', date: visit < today ? today : visit, label: DC ? 'Meet a designer' : 'Visit an Experience Centre', detail: DC ? 'At an Experience Centre or on a video call: your needs, dreams and budget.' : 'See and touch the finishes, meet a designer and settle the direction for your home.' },
    { id: 'book', date: book, label: DC ? 'Book with DesignCafe' : 'Book your order', detail: DC ? 'Our team measures and assesses your home, and you work on the design with your designer.' : `Your ${BRAND.person} starts on layouts and 3D. This part needs only your floor plan.` },
    { id: 'keys', date: keys && keys > keysNeeded ? keys : keysNeeded, label: keys ? 'Keys in hand' : 'Keys needed by', detail: 'Measuring, masking and the final drawings happen at the home.' },
    { id: 'signoff', date: signOff, label: DC ? 'Sign off on the designs' : 'Sign off the design', detail: DC ? 'After seeing them in 3D. Production begins at our factory.' : 'Production starts in our factory.' },
    { id: 'installed', date: installed, label: DC ? 'Ready to ship' : 'Installation done', detail: DC ? (input.civil ? 'Wall or plumbing changes add time; your designer gives you those dates.' : 'Made at our factory, after 51 quality checks.') : input.civil ? 'Includes time for wall or plumbing changes.' : 'Most items are made and installed within this window, as written in the quote terms.' },
    { id: 'handover', date: handover, label: 'Handover', detail: 'Final checks, small fixes closed, keys to your finished home.' },
    { id: 'movein', date: moveIn, label: 'Move in', detail: DC && f.buffer === 0 ? 'Our team brings your home to life in 15 days. Then move in and start living in it.' : `About ${Math.max(1, Math.round(f.buffer / 7))} week${Math.round(f.buffer / 7) > 1 ? 's' : ''} to clean, settle and move.` },
  ];
  if (!keys) steps.splice(2, 1); // keys already in hand: measuring starts straight after booking
  // DesignCafe moves you in when installation ends: one step, not two on the same day
  if (DC && f.buffer === 0) steps.splice(steps.findIndex((s) => s.id === 'handover'), 1);
  steps.sort((x, y) => x.date.getTime() - y.date.getTime());

  const status: PlanResult['status'] = !target ? 'open' : late ? 'late' : slackDays! < 14 ? 'tight' : 'comfortable';
  const totalWeeks = Math.round(days(steps[0].date, moveIn) / 7);
  // Payment and readiness dates, from the OMS template's step durations.
  const measureByBooking = add(book, f.measureAfter ?? 6);
  const measure = keys && keys > measureByBooking ? keys : measureByBooking;
  const designPay = add(book, Math.min(f.payDesign ?? 21, Math.max(1, days(book, signOff) - 1)));
  const dispatch = add(signOff, f.dispatchAfter ?? 22);
  const siteReady = add(dispatch, -(f.siteReadyBefore ?? 7));
  return { status, slackDays, earliestMoveIn, reason: late ? reason : null, steps, totalWeeks, marks: { book, measure, designPay, signOff, dispatch, siteReady } };
}

export function longDate(d: Date) {
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

/** Calendar file for the plan. Built in the browser; nothing is sent anywhere. */
export type CalEvent = { id: string; date: Date; label: string; detail: string };

export function ics(steps: CalEvent[], studio: string) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const esc = (t: string) => t.replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1');
  const ev = (s: CalEvent) => {
    const d = isoDate(s.date).replace(/-/g, '');
    const end = isoDate(add(s.date, 1)).replace(/-/g, '');
    const where = s.id === 'visit' ? `\r\nLOCATION:${esc(studio)}` : '';
    return `BEGIN:VEVENT\r\nUID:${s.id}-${d}@${BRAND.id}-plan\r\nDTSTAMP:${stamp}\r\nDTSTART;VALUE=DATE:${d}\r\nDTEND;VALUE=DATE:${end}\r\nSUMMARY:${BRAND.name}: ${esc(s.label)}\r\nDESCRIPTION:${esc(s.detail)}${where}\r\nEND:VEVENT`;
  };
  return `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//${BRAND.name}//Move-in plan//EN\r\n${steps.map(ev).join('\r\n')}\r\nEND:VCALENDAR\r\n`;
}
