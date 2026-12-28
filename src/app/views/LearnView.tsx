import { useState } from 'react';
import { EXPERIMENTS } from '../../data/experiments';
import { GLOSSARY, LESSONS, type Lesson } from '../../data/lessons';
import { useProgress } from '../progress';
import { useApp } from '../store';
import { TAB_ICONS } from '../ui/Icons';
import { Tag } from '../ui/Value';

const CHAIN = ['Grid', 'Substation', 'Overhead line', 'Pantograph', 'Motors', 'Wheels', 'Rails', 'Substation'];
const HOW: [string, string][] = [
  ['Look', 'Open Railway 3D and follow a train. The box in the corner explains what the train is doing now. Click any object to learn what it is.'],
  ['Take it apart', 'Open a department page. Press Start for the guided tour, or drag Take apart to see how the parts fit together.'],
  ['Experiment', 'Open the Simulation Lab and start a guided experiment. Steps tick themselves when the simulation shows them.'],
  ['Explore freely', 'Set time from 1x to 300x, start any train from Operations, inject your own faults, and compare the results.'],
];

function LessonCard({ l, n }: { l: Lesson; n: number }) {
  const { setTab, setEquip, startExperiment } = useApp();
  const done = useProgress((s) => s.done.includes(l.id));
  const mark = useProgress((s) => s.mark);
  const [pick, setPick] = useState<number | null>(null);
  const exp = EXPERIMENTS.find((e) => e.id === l.experiment);
  const right = pick === l.quiz.answer;
  const see = () => { if (l.see.equip) setEquip(...l.see.equip); setTab(l.see.tab); window.scrollTo({ top: 0 }); };
  return (
    <article className="lesson" id={`lesson-${l.id}`}>
      <header><span className="lesson-n">{n}</span><div><h3>{l.title}</h3><div className="hint">{l.idea}</div></div>{done && <span className="lab-badge">Done</span>}</header>
      <ul>{l.points.map((p) => <li key={p}>{p}</li>)}</ul>
      <div className="controls">
        <button className="small on" onClick={see}>{l.see.name}</button>
        {exp && <button className="small" onClick={() => { startExperiment(exp.id); setTab('lab'); window.scrollTo({ top: 0 }); }}>Experiment: {exp.title}</button>}
      </div>
      <fieldset className="quiz">
        <legend>{l.quiz.q}</legend>
        {l.quiz.options.map((o, i) => (
          <button key={o} className={pick === i ? (right ? 'right' : 'wrong') : ''} aria-pressed={pick === i} onClick={() => { setPick(i); if (i === l.quiz.answer) mark(l.id); }}>{o}</button>
        ))}
        {pick !== null && <p role="status">{right ? `Correct. ${l.quiz.why}` : 'Not quite. Look at the points above and try again.'}</p>}
      </fieldset>
    </article>
  );
}

/** Learn: what the railway is, how to use this platform, six short lessons and a glossary. */
export function LearnView() {
  const setTab = useApp((s) => s.setTab);
  const { done, clear } = useProgress();
  const lessons = LESSONS.filter((l) => done.includes(l.id)).length;
  const go = (t: 'railway' | 'lab') => { setTab(t); window.scrollTo({ top: 0 }); };
  return (
    <div className="learn">
      <section className="panel learn-intro">
        <h2>How an electric railway works</h2>
        <p>The Tanzania SGR between Dar es Salaam and Dodoma is a standard-gauge electric railway built for trains up to 160 km/h. This platform is a working model of it: trains follow the published timetable, and power, signalling and mechanics are calculated together every half second.</p>
        <div className="chain" role="img" aria-label="Path of electric power: grid, substation, overhead line, pantograph, motors, wheels, rails, and back to the substation">
          {CHAIN.map((c, i) => <span key={i}>{c}</span>)}
        </div>
        <div className="controls"><button className="on" onClick={() => go('railway')}>Follow a train in 3D</button><button onClick={() => go('lab')}>Open the Simulation Lab</button></div>
      </section>

      <section className="panel">
        <h2>How to use this platform</h2>
        <ol className="how">{HOW.map(([t, d]) => <li key={t}><strong>{t}</strong><span>{d}</span></li>)}</ol>
        <p className="hint">Every number carries a tag. <Tag p="PUBLISHED" long /> comes from a cited source, <Tag p="DESIGN" long /> from project documents, <Tag p="DERIVED" long /> is worked out from those, <Tag p="ASSUMED" long /> is an engineering estimate, and <Tag p="SIMULATED" long /> is a result of this model. None of it is live data from the real railway.</p>
      </section>

      <section aria-label="Lessons">
        <div className="learn-head"><h2>Six lessons</h2><span className="hint">{lessons} of {LESSONS.length} completed{done.length > 0 && <> · <button className="small" onClick={clear}>Clear progress</button></>}</span></div>
        <div className="lessons">{LESSONS.map((l, i) => <LessonCard key={l.id} l={l} n={i + 1} />)}</div>
      </section>

      <section className="panel">
        <h2><span>Terms</span><span aria-hidden="true" style={{ color: 'var(--quiet)' }}>{TAB_ICONS.learn}</span></h2>
        <dl className="glossary">{GLOSSARY.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>
      </section>
    </div>
  );
}
