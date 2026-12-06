type Props = { name: string; className?: string; strokeWidth?: number };

const paths: Record<string, JSX.Element> = {
  cashier: (<><rect x="3" y="4" width="18" height="14" rx="2" /><path d="M3 10h18M8 18v2m8-2v2" /></>),
  orders: (<><path d="M8 4h8l3 3v13H5V4h3z" /><path d="M8 4v3h8" /><path d="M8 12h8M8 16h5" /></>),
  tables: (<><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>),
  menu: (<><path d="M5 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2V4z" /><path d="M9 8h6M9 12h6M9 16h3" /></>),
  stock: (<><path d="M3 7l9-4 9 4-9 4-9-4z" /><path d="M3 7v10l9 4 9-4V7" /><path d="M12 11v10" /></>),
  reports: (<><path d="M4 20V10m5 10V4m5 16v-7m5 7V8" /></>),
  staff: (<><circle cx="12" cy="8" r="3.5" /><path d="M5 20c0-3.3 3.1-6 7-6s7 2.7 7 6" /></>),
  logout: (<><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /><path d="M10 8l-4 4 4 4M6 12h9" /></>),
  plus: (<path d="M12 5v14M5 12h14" />),
  minus: (<path d="M5 12h14" />),
  trash: (<><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13" /></>),
  edit: (<><path d="M4 20h4l10-10-4-4L4 16v4z" /><path d="M14 6l4 4" /></>),
  close: (<path d="M6 6l12 12M18 6L6 18" />),
  check: (<path d="M5 13l4 4L19 7" />),
  cash: (<><rect x="2.5" y="6" width="19" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6 12h.01M18 12h.01" /></>),
  card: (<><rect x="2.5" y="5" width="19" height="14" rx="2" /><path d="M2.5 10h19" /></>),
  wallet: (<><path d="M3 7a2 2 0 0 1 2-2h12v4" /><rect x="3" y="7" width="18" height="12" rx="2" /><path d="M16 13h2" /></>),
  alert: (<><path d="M12 4l9 16H3l9-16z" /><path d="M12 10v4M12 17h.01" /></>),
  search: (<><circle cx="11" cy="11" r="6" /><path d="M20 20l-4.2-4.2" /></>),
  bell: (<><path d="M6 9a6 6 0 1 1 12 0c0 4 1.5 5 1.5 5H4.5S6 13 6 9z" /><path d="M10 19a2 2 0 0 0 4 0" /></>),
  print: (<><path d="M7 8V4h10v4" /><rect x="4" y="8" width="16" height="8" rx="2" /><path d="M7 16h10v4H7z" /></>),
  arrow: (<path d="M14 6l-6 6 6 6" />),
  sparkle: (<><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" /></>),
  clock: (<><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>),
  box: (<><path d="M4 8l8-4 8 4v8l-8 4-8-4V8z" /><path d="M4 8l8 4 8-4M12 12v8" /></>),
  sun: (<><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19" /></>),
  moon: (<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />),
};

export default function Icon({ name, className = 'w-5 h-5', strokeWidth = 1.7 }: Props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {paths[name] || paths.sparkle}
    </svg>
  );
}
