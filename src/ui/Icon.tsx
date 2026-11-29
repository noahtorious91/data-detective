// Neon line icons: one consistent set for the whole UI (no emoji). 24px grid, 1.75 stroke,
// round caps, drawn in currentColor so they pick up the surrounding text colour and glow.
import type { CSSProperties } from 'react';

const P: Record<string, string> = {
  // menus
  case: 'M3 7.5V18a1.5 1.5 0 0 0 1.5 1.5h15A1.5 1.5 0 0 0 21 18V9a1.5 1.5 0 0 0-1.5-1.5h-7.2L10.5 5H4.5A1.5 1.5 0 0 0 3 6.5Z M3 10.5h18',
  objectives: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Z M12 12.75a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Z M17.5 3.5l-5 7.8',
  inventory: 'M5 8.5h14l-1 11a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19.5Z M9 8.5V6a3 3 0 0 1 6 0v2.5 M9 12.5h6',
  evidence: 'M9 3.5h6l-1 5 3 3.5H7l3-3.5Z M12 12v8.5',
  hint: 'M9 18h6 M10 21h4 M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3Z',
  deck: 'M3.5 5.5h17a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-17a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1Z M6.5 9l2.5 2-2.5 2 M11 13h4 M8 19.5h8',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-2.6-1.5L14 2.5h-4l-.4 2.5A7.5 7.5 0 0 0 7 6.5l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 3l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 2.6 1.5l.4 2.5h4l.4-2.5a7.5 7.5 0 0 0 2.6-1.5l2.4 1 2-3.4Z',
  sound: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4Z M15.5 9a4 4 0 0 1 0 6 M18 6.5a7.5 7.5 0 0 1 0 11',
  mute: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4Z M16 9.5l5 5 M21 9.5l-5 5',
  // skill trees
  skills: 'M12 3v6 M12 9 6 14 M12 9l6 5 M6 14v4 M18 14v4 M12 3a1.5 1.5 0 1 0 0 .01 M6 18a2 2 0 1 0 0 .01 M18 18a2 2 0 1 0 0 .01 M12 9a2 2 0 1 0 0 .01 M6 14a1.5 1.5 0 1 0 0 .01 M18 14a1.5 1.5 0 1 0 0 .01',
  db: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3Z M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6 M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
  code: 'M8 7l-5 5 5 5 M16 7l5 5-5 5 M13.5 4.5l-3 15',
  graph: 'M6 7.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z M6 21.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z M18 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z M6 7.5v9 M8.2 6.2l7.6 4.6 M8.2 17.8l7.6-4.6',
  model: 'M9 9h6v6H9Z M12 3v6 M12 15v6 M3 12h6 M15 12h6 M10 3h4 M10 21h4 M3 10v4 M21 10v4',
  book: 'M4 4.5A1.5 1.5 0 0 1 5.5 3H11v17H5.5A1.5 1.5 0 0 1 4 18.5Z M20 4.5A1.5 1.5 0 0 0 18.5 3H13v17h5.5a1.5 1.5 0 0 0 1.5-1.5Z',
  copy: 'M9 9h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1Z M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1',
  // verbs
  look: 'M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  talk: 'M4 5.5h16a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-9l-5 4v-4H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1Z M7.5 10h9 M7.5 13h6',
  use: 'M8 11V5a1.5 1.5 0 0 1 3 0v5 M11 10V3.8a1.5 1.5 0 0 1 3 0V10 M14 10V5a1.5 1.5 0 0 1 3 0v7.5c0 4.5-2.5 8-6.5 8-3 0-4.5-1.5-6-4.5l-1.8-3.6a1.4 1.4 0 0 1 2.4-1.4L8 13',
  pickup: 'M5 13.5V8a1.5 1.5 0 0 1 3 0v4 M8 12V5.5a1.5 1.5 0 0 1 3 0V12 M11 12V6.5a1.5 1.5 0 0 1 3 0V12 M14 12V8.5a1.5 1.5 0 0 1 3 0v5c0 4-2.5 7-6 7s-5-2-6-4.5',
  // ui
  star: 'm12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.5 2.9 1-6.1-4.4-4.3 6.1-.9Z',
  close: 'M6 6l12 12 M18 6 6 18',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  down: 'M5 9l7 7 7-7',
  export: 'M12 3.5v11 M7.5 10l4.5 4.5 4.5-4.5 M4.5 16.5V19a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-2.5',
  import: 'M12 14.5v-11 M7.5 8 12 3.5 16.5 8 M4.5 16.5V19a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-2.5',
  map: 'M3 6.5 9 4l6 2.5 6-2.5v13.5L15 20l-6-2.5L3 20Z M9 4v13.5 M15 6.5V20',
  lock: 'M6 10.5h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1Z M8 10.5V7a4 4 0 0 1 8 0v3.5 M12 14.5v2.5',
  check: 'M4.5 12.5l5 5 10-11',
  play: 'M7 4.5v15l12.5-7.5Z',
  pin: 'M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11Z M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  // items
  badge: 'M5 3.5h14a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1Z M9.5 3.5v2.5h5V3.5 M12 13a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z M7.5 17.5c.8-1.8 2.5-2.8 4.5-2.8s3.7 1 4.5 2.8',
  key: 'M8.5 15.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Z M13 11h8.5 M18.5 11v3 M16 11v2',
  ticket: 'M3 7.5h18v3a1.5 1.5 0 0 0 0 3v3H3v-3a1.5 1.5 0 0 0 0-3Z M9 7.5v9 M12 11h5 M12 13.5h3',
  keypad: 'M5.5 3h13a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z M8 7h8 M8 11h1 M11.5 11h1 M15 11h1 M8 14.5h1 M11.5 14.5h1 M15 14.5h1 M8 18h1 M11.5 18h1 M15 18h1',
  chip: 'M7 6h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Z M10 10h4v4h-4Z M9 2.5V6 M15 2.5V6 M9 18v3.5 M15 18v3.5 M2.5 9H6 M2.5 15H6 M18 9h3.5 M18 15h3.5',
  usb: 'M8 9.5h8v10a1.5 1.5 0 0 1-1.5 1.5h-5A1.5 1.5 0 0 1 8 19.5Z M9.5 9.5V3h5v6.5 M11 5.5h.01 M13 5.5h.01',
};

export type IconName = keyof typeof P;

export function Icon({ name, size = 20, style, title }: { name: string; size?: number; style?: CSSProperties; title?: string }) {
  const d = P[name] ?? P.case;
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={style}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
    >
      {title && <title>{title}</title>}
      {d.split(' M').map((seg, i) => (
        <path key={i} d={i === 0 ? seg : 'M' + seg} />
      ))}
    </svg>
  );
}

export const hasIcon = (name: string) => name in P;
