// Dates are day numbers (days since 1970-01-01, UTC) inside the scheduler and ISO strings at the edges.
// Two calendars: 'cal' counts every day; 'site' skips Sundays (site work runs Mon-Sat).

const MS_DAY = 86400000;

export const toDay = (iso) => {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / MS_DAY);
};
export const toIso = (day) => new Date(day * MS_DAY).toISOString().slice(0, 10);
export const weekday = (day) => new Date(day * MS_DAY).getUTCDay(); // 0 = Sunday

export const isWorkDay = (day, cal) => cal !== 'site' || weekday(day) !== 0;

export function snapForward(day, cal) {
  let d = day;
  while (!isWorkDay(d, cal)) d++;
  return d;
}
export function snapBack(day, cal) {
  let d = day;
  while (!isWorkDay(d, cal)) d--;
  return d;
}

// The day `n` days of calendar `cal` after `day`. n = 0 keeps the day (moved to a work day if needed).
export function add(day, n, cal) {
  if (cal !== 'site') return day + Math.ceil(n);
  let d = snapForward(day, cal);
  let left = Math.ceil(n);
  while (left > 0) { d++; if (isWorkDay(d, cal)) left--; }
  return d;
}
export function sub(day, n, cal) {
  if (cal !== 'site') return day - Math.ceil(n);
  let d = snapBack(day, cal);
  let left = Math.ceil(n);
  while (left > 0) { d--; if (isWorkDay(d, cal)) left--; }
  return d;
}

// Local date of the machine running the server (IST for HomeLane), not UTC.
export const todayIso = () => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
};
