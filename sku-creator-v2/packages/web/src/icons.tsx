// V2's icons (PD, 8 Nov 2026: "add more UX components, like icons and all, to each of the names"): a small set of line
// icons on a 24 grid, drawn here (no icon font, no CDN), one for each screen, section and tile.
import type { CSSProperties } from 'react';

type Shape = { d?: string; c?: [number, number, number]; r?: [number, number, number, number, number] };
const I: Record<string, Shape[]> = {
  home: [{ d: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z' }],
  catalogue: [{ d: 'M5 8h14l-1.2 12.2a1 1 0 0 1-1 .8H7.2a1 1 0 0 1-1-.8z' }, { d: 'M9 8V6.5a3 3 0 0 1 6 0V8' }],
  platform: [{ r: [3, 3, 7, 7, 1.5] }, { r: [14, 3, 7, 7, 1.5] }, { r: [3, 14, 7, 7, 1.5] }, { r: [14, 14, 7, 7, 1.5] }],
  items: [{ d: 'M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z' }, { d: 'M3 7.5 12 12l9-4.5M12 12v9' }],
  configure: [{ d: 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1' }, { c: [15, 6, 2] }, { c: [9, 12, 2] }, { c: [17, 18, 2] }],
  drawings: [{ d: 'M3 17 17 3l4 4L7 21z' }, { d: 'M7 13l2 2M10 10l2 2M13 7l2 2' }],
  create: [{ d: 'M11 3l1.7 4.8L17.5 9.5l-4.8 1.7L11 16l-1.7-4.8L4.5 9.5l4.8-1.7z' }, { d: 'M18.5 14l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z' }],
  projects: [{ r: [3, 7, 18, 13, 2] }, { d: 'M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3 13h18' }],
  analytics: [{ d: 'M4 20V11M10 20V5M16 20v-6M21 20H3' }],
  checkin: [{ r: [5, 4, 14, 17, 2] }, { d: 'M9 4V3h6v1M9 12.5l2 2 4-4' }],
  masters: [{ d: 'M12 3 2.5 8 12 13l9.5-5z' }, { d: 'M2.5 12.5 12 17.5l9.5-5M2.5 16.5 12 21.5l9.5-5' }],
  accessories: [{ d: 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3.5 17.5l3 3 5.8-5.8a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z' }],
  offers: [{ d: 'M12 3a9 9 0 1 0 0 18c1 0 1.6-.8 1.6-1.6 0-1.3-1.1-1.6-1.1-2.8 0-1 .8-1.6 1.8-1.6H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z' }, { c: [7.5, 11, 1.2] }, { c: [10, 7, 1.2] }, { c: [15, 7.5, 1.2] }],
  looks: [{ d: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z' }, { c: [12, 12, 3] }],
  costs: [{ d: 'M6 4h12M6 9h12M9 4c5.5 0 6 5 0 5H6l9 11' }],
  policy: [{ d: 'M19 5 5 19' }, { c: [7, 7, 2.5] }, { c: [17, 17, 2.5] }],
  rules: [{ d: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z' }, { d: 'M9 12l2 2 4-4' }],
  versions: [{ c: [6, 6, 2.5] }, { c: [6, 18, 2.5] }, { c: [18, 9, 2.5] }, { d: 'M6 8.5v7M18 11.5c0 4-12 1.5-12 4' }],
  approvals: [{ c: [12, 12, 9] }, { d: 'M8 12.2l2.8 2.8L16.5 9' }],
  activity: [{ c: [12, 12, 9] }, { d: 'M12 7v5l3.5 2' }],
  agents: [{ r: [4, 8, 16, 12, 3] }, { d: 'M12 4v4M2 14h2M20 14h2' }, { c: [9, 14, 1.3] }, { c: [15, 14, 1.3] }],
  admin: [{ c: [9, 8, 3.5] }, { d: 'M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6 6 0 0 0-3.5-5.5' }],
  search: [{ c: [11, 11, 7] }, { d: 'M20.5 20.5 16 16' }],
  city: [{ d: 'M3 21h18M5 21V9l5-3v15M10 21V4l7 3v14M19 21V11h-2' }, { d: 'M13 10h1M13 13h1M13 16h1M7 12h1M7 15h1' }],
  tag: [{ d: 'M3 12.5V4a1 1 0 0 1 1-1h8.5L21 11.5 12.5 20z' }, { c: [7.5, 7.5, 1.5] }],
  factory: [{ d: 'M3 21V11l6 3.5V11l6 3.5V7l6 3.5V21z' }, { d: 'M7 17h2M12 17h2M17 17h1' }],
  cart: [{ d: 'M3 4h2l2.4 11.2a1 1 0 0 0 1 .8h9.2a1 1 0 0 0 1-.8L20.5 8H6' }, { c: [9, 20, 1.3] }, { c: [17, 20, 1.3] }],
  alert: [{ d: 'M12 3 2 20h20z' }, { d: 'M12 10v4M12 17h.01' }],
  clock: [{ c: [12, 12, 9] }, { d: 'M12 7v5l3.5 2' }],
  trend: [{ d: 'M3 17l6-6 4 4 8-8M15 7h6v6' }],
  rupee: [{ d: 'M6 4h12M6 9h12M9 4c5.5 0 6 5 0 5H6l9 11' }],
  inbox: [{ d: 'M3 13l3-8h12l3 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z' }, { d: 'M3 13h5l1.5 2.5h5L16 13h5' }],
  link: [{ d: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1' }],
  chevron: [{ d: 'M9 6l6 6-6 6' }],
  down: [{ d: 'M6 9l6 6 6-6' }],
  info: [{ c: [12, 12, 9] }, { d: 'M12 11v6M12 7.5h.01' }],
  x: [{ d: 'M6 6l12 12M18 6 6 18' }],
  check: [{ d: 'M5 12.5l4.5 4.5L19 7.5' }],
  filter: [{ d: 'M3 5h18l-7 8.5V20l-4-2v-4.5z' }],
  sparkle: [{ d: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z' }],
  logo: [{ d: 'M12 2.5 3 8v8l9 5.5 9-5.5V8z' }, { d: 'M3 8l9 5.5L21 8M12 13.5v8' }],
  user: [{ c: [12, 8, 4] }, { d: 'M4 21a8 8 0 0 1 16 0' }],
  more: [{ c: [5, 12, 1.4] }, { c: [12, 12, 1.4] }, { c: [19, 12, 1.4] }],
  chat: [{ d: 'M4 4.5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9.5L5 20.5v-4H4a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1z' }, { d: 'M8 9.5h8M8 12.5h5' }],
  send: [{ d: 'M21.5 2.5 10.5 13.5M21.5 2.5l-7 19-4-8-8-4z' }],
  plus: [{ d: 'M12 5v14M5 12h14' }],
  expand: [{ d: 'M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7' }],
  form: [{ r: [4, 3, 16, 18, 2] }, { d: 'M8 8h8M8 12h8M8 16h5' }],
};
export type IconName = keyof typeof I;

export function Icon({ name, size = 18, stroke = 1.8, style, className }: { name: string; size?: number; stroke?: number; style?: CSSProperties; className?: string }) {
  const shapes = I[name] ?? I.more;
  return (
    <svg className={`icon ${className ?? ''}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={style}>
      {shapes.map((s, i) => s.d ? <path key={i} d={s.d} /> : s.c ? <circle key={i} cx={s.c[0]} cy={s.c[1]} r={s.c[2]} /> : s.r ? <rect key={i} x={s.r[0]} y={s.r[1]} width={s.r[2]} height={s.r[3]} rx={s.r[4]} /> : null)}
    </svg>
  );
}
