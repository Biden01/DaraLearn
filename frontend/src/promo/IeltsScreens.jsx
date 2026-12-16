// Экраны тура по DaraIELTS (пример интерфейса): диагностика, план, Speaking, прогресс. Writing — IeltsMock из art.jsx.
export const MODS = ["Listening", "Reading", "Writing", "Speaking"];
export const DIAG = [6.5, 6.0, 5.5, 6.0];

export function DiagScreen({ m }) {
  return (
    <div className="ts">
      <h4>{m.title}</h4><p className="ts-lead">{m.lead}</p>
      <div className="ts-bars">
        {MODS.map((x, i) => (
          <div key={x} className={`ts-bar ${i === 2 ? "is-weak" : ""}`} style={{ "--v": DIAG[i] / 9 }}>
            <span lang="en">{x}</span><i /><b>{DIAG[i].toFixed(1)}</b>{i === 2 && <em>{m.weak}</em>}
          </div>
        ))}
      </div>
    </div>
  );
}

export function PlanScreen({ m, days, tasks }) {
  return (
    <div className="ts">
      <h4>{m.title}</h4><p className="ts-lead">{m.lead}</p>
      <div className="ts-weeks" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => <i key={i} className={i < 3 ? "is-done" : i === 3 ? "is-now" : ""}>{i + 1}</i>)}
      </div>
      <ul className="ts-tasks">
        {days.map((d, i) => (
          <li key={d} className={i < 2 ? "is-done" : i === 2 ? "is-today" : ""}>
            <span className="ts-day">{d}</span><span>{tasks[i]}</span>
            <small>{i < 2 ? m.done : i === 2 ? m.today : ""}</small>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SpeakingScreen({ m }) {
  const bars = [8, 14, 22, 30, 18, 26, 34, 20, 12, 28, 36, 24, 16, 30, 22, 10, 18, 26, 32, 20, 14, 24, 30, 16, 8, 20, 28, 18, 12, 22];
  return (
    <div className="ts ts-split">
      <div>
        <p className="ts-tag" lang="en">{m.part}</p>
        <p className="ts-q" lang="en">{m.q}</p>
        <div className="ts-wave" aria-hidden="true">{bars.map((h, i) => <i key={i} style={{ "--h": `${h}px`, "--d": `${i * 0.05}s` }} />)}</div>
        <p className="ts-note">{m.note}</p>
      </div>
      <aside className="ts-crit">
        <div className="ts-overall"><span>Speaking</span><b>6.5</b></div>
        {m.crit.map(([c, v]) => (
          <div key={c} className="ts-c" style={{ "--v": v / 9 }}><span lang="en">{c}</span><b>{v.toFixed(1)}</b><i /></div>
        ))}
      </aside>
    </div>
  );
}

export function ProgressScreen({ m }) {
  const pts = [5.5, 5.5, 6.0, 6.0, 6.5, 6.5];
  const X = (i) => 30 + i * 100;
  const Y = (v) => 190 - (v - 5) * 70;
  return (
    <div className="ts">
      <h4>{m.title}</h4><p className="ts-lead">{m.lead}</p>
      <svg className="ts-chart" viewBox="0 0 560 220" role="img" aria-label={`${m.title}: ${pts.join(", ")}`}>
        {[5, 6, 7].map((v) => (
          <g key={v}><line x1="20" x2="550" y1={Y(v)} y2={Y(v)} /><text x="0" y={Y(v) + 4}>{v.toFixed(1)}</text></g>
        ))}
        <line className="ts-target" x1="20" x2="550" y1={Y(7)} y2={Y(7)} />
        <text className="ts-target-t" x="550" y={Y(7) - 8} textAnchor="end">{m.target} 7.0</text>
        <polyline points={pts.map((v, i) => `${X(i)},${Y(v)}`).join(" ")} pathLength="1" />
        {pts.map((v, i) => <circle key={i} cx={X(i)} cy={Y(v)} r="6" />)}
      </svg>
    </div>
  );
}

