import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { SCENARIOS, type ScenarioId } from '../engine/sim';
import { fmtTime, useApp, type Tab } from './store';
import { Tag } from './ui/Value';
import { CloseIcon, HamburgerIcon, MenuIcon, MoonIcon, MoreIcon, SunIcon, TAB_ICONS } from './ui/Icons';
import { useTheme } from './theme';
import { MapView } from './views/MapView';
import { OneLine } from './views/OneLine';
import { AlarmsPanel, EnergyPanel, EventsPanel, Kpis, TrainPanel } from './views/Panels';
import { ElectricalView, EnergyView, MechanicalView, OperationsView, SourcesView } from './views/Departments';
import { SignallingView } from './views/Ctc';
import { ScenarioLab } from './views/ScenarioLab';

// Three.js is only loaded when the 3D train view is opened
const TrainTwin = lazy(() => import('./views/train3d/TrainTwin'));

const TABS: { id: Tab; name: string; short: string }[] = [
  { id: 'overview', name: 'Overview', short: 'Overview' },
  { id: 'train', name: 'Train 3D', short: 'Train 3D' },
  { id: 'operations', name: 'Operations', short: 'Operations' },
  { id: 'electrical', name: 'Electrical', short: 'Electrical' },
  { id: 'mechanical', name: 'Mechanical', short: 'Mechanical' },
  { id: 'signalling', name: 'Signalling & CTC', short: 'Signalling' },
  { id: 'energy', name: 'Energy', short: 'Energy' },
  { id: 'lab', name: 'Scenarios Lab', short: 'Lab' },
  { id: 'sources', name: 'Sources and parameters', short: 'Sources' },
];
const MOBILE_QUERY = '(max-width: 768px)';
const SPEEDS = [1, 10, 60, 300];
const MENU_KEY = 'sgr-twin:menu-collapsed';

function useCollapsed() {
  const [collapsed, setCollapsed] = useState(() => {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(MENU_KEY) : null;
    return saved !== null ? saved === '1' : typeof window !== 'undefined' && window.innerWidth < 900;
  });
  useEffect(() => {
    try { localStorage.setItem(MENU_KEY, collapsed ? '1' : '0'); } catch { /* storage unavailable */ }
  }, [collapsed]);
  return [collapsed, setCollapsed] as const;
}

function useIsMobile() {
  const [mobile, setMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia(MOBILE_QUERY);
    const on = () => setMobile(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return mobile;
}

/** Mobile bottom bar: scrollable page icons plus a fixed More button that opens the side menu. */
function BottomNav({ tab, onSelect, menuOpen, onMore }: { tab: Tab; onSelect: (t: Tab) => void; menuOpen: boolean; onMore: () => void }) {
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current?.querySelector<HTMLElement>('[aria-current="page"]');
    el?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
  }, [tab]);
  return (
    <nav className="bottomnav" aria-label="Pages">
      <div className="bottomnav-scroll" ref={scroller}>
        {TABS.map((t) => (
          <button key={t.id} className="bn-item" aria-current={tab === t.id ? 'page' : undefined} onClick={() => onSelect(t.id)} aria-label={t.name}>
            {TAB_ICONS[t.id]}<span>{t.short}</span>
          </button>
        ))}
      </div>
      <button className="bn-item bn-more" onClick={onMore} aria-expanded={menuOpen} aria-controls="sidenav" aria-label={menuOpen ? 'Close menu' : 'More'}>
        {menuOpen ? <CloseIcon /> : <MoreIcon />}<span>More</span>
      </button>
    </nav>
  );
}

export function App() {
  const { snap, speed, paused, tab, setTab, setSpeed, togglePause, command, reset } = useApp();
  const [collapsed, setCollapsed] = useCollapsed();
  const isMobile = useIsMobile();
  const [menuOpen, setMenuOpen] = useState(false);
  const theme = useTheme((s) => s.theme);
  const toggleTheme = useTheme((s) => s.toggle);
  // Top-bar menu button: collapse/expand on desktop, open/close the drawer on phones
  const menuShown = isMobile ? menuOpen : !collapsed;
  const toggleMenu = () => (isMobile ? setMenuOpen((o) => !o) : setCollapsed(!collapsed));
  // On phones the side menu is a drawer: always full width with labels, opened from the bottom bar
  const iconOnly = collapsed && !isMobile;

  useEffect(() => { if (!isMobile) setMenuOpen(false); }, [isMobile]);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const selectTab = (t: Tab) => {
    setTab(t);
    setMenuOpen(false);
    if (isMobile) window.scrollTo({ top: 0 });
  };

  return (
    <div className={`shell${iconOnly ? ' collapsed' : ''}${isMobile ? ' mobile' : ''}${menuOpen ? ' menu-open' : ''}`}>
      {isMobile && <div className="scrim" onClick={() => setMenuOpen(false)} aria-hidden="true" />}
      <aside className="sidenav" id="sidenav" aria-hidden={isMobile && !menuOpen ? true : undefined} inert={isMobile && !menuOpen ? true : undefined}>
        <div className="brand">
          <img className="logo" src="/logo.svg" alt="" width={32} height={32} />
          <span className="label">Digital Twin</span>
        </div>
        <nav aria-label="Departments">
          {TABS.map((t) => (
            <button key={t.id} className="navitem" aria-current={tab === t.id ? 'page' : undefined} onClick={() => selectTab(t.id)} title={iconOnly ? t.name : undefined} aria-label={iconOnly ? t.name : undefined}>
              {TAB_ICONS[t.id]}<span className="label">{t.name}</span>
            </button>
          ))}
        </nav>
        <button className="navitem toggle theme-item" onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} title={iconOnly ? (theme === 'dark' ? 'Light theme' : 'Dark theme') : undefined}>
          {theme === 'dark' ? <SunIcon /> : <MoonIcon />}<span className="label">{theme === 'dark' ? 'Light theme' : 'Dark theme'}</span>
        </button>
        {isMobile ? (
          <button className="navitem toggle" onClick={() => setMenuOpen(false)} aria-label="Close menu">
            <CloseIcon /><span className="label">Close</span>
          </button>
        ) : (
          <button className="navitem toggle" onClick={() => setCollapsed(!collapsed)} aria-expanded={!collapsed} aria-label={collapsed ? 'Expand menu' : 'Collapse menu'} title={collapsed ? 'Expand menu' : 'Collapse menu'}>
            <MenuIcon collapsed={collapsed} /><span className="label">Collapse</span>
          </button>
        )}
      </aside>
    <div className="app">
      <header className="top topbar">
        <button className="iconbtn menu" onClick={toggleMenu} aria-controls="sidenav" aria-expanded={menuShown}
          aria-label={menuShown ? (isMobile ? 'Close menu' : 'Collapse menu') : (isMobile ? 'Open menu' : 'Expand menu')} title={isMobile ? 'Menu' : collapsed ? 'Expand menu' : 'Collapse menu'}>
          <HamburgerIcon />
        </button>
        <img className="top-logo" src="/logo.svg" alt="" width={36} height={36} />
        <div className="top-title">
          <h1>SGR Digital Twin <span className="page-name">· {TABS.find((t) => t.id === tab)?.name}</span></h1>
          <div className="sub">Integrated Railway Operations &amp; Engineering Simulator · Dar es Salaam – Dodoma corridor</div>
        </div>
        <button className="iconbtn theme" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} title={theme === 'dark' ? 'Light theme' : 'Dark theme'}>
          {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
        </button>
      </header>
      <div className="controls simbar" role="toolbar" aria-label="Simulation controls">
        <span className="mono" style={{ color: 'var(--quiet)' }} aria-live="off">Sim time <span style={{ color: 'var(--ink)' }}>{snap ? fmtTime(snap.t) : '--:--:--'}</span></span>
        <button onClick={togglePause} aria-pressed={paused}>{paused ? 'Resume' : 'Pause'}</button>
        {SPEEDS.map((s) => <button key={s} className={speed === s ? 'on' : ''} aria-pressed={speed === s} onClick={() => setSpeed(s)}>{s}x</button>)}
        <select aria-label="Scenario" value={snap?.scenario ?? 'normal'} onChange={(e) => command({ type: 'scenario', id: e.target.value as ScenarioId })}>
          {SCENARIOS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <button onClick={reset}>Reset</button>
      </div>

      {!snap ? <div className="panel">Starting simulation…</div> : (
        <>
          <Kpis snap={snap} />
          {tab === 'overview' && (
            <>
              <div className="row">
                <section className="panel grow" aria-label="Network map"><h2>Network map</h2><MapView /></section>
                <div className="side"><TrainPanel snap={snap} /></div>
              </div>
              <section className="panel"><h2>Traction power · 2x25 kV autotransformer feeding</h2><OneLine snap={snap} /></section>
              <div className="row">
                <div className="half"><EnergyPanel snap={snap} /></div>
                <div className="half" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}><AlarmsPanel snap={snap} /><EventsPanel snap={snap} /></div>
              </div>
            </>
          )}
          {tab === 'train' && <Suspense fallback={<div className="panel">Loading 3D model…</div>}><TrainTwin snap={snap} /></Suspense>}
          {tab === 'operations' && (
            <>
              <div className="row">
                <section className="panel grow"><h2>Network map</h2><MapView height={380} /></section>
                <div className="side"><TrainPanel snap={snap} /></div>
              </div>
              <OperationsView snap={snap} />
            </>
          )}
          {tab === 'electrical' && <><ElectricalView snap={snap} /><AlarmsPanel snap={snap} /></>}
          {tab === 'mechanical' && <div className="row"><div className="grow"><MechanicalView snap={snap} /></div><div className="side"><TrainPanel snap={snap} /></div></div>}
          {tab === 'signalling' && <><SignallingView snap={snap} /><section className="panel"><h2>Network map</h2><MapView height={360} /></section></>}
          {tab === 'energy' && <EnergyView snap={snap} />}
          {tab === 'lab' && <ScenarioLab snap={snap} />}
          {tab === 'sources' && <SourcesView />}
        </>
      )}

      <footer>
        <span>Provenance:</span>
        <Tag p="PUBLISHED" long /><Tag p="DESIGN" long /><Tag p="DERIVED" long /><Tag p="ASSUMED" long /><Tag p="SIMULATED" long />
        <span className="tag live" style={{ marginLeft: 6 }}>LIVE · not connected</span>
        <span style={{ flexBasis: '100%' }}>Release 1 prototype. Read-only: this application has no connection to, and cannot send commands to, any operational railway or power system. Basemap © OpenStreetMap contributors, © CARTO.</span>
      </footer>
    </div>
      {isMobile && <BottomNav tab={tab} onSelect={selectTab} menuOpen={menuOpen} onMore={() => setMenuOpen((o) => !o)} />}
    </div>
  );
}
