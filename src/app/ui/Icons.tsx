import type { ReactNode } from 'react';
import type { Tab } from '../store';

const Svg = ({ children }: { children: ReactNode }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);

export const TAB_ICONS: Record<Tab, ReactNode> = {
  overview: <Svg><rect x="3" y="3" width="7" height="9" rx="1" /><rect x="14" y="3" width="7" height="5" rx="1" /><rect x="14" y="12" width="7" height="9" rx="1" /><rect x="3" y="16" width="7" height="5" rx="1" /></Svg>,
  railway: <Svg><path d="M9 3 4 21M15 3l5 18M8 7h8M7 12h10M5.5 17h13" /></Svg>,
  map: <Svg><path d="M9 4 3 6.5v13L9 17l6 3 6-2.5v-13L15 7z" /><path d="M9 4v13M15 7v13" /></Svg>,
  train: <Svg><rect x="5" y="3" width="14" height="14" rx="3" /><path d="M5 11h14M9 21l-2-4M15 21l2-4" /><circle cx="9" cy="14" r=".6" fill="currentColor" /><circle cx="15" cy="14" r=".6" fill="currentColor" /></Svg>,
  operations: <Svg><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Svg>,
  electrical: <Svg><path d="M13 2 4 14h7l-1 8 9-12h-7z" /></Svg>,
  mechanical: <Svg><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" /></Svg>,
  civil: <Svg><path d="M3 9h18M3 9l2 4h14l2-4M6 13l-2 7h16l-2-7M8 5v4M16 5v4M6.5 5h3M14.5 5h3" /></Svg>,
  signalling: <Svg><rect x="8" y="2" width="8" height="14" rx="4" /><circle cx="12" cy="6.5" r="1.4" /><circle cx="12" cy="11.5" r="1.4" /><path d="M12 16v6M8 22h8" /></Svg>,
  energy: <Svg><path d="M3 20h18" /><path d="M6 20V12M11 20V6M16 20v-9M21 20V9" /></Svg>,
  learn: <Svg><path d="M2 9l10-5 10 5-10 5z" /><path d="M6 11.5V17c3 2.5 9 2.5 12 0v-5.5M22 9v6" /></Svg>,
  lab: <Svg><path d="M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3" /><path d="M7.5 14h9" /></Svg>,
  sources: <Svg><path d="M4 4h11l5 5v11H4z" /><path d="M15 4v5h5M8 13h8M8 17h6" /></Svg>,
};

export const MenuIcon = ({ collapsed }: { collapsed: boolean }) => (
  <Svg>{collapsed ? <path d="M9 6l6 6-6 6" /> : <path d="M15 6l-6 6 6 6" />}</Svg>
);

export const MoreIcon = () => (
  <Svg><circle cx="5" cy="12" r="1.3" fill="currentColor" /><circle cx="12" cy="12" r="1.3" fill="currentColor" /><circle cx="19" cy="12" r="1.3" fill="currentColor" /></Svg>
);

export const CloseIcon = () => (
  <Svg><path d="M6 6l12 12M18 6 6 18" /></Svg>
);

export const HamburgerIcon = () => (
  <Svg><path d="M4 6h16M4 12h16M4 18h16" /></Svg>
);

export const SunIcon = () => (
  <Svg><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></Svg>
);

export const MoonIcon = () => (
  <Svg><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></Svg>
);
