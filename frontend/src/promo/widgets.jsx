// Интерактивные блоки лендингов: 3D-сцены (лениво, отдельным чанком three.js),
// калькулятор балла IELTS, вопрос в формате SAT, лабораторная с маятником.
import { useEffect, useMemo, useRef, useState } from "react";

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch { return false; }
}

// Монтирует сцену из scenes.js; params уходят в update() без пересоздания.
export function Scene({ kind, params, label, className = "" }) {
  const ref = useRef(null);
  const handle = useRef(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!hasWebGL()) { setFailed(true); return undefined; }
    let alive = true;
    // Сцена создаётся, только когда подходит к экрану: сборка каждой (освещение, шейдеры) занимает
    // основной поток, и шесть сцен разом при загрузке замораживали страницу на слабых устройствах.
    const io = new IntersectionObserver(([en]) => {
      if (!en.isIntersecting) return;
      io.disconnect();
      import("./scenes.js").then((m) => {
        if (!alive || !ref.current) return;
        handle.current = m[kind](ref.current, params);
      }).catch(() => setFailed(true));
    }, { rootMargin: "300px 0px" });
    io.observe(ref.current);
    return () => { alive = false; io.disconnect(); handle.current?.dispose(); handle.current = null; };
  }, [kind]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { handle.current?.update(params); }, [params]);
  return (
    <div ref={ref} className={`pr-scene ${failed ? "pr-scene-off" : ""} ${className}`} role="img" aria-label={label} />
  );
}

// ---------- IELTS ----------
const IELTS_COLORS = { brand: "#0059F4", paper: "#FBFAF7" };

// Первый экран: объёмный знак DI и флаги, за ними рисованная линия, точки и плюсы (как в макете Canva).
export function IeltsHero({ t }) {
  const [params] = useState(() => ({ colors: IELTS_COLORS }));
  return (
    <figure className="pr-visual pr-ielts-stage">
      <span className="pr-blob" aria-hidden="true" />
      <svg className="pr-squiggle" viewBox="0 0 600 600" aria-hidden="true">
        <path pathLength="1" d="M-20 430 C 60 330, 150 520, 230 420 S 330 190, 260 160 S 150 250, 250 300 S 470 330, 520 210 S 600 80, 640 120" />
      </svg>
      <span className="pr-dots" aria-hidden="true" />
      <span className="pr-plus" aria-hidden="true" />
      <Scene kind="ieltsFlags" params={params} label={t.globeLabel} />
    </figure>
  );
}

const MODULES = ["listening", "reading", "writing", "speaking"];

// Округление IELTS: среднее четырёх модулей до ближайшей 0.5; .25 вверх до .5, .75 вверх до целого.
export function overallBand(scores) {
  const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
  const whole = Math.floor(avg);
  const frac = avg - whole;
  if (frac < 0.25) return whole;
  if (frac < 0.75) return whole + 0.5;
  return whole + 1;
}

export function BandCalc({ t }) {
  const [s, setS] = useState({ listening: 6.5, reading: 6, writing: 5.5, speaking: 6 });
  const overall = overallBand(MODULES.map((m) => s[m]));
  const weakest = MODULES.reduce((a, b) => (s[b] < s[a] ? b : a));
  const step = (m, d) => setS((p) => ({ ...p, [m]: Math.min(9, Math.max(1, p[m] + d)) }));
  return (
    <div className="pr-band">
      <div className="pr-band-head">
        <h3>{t.calcTitle}</h3>
        <p>{t.calcLead}</p>
      </div>
      <div className="pr-band-grid">
        {MODULES.map((m) => (
          <div key={m} className={`pr-band-mod ${m === weakest ? "is-weak" : ""}`}>
            <span className="pr-band-name">{t.modules[m]}</span>
            <div className="pr-stepper">
              <button type="button" onClick={() => step(m, -0.5)} aria-label={`${t.modules[m]} −0.5`} disabled={s[m] <= 1}>−</button>
              <output aria-live="polite">{s[m].toFixed(1)}</output>
              <button type="button" onClick={() => step(m, 0.5)} aria-label={`${t.modules[m]} +0.5`} disabled={s[m] >= 9}>+</button>
            </div>
          </div>
        ))}
      </div>
      <div className="pr-band-total">
        <span>{t.overall}</span>
        <output key={overall} className="pr-band-num" aria-live="polite">{overall.toFixed(1)}</output>
      </div>
      <p className="pr-band-hint">{t.weakHint.replace("{m}", t.modules[weakest])}</p>
      <p className="pr-band-note">{t.rule}</p>
    </div>
  );
}

// ---------- SAT ----------
const SAT_COLORS = { board: "#2D4A3E", boardEdge: "#1D3028", chalkHi: "#FFE07A", dot: "#F2545B", yellow: "#F4B400", brand: "#0059F4", paper: "#FBFAF7" };

// Первый экран: доска с параболой, объёмный знак DS и жёлтый блок, вокруг звёздочки-искры (как в шаблоне Canva).
export function SatHero({ t }) {
  const [params] = useState(() => ({ colors: SAT_COLORS }));
  return (
    <figure className="pr-visual pr-sat-stage">
      <Sparkle className="pr-spark pr-spark-a" />
      <Sparkle className="pr-spark pr-spark-b" />
      <Scene kind="satBoard" params={params} label={t.surfaceLabel} />
    </figure>
  );
}

// Рисованная искра: большая четырёхлучевая звезда и две маленькие
export function Sparkle({ className = "" }) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden="true">
      <path d="M30 6 C31 20 34 25 46 27 C34 29 31 34 30 48 C29 34 26 29 14 27 C26 25 29 20 30 6 Z" />
      <path d="M50 38 C50.5 44 52 45.5 57 46 C52 46.5 50.5 48 50 54 C49.5 48 48 46.5 43 46 C48 45.5 49.5 44 50 38 Z" />
      <circle cx="14" cy="50" r="2.4" />
    </svg>
  );
}

// Вопросы на английском, как на экзамене; объяснения — на языке страницы.
const QUESTIONS = [
  { area: "math", q: "If 3x + 7 = 22, what is the value of 6x − 5?", opts: ["15", "25", "30", "35"], right: 1 },
  { area: "rw", q: "The team's results were ______: three other laboratories repeated the experiment and obtained the same data.", opts: ["tentative", "replicable", "obscure", "premature"], right: 1 },
  { area: "math", q: "A line passes through the points (0, 4) and (2, 10). What is the slope of the line?", opts: ["2", "3", "4", "6"], right: 1 },
];

export function SatQuestion({ t }) {
  const [i, setI] = useState(0);
  const [pick, setPick] = useState(null);
  const q = QUESTIONS[i];
  const done = pick !== null;
  return (
    <div className="pr-quiz">
      <div className="pr-quiz-head">
        <h3>{t.quizTitle}</h3>
        <span className="pr-quiz-area">{t.areas[q.area]} · {i + 1}/{QUESTIONS.length}</span>
      </div>
      <p className="pr-quiz-q" lang="en">{q.q}</p>
      <div className="pr-quiz-opts" role="group" aria-label={t.quizTitle}>
        {q.opts.map((o, k) => {
          const state = !done ? "" : k === q.right ? "is-right" : k === pick ? "is-wrong" : "is-dim";
          return (
            <button key={o} type="button" className={`pr-bubble ${state}`} disabled={done} onClick={() => setPick(k)} aria-pressed={pick === k}>
              <span className="pr-bubble-dot" aria-hidden="true">{"ABCD"[k]}</span>
              <span lang="en">{o}</span>
            </button>
          );
        })}
      </div>
      {done && (
        <div className="pr-quiz-explain" role="status">
          <b>{pick === q.right ? t.right : t.wrong}</b>
          <p>{t.explain[i]}</p>
          <button type="button" className="pr-btn pr-btn-ghost" onClick={() => { setPick(null); setI((i + 1) % QUESTIONS.length); }}>
            {t.next}
          </button>
        </div>
      )}
    </div>
  );
}

// ---------- Labs ----------
const LAB_COLORS = { floor: "#cfe3d8", metal: "#9aa7a2", stand: "#1d4a3b", ink: "#0d3b2e", bob: "#ff7a2f", accent: "#ff7a2f" };
const PLANETS = [["earth", 9.81], ["moon", 1.62], ["mars", 3.71]];

export function LabHero({ t }) {
  const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [length, setLength] = useState(1);
  const [planet, setPlanet] = useState("earth");
  const [playing, setPlaying] = useState(!reduced);
  const g = PLANETS.find(([k]) => k === planet)[1];
  const [params, setParams] = useState(() => ({ colors: LAB_COLORS, length: 1, g: 9.81, playing: !reduced }));
  useEffect(() => { setParams((p) => ({ ...p, length, g, playing })); }, [length, g, playing]);
  const period = 2 * Math.PI * Math.sqrt(length / g);
  const fmt = (n, d = 2) => n.toFixed(d).replace(".", t.decimal);
  return (
    <figure className="pr-visual pr-lab">
      <Scene kind="pendulum" params={params} label={t.sceneLabel} />
      <div className="pr-lab-panel">
        <p className="pr-lab-title">{t.labTitle}</p>
        <label className="pr-lab-range">
          <span>{t.length} <b>{fmt(length)} {t.m}</b></span>
          <input type="range" min="0.25" max="2" step="0.05" value={length} onChange={(e) => setLength(Number(e.target.value))} />
        </label>
        <div className="pr-lab-planets" role="group" aria-label={t.gravity}>
          {PLANETS.map(([k, val]) => (
            <button key={k} type="button" aria-pressed={planet === k} onClick={() => setPlanet(k)}>
              {t.planets[k]}<small>g = {fmt(val)}</small>
            </button>
          ))}
        </div>
        <div className="pr-lab-out">
          <span className="pr-lab-formula">T = 2π√(L / g)</span>
          <output aria-live="polite"><b>{fmt(period)}</b> {t.s}</output>
        </div>
        <button type="button" className="pr-lab-play" onClick={() => setPlaying((p) => !p)}>{playing ? t.pause : t.play}</button>
      </div>
    </figure>
  );
}

const FLOAT_COLORS = {
  liquid: "#ff7a2f", liquid2: "#8b6cff", dnaA: "#4c7dff", dnaB: "#ff7a2f", nucleus: "#ff5d73", orbit: "#7fd8c4", electron: "#ffd23f",
  magnet: "#e8eef0", tipN: "#ff5d5d", tipS: "#4c7dff", oxygen: "#ff5d73", hydrogen: "#ffffff", bond: "#c9d6d2",
};

// Фон первого экрана DaraLabs: парящие предметы
export function LabFloaters({ t }) {
  const [params] = useState(() => ({ colors: FLOAT_COLORS }));
  return <Scene kind="floaters" params={params} label={t.floatLabel} className="pr-floaters" />;
}

// Блок «Попробуйте сами» с маятником
export function LabTry({ t }) {
  return (
    <div className="pr-try-wrap">
      <div className="pr-try-text">
        <h2>{t.tryTitle}</h2>
        <p>{t.tryLead}</p>
      </div>
      <LabHero t={t} />
    </div>
  );
}

// ---------- SAT: «Решите в 3D» ----------
const MATH_COLORS = { navy: 0x13306e, ink: 0x14244f, accent: 0x0059f4, yellow: 0xf4b400, coral: 0xf2545b, green: 0x1a9e5c, gridA: 0x9fb0d8, gridB: 0xdce3f2 };
const EXAMPLE = { a: 1, b: -2, c: -3 };
// Условия на английском, как на экзамене
const LAB_QUESTIONS = {
  fn: "The function f is defined by f(x) = x² − 2x − 3. For what values of x does f(x) = 0?",
  cyl: "A right circular cylinder has a radius of 3 and a volume of 72π. What is the height of the cylinder?",
  box: "A rectangular box measures 3 by 4 by 12. What is the length of the longest diagonal of the box?",
};


function num(n, lang) {
  const r = Math.round(n * 100) / 100;
  const s = String(Math.abs(r));
  return (r < 0 ? "−" : "") + (lang === "en" ? s : s.replace(".", ","));
}
function formula({ a, b, c }, lang) {
  const parts = [];
  const term = (k, x) => {
    if (!k) return;
    const sign = k < 0 ? "−" : "+";
    const abs = Math.abs(k);
    const body = x && abs === 1 ? x : num(abs, lang) + x;
    parts.push(parts.length ? ` ${sign} ${body}` : (k < 0 ? "−" : "") + body);
  };
  term(a, "x²"); term(b, "x"); term(c, "");
  return "f(x) = " + (parts.join("") || "0");
}
const fill = (s, o) => s.replace(/\{(\w)\}/g, (_, k) => o[k]);

function Slider({ label, value, min, max, step, onChange, lang }) {
  return (
    <label className="pr-mlab-slider">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <output>{num(value, lang)}</output>
    </label>
  );
}

export function SatLab({ t: all, lang }) {
  const t = all.lab;
  const [task, setTask] = useState("fn");
  const [k, setK] = useState(EXAMPLE);
  const [shown, setShown] = useState(0); // сколько шагов решения открыто
  const [h, setH] = useState(3);
  const [step, setStep] = useState(0);
  const isExample = k.a === EXAMPLE.a && k.b === EXAMPLE.b && k.c === EXAMPLE.c;
  const params = useMemo(() => ({ task, ...k, value: h, step, solved: task === "cyl" && h === 8, colors: MATH_COLORS }), [task, k, h, step]);

  let facts = [];
  if (task === "fn") {
    const { a, b, c } = k;
    if (a === 0) facts = [t.fn.line, b ? fill(t.fn.roots, { r: "x = " + num(-c / b, lang) }) : "", fill(t.fn.yint, { c: num(c, lang) })];
    else {
      const d = b * b - 4 * a * c;
      const vx = -b / (2 * a);
      const rs = d < 0 ? [] : [...new Set([(-b - Math.sqrt(d)) / (2 * a), (-b + Math.sqrt(d)) / (2 * a)].map((x) => Math.round(x * 100) / 100))].sort((p, q) => p - q);
      facts = [
        rs.length ? fill(t.fn.roots, { r: rs.map((x) => "x = " + num(x, lang)).join(lang === "en" ? " and " : lang === "kk" ? " және " : " и ") }) : t.fn.noRoots,
        fill(t.fn.vertex, { x: num(vx, lang), y: num(a * vx * vx + b * vx + c, lang) }),
        fill(t.fn.yint, { c: num(c, lang) }),
      ];
    }
  }

  return (
    <div className="pr-mlab">
      <div className="pr-mlab-head">
        <h2>{t.title}</h2>
        <p>{t.lead}</p>
      </div>
      <div className="pr-mlab-tabs" role="tablist" aria-label={t.title}>
        {Object.entries(t.tabs).map(([id, name]) => (
          <button key={id} type="button" role="tab" aria-selected={task === id} className={task === id ? "is-on" : ""} onClick={() => setTask(id)}>{name}</button>
        ))}
      </div>

      <div className="pr-mlab-task">
        <p className="pr-mlab-q" lang="en">{LAB_QUESTIONS[task]}</p>
        {task === "fn" && (
          <div className="pr-mlab-steps">
            <ol>
              {t.fn.steps.slice(0, shown).map((s) => <li key={s}>{s}</li>)}
            </ol>
            {shown < t.fn.steps.length
              ? <button type="button" className="pr-btn pr-btn-ghost" onClick={() => { setShown(shown + 1); setK(EXAMPLE); }}>{t.fn.next}</button>
              : <p className="pr-mlab-done" role="status">✓</p>}
          </div>
        )}
        {task === "box" && (
          <div className="pr-mlab-steps">
            <ol>{t.box.read.slice(0, step).map((s) => <li key={s}>{s}</li>)}</ol>
            {step < 2
              ? <button type="button" className="pr-btn pr-btn-ghost" onClick={() => setStep(step + 1)}>{t.box.steps[step]}</button>
              : <p className="pr-mlab-done" role="status">{t.box.solved}</p>}
            {step > 0 && <button type="button" className="pr-mlab-link" onClick={() => setStep(0)}>{t.again}</button>}
          </div>
        )}
      </div>

      <div className="pr-mlab-stage">
        <div className="pr-mlab-view">
          <Scene kind="mathLab" params={params} label={t.sceneLabel} />
          <span className="pr-mlab-hint">{t.dragHint}</span>
        </div>
        <div className="pr-mlab-panel">
          {task === "fn" && (
            <>
              <h3>{t.fn.draw}</h3>
              <p className="pr-mlab-formula">{formula(k, lang)}</p>
              <Slider label={t.fn.coef + " a"} value={k.a} min={-2} max={2} step={0.5} lang={lang} onChange={(a) => setK({ ...k, a })} />
              <Slider label={t.fn.coef + " b"} value={k.b} min={-6} max={6} step={1} lang={lang} onChange={(b) => setK({ ...k, b })} />
              <Slider label={t.fn.coef + " c"} value={k.c} min={-8} max={8} step={1} lang={lang} onChange={(c) => setK({ ...k, c })} />
              <ul className="pr-mlab-facts" aria-live="polite">{facts.filter(Boolean).map((f) => <li key={f}>{f}</li>)}</ul>
              {!isExample && <button type="button" className="pr-mlab-link" onClick={() => setK(EXAMPLE)}>{t.fn.example}</button>}
            </>
          )}
          {task === "cyl" && (
            <>
              <Slider label={t.cyl.slider} value={h} min={1} max={12} step={1} lang={lang} onChange={setH} />
              <p className="pr-mlab-formula">{fill(t.cyl.read, { v: 9 * h })}</p>
              <p className={h === 8 ? "pr-mlab-done" : "pr-mlab-note"} role="status">{h === 8 ? t.cyl.solved : t.cyl.hint}</p>
            </>
          )}
          {task === "box" && <p className="pr-mlab-note">{t.box.hint}</p>}
        </div>
      </div>
    </div>
  );
}
