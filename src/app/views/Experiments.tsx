import { useEffect } from 'react';
import { EXPERIMENTS } from '../../data/experiments';
import { useProgress } from '../progress';
import { useApp } from '../store';

const expKey = (id: string) => `experiment:${id}`;

function useRun() {
  const run = useApp((s) => s.experiment);
  const mark = useProgress((s) => s.mark);
  const exp = run ? EXPERIMENTS.find((e) => e.id === run.id)! : null;
  const finished = !!run && !!exp && run.step >= exp.steps.length;
  useEffect(() => { if (finished && exp) mark(expKey(exp.id)); }, [finished, exp, mark]);
  return { run, exp, finished };
}

/** Lab panel: choose an experiment, follow its steps, read the conclusion. */
export function GuidedExperiments() {
  const { run, exp, finished } = useRun();
  const start = useApp((s) => s.startExperiment);
  const end = useApp((s) => s.endExperiment);
  const setTab = useApp((s) => s.setTab);
  const done = useProgress((s) => s.done);
  return (
    <section className="panel" aria-label="Guided experiments">
      <h2><span>Guided experiments</span><span className="hint">{EXPERIMENTS.filter((e) => done.includes(expKey(e.id))).length} of {EXPERIMENTS.length} completed</span></h2>
      {exp && run ? (
        <div className="exp-run">
          <div className="exp-head"><strong>{exp.title}</strong><span>{exp.question}</span></div>
          <ol className="exp-steps">
            {exp.steps.map((s, i) => <li key={s.text} className={i < run.step ? 'done' : i === run.step ? 'now' : ''}>{s.text}</li>)}
          </ol>
          {finished
            ? <div className="exp-end" role="status"><strong>What you saw</strong><p>{exp.conclusion}</p></div>
            : <div className="hint">Steps tick themselves when the simulation shows them. Time runs at 60x; slow it down from the toolbar to look closer.</div>}
          <div className="controls">
            <button className="small on" onClick={() => setTab(exp.watch.tab)}>Watch in {exp.watch.name}</button>
            <button className="small" onClick={() => start(exp.id)}>Restart</button>
            <button className="small" onClick={end}>{finished ? 'Choose another' : 'Leave experiment'}</button>
          </div>
        </div>
      ) : (
        <>
          <div className="hint" style={{ marginBottom: 10 }}>Each experiment restarts the simulation from 05:05 with the full timetable, so everyone sees the same result.</div>
          <div className="lab-cards">
            {EXPERIMENTS.map((e) => (
              <article key={e.id} className="lab-card">
                <div className="lab-card-title"><strong>{e.title}</strong>{done.includes(expKey(e.id)) && <span className="lab-badge">Done</span>}</div>
                <p>{e.question}</p>
                <div className="lab-card-actions"><button className="small on" onClick={() => start(e.id)}>Start</button></div>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

/** Reminder of the current step on every other page, so students can explore while an experiment runs. */
export function ExperimentBar() {
  const { run, exp, finished } = useRun();
  const setTab = useApp((s) => s.setTab);
  if (!exp || !run) return null;
  return (
    <div className="expbar" role="status">
      <strong>{exp.title}</strong>
      <span>{finished ? 'All steps done. Read the conclusion in the lab.' : `Step ${run.step + 1} of ${exp.steps.length}: ${exp.steps[run.step].text}`}</span>
      <button className="small on" onClick={() => setTab('lab')}>Back to the lab</button>
    </div>
  );
}
