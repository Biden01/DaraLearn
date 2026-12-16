// Макеты экранов продуктов и маленькие живые иллюстрации для бенто-плиток.
// Это примеры интерфейса: продукты в разработке, подпись под макетом говорит об этом.

// ---------- Макеты ----------
export function IeltsMock({ m }) {
  const crit = [["Task Response", 6.5], ["Coherence and Cohesion", 7.0], ["Lexical Resource", 6.0], ["Grammatical Range and Accuracy", 6.0]];
  return (
    <div className="mk mk-ielts">
      <div className="mk-main">
        <div className="mk-tag">Writing Task 2 · 274 words</div>
        <p className="mk-prompt" lang="en">Some people think universities should focus on practical skills. To what extent do you agree?</p>
        <p className="mk-essay" lang="en">
          Many <del>peoples</del> <ins>people</ins> believe that the main aim of a university is to prepare students for work.
          In my opinion, practical skills are important, but a degree should also teach students to think <del>more better</del> <ins>more clearly</ins>.
          <mark>For example, engineering students who only learn software tools</mark> may struggle when the tools change…
        </p>
      </div>
      <aside className="mk-side">
        <div className="mk-overall"><span>{m.score}</span><b>6.5</b></div>
        {crit.map(([c, v], i) => (
          <div key={c} className="mk-crit" style={{ "--v": v / 9, "--d": `${i * 0.12}s` }}>
            <span lang="en">{c}</span><b>{v.toFixed(1)}</b><i />
          </div>
        ))}
        <p className="mk-note">{m.note}</p>
      </aside>
    </div>
  );
}

export function SatMock({ m }) {
  return (
    <div className="mk mk-sat">
      <div className="mk-top">
        <span>Module 2 · Math</span>
        <span className="mk-timer">18:42</span>
        <span>{m.q}</span>
      </div>
      <div className="mk-split">
        <div className="mk-graph" aria-hidden="true">
          <svg viewBox="0 0 200 160">
            <path d="M0 120H200M100 0V160" stroke="currentColor" strokeOpacity=".25" />
            {[...Array(9)].map((_, i) => <path key={i} d={`M${i * 25} 0V160M0 ${i * 20}H200`} stroke="currentColor" strokeOpacity=".06" />)}
            <path className="mk-parab" d="M28 8 Q100 232 172 8" fill="none" strokeWidth="3" />
            <circle cx="64" cy="120" r="5" /><circle cx="136" cy="120" r="5" />
          </svg>
        </div>
        <div className="mk-q">
          <p lang="en">The function f is defined by f(x) = 2x² − 8. For what positive value of x does f(x) = 0?</p>
          <div className="mk-opts">
            {["1", "2", "4", "8"].map((o, i) => (
              <span key={o} className={i === 1 ? "is-on" : ""}><b>{"ABCD"[i]}</b>{o}</span>
            ))}
          </div>
          <p className="mk-note">{m.note}</p>
        </div>
      </div>
    </div>
  );
}

export function LabsMock({ m }) {
  return (
    <div className="mk mk-labs">
      <div className="mk-top">
        <span><b>{m.cls}</b> · {m.lab}</span>
        <span className="mk-pill">{m.summary}</span>
      </div>
      <table>
        <thead><tr><th>{m.cols[0]}</th><th>L, {m.m}</th><th>T, {m.s}</th><th>{m.cols[1]}</th></tr></thead>
        <tbody>
          {m.rows.map(([name, l, tt, st], i) => (
            <tr key={name} style={{ "--d": `${i * 0.08}s` }}>
              <td>{name}</td><td>{l}</td><td>{tt}</td><td><span className={`mk-st mk-st-${st}`}>{m.status[st]}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mk-chart" aria-hidden="true">
        <svg viewBox="0 0 300 90">
          <path d="M10 80H290M10 80V8" stroke="currentColor" strokeOpacity=".3" />
          <path className="mk-curve" d="M10 80 C 70 45, 150 28, 290 14" fill="none" strokeWidth="3" />
          {[[40, 64], [95, 47], [150, 36], [205, 27], [260, 19]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="4.5" />)}
        </svg>
      </div>
    </div>
  );
}

// ---------- Иллюстрации плиток ----------
function Radar() {
  return (
    <svg viewBox="0 0 120 120" className="ar ar-radar" aria-hidden="true">
      {[1, 0.66, 0.33].map((k) => <path key={k} d={`M60 ${60 - 48 * k} L${60 + 48 * k} 60 L60 ${60 + 48 * k} L${60 - 48 * k} 60Z`} fill="none" stroke="currentColor" strokeOpacity=".18" />)}
      <path className="ar-shape" d="M60 22 L100 60 L60 92 L30 60Z" />
      {["L", "R", "W", "S"].map((l, i) => <text key={l} x={[60, 112, 60, 8][i]} y={[10, 64, 116, 64][i]} textAnchor="middle">{l}</text>)}
    </svg>
  );
}
function Lines() {
  return (
    <div className="ar ar-lines" aria-hidden="true">
      <i style={{ width: "92%" }} /><i style={{ width: "78%" }} className="is-mark" /><i style={{ width: "86%" }} /><i style={{ width: "60%" }} className="is-fix" /><i style={{ width: "70%" }} />
    </div>
  );
}
function Wave() {
  return <div className="ar ar-wave" aria-hidden="true">{[...Array(28)].map((_, i) => <i key={i} style={{ "--d": `${(i % 7) * -0.13}s`, "--h": `${30 + ((i * 37) % 60)}%` }} />)}</div>;
}
function Calendar() {
  return <div className="ar ar-cal" aria-hidden="true">{[...Array(28)].map((_, i) => <i key={i} className={i < 17 ? "is-done" : i === 17 ? "is-today" : ""} style={{ "--d": `${i * 0.04}s` }} />)}</div>;
}
function Modules() {
  return (
    <div className="ar ar-mod" aria-hidden="true">
      <span>Module 1</span><svg viewBox="0 0 60 40"><path d="M2 20 H40 M30 8 L44 20 L30 32" fill="none" strokeWidth="3" /></svg>
      <div><span className="is-hard">Module 2 ↑</span><span>Module 2 ↓</span></div>
    </div>
  );
}
function Fix() {
  return (
    <div className="ar ar-fix" aria-hidden="true">
      <span className="is-wrong">C</span><svg viewBox="0 0 60 40"><path d="M2 20 H40 M30 8 L44 20 L30 32" fill="none" strokeWidth="3" /></svg><span className="is-right">B</span>
    </div>
  );
}
function Parabola() {
  return (
    <svg viewBox="0 0 160 100" className="ar ar-parab" aria-hidden="true">
      <path d="M0 80H160M80 0V100" stroke="currentColor" strokeOpacity=".2" />
      <path className="ar-draw" d="M20 4 Q80 156 140 4" fill="none" strokeWidth="3" />
    </svg>
  );
}
function Highlight() {
  return <p className="ar ar-hl" lang="en" aria-hidden="true">The results were <mark>replicable</mark>: three labs got the same data.</p>;
}
function Orbit() {
  return (
    <div className="ar ar-orbit" aria-hidden="true">
      <span className="ar-nuc" /><i className="o1">Fe</i><i className="o2">H₂O</i><i className="o3">DNA</i>
    </div>
  );
}
function Devices() {
  return (
    <svg viewBox="0 0 160 100" className="ar ar-dev" aria-hidden="true">
      <rect x="18" y="14" width="92" height="60" rx="6" /><path d="M8 80H120" strokeWidth="5" strokeLinecap="round" />
      <rect x="118" y="34" width="34" height="58" rx="7" /><circle className="ar-blink" cx="64" cy="44" r="10" />
    </svg>
  );
}
function Boom() {
  return (
    <div className="ar ar-boom" aria-hidden="true">
      <svg viewBox="0 0 60 70"><path d="M22 4H38V24L56 62Q58 68 52 68H8Q2 68 4 62L22 24Z" /></svg>
      {[...Array(8)].map((_, i) => <i key={i} style={{ "--a": `${i * 45}deg` }} />)}
    </div>
  );
}
function Checklist() {
  return <div className="ar ar-check" aria-hidden="true">{[0, 1, 2, 3].map((i) => <div key={i} style={{ "--d": `${i * 0.25}s` }}><b /><i /></div>)}</div>;
}

export const ARTS = {
  ielts: [Radar, Lines, Wave, Calendar],
  sat: [Modules, Fix, Parabola, Highlight],
  labs: [Orbit, Devices, Boom, Checklist],
};
export const MOCKS = { ielts: IeltsMock, sat: SatMock, labs: LabsMock };
