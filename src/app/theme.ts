import { create } from 'zustand';

export type Theme = 'dark' | 'light';

const THEME_KEY = 'sgr-twin:theme';

/** Saved choice first, otherwise the operating system preference, otherwise dark. */
function initialTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch { /* storage unavailable */ }
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches) return 'light';
  return 'dark';
}

function apply(theme: Theme) {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#f3f6f8' : '#0e1417');
}

interface ThemeState { theme: Theme; setTheme: (t: Theme) => void; toggle: () => void }

export const useTheme = create<ThemeState>((set, get) => ({
  theme: initialTheme(),
  setTheme: (theme) => {
    try { localStorage.setItem(THEME_KEY, theme); } catch { /* storage unavailable */ }
    apply(theme);
    set({ theme });
  },
  toggle: () => get().setTheme(get().theme === 'dark' ? 'light' : 'dark'),
}));

apply(useTheme.getState().theme);

/**
 * Colours that cannot come from CSS variables: MapLibre paint properties
 * and canvas-drawn icons.
 */
export const MAP_COLORS = {
  dark: {
    basemap: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
    bg: '#10191e',
    sim: '#3DD6C6',
    op: '#2a8f86',
    con: '#b9a67c',
    plan: '#7d8a92',
    stationFill: '#0E1417',
    stationStroke: '#E6EDF0',
    label: '#C9D3D8',
    trainLabel: '#F2F7F8',
    halo: '#0E1417',
    arrowStroke: '#0E1417',
    occupied: '#e0564a',
    reserved: '#2fa36b',
    dead: '#d9468f',
    tps: '#f2b84b',
  },
  light: {
    basemap: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
    bg: '#e8eef2',
    sim: '#0a8f84',
    op: '#5fb3aa',
    con: '#a0812f',
    plan: '#8a98a2',
    stationFill: '#ffffff',
    stationStroke: '#14202a',
    label: '#2a3a44',
    trainLabel: '#14202a',
    halo: '#ffffff',
    arrowStroke: '#ffffff',
    occupied: '#d8473b',
    reserved: '#2a9a62',
    dead: '#c73a80',
    tps: '#b87a00',
  },
} as const;
