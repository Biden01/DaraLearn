// Две живые иллюстрации лендинга DaraUstaz (по мотивам longhand-notes-landing, см. plotter.jsx):
// - HowSteps: «Үш қадам» — пунктирный путь рисуется при прокрутке, по нему едет листок ҚМЖ; у каждого шага своя анимированная картинка.
// - WritingDesk: рука-плоттер пишет на листке примеры (цифры и знаки — шрифт только латинский), ставит оценку,
//   ждёт, стирает и пишет следующий лист. Работает только пока видна на экране; при reduced-motion — сразу готовый лист.
import { useEffect, useMemo, useRef, useState } from "react";
import { Plotter, layoutText, placeMatrix, shift, useOnScreen, useReducedMotion } from "./plotter.jsx";
import "./ustaz-motion.css";

const RAD = 180 / Math.PI;

function StepArt({ i }) {
  if (i === 0)
    return (
      <g className="um-art">
        <rect x={52} y={22} width={136} height={92} rx={8} className="um-f-card" />
        <path d="M30 128h180l-14-14H44Z" className="um-f-card" />
        <path d="M70 46h70M70 60h90M70 74h52" className="um-thin" />
        <rect x={125} y={66} width={2.4} height={14} className="um-caret um-f-blue" stroke="none" />
        <rect x={142} y={90} width={34} height={12} rx={6} className="um-f-lime" />
      </g>
    );
  if (i === 1)
    return (
      <g className="um-art">
        <rect x={34} y={70} width={150} height={74} rx={3} transform="rotate(-4 109 107)" className="um-f-card" />
        <path d="M54 104c8-12 12 10 20 0s12-10 18 2 10-12 18-4 8 8 14 0" className="um-ink um-scribble" pathLength={1} />
        <path d="M58 124h60" className="um-thin" transform="rotate(-4 109 107)" />
        <path d="M206 -6C206 20 200 30 196 40" className="um-tube-o" strokeWidth={16} />
        <path d="M206 -6C206 20 200 30 196 40" className="um-tube-f" strokeWidth={12} />
        <g className="um-bob">
          <rect x={150} y={36} width={60} height={18} rx={9} transform="rotate(28 196 40)" className="um-f-card" />
          <circle cx={196} cy={40} r={11} className="um-f-lime" />
          <circle cx={150} cy={66} r={8} className="um-f-blue" />
          <path d="M150 66l-18 26" strokeWidth={6} />
          <path d="M132 92l-4 7" strokeWidth={2.2} />
        </g>
      </g>
    );
  return (
    <g className="um-art">
      <rect x={30} y={14} width={150} height={92} rx={6} className="um-f-card" />
      <path d="M105 106v18M80 130h50" />
      <path d="M52 40h60" className="um-thin" />
      {[0, 1, 2, 3].map((k) => <rect key={k} x={56 + k * 28} y={60} width={18} height={36} rx={2} className="um-bar um-f-blue" style={{ animationDelay: `${k * 0.25}s` }} stroke="none" />)}
      {["#e5484d", "#2f6fed", "#e6a700"].map((c, k) => (
        <g key={c} className="um-phone" style={{ animationDelay: `${k * 0.35}s` }}>
          <rect x={150 + k * 26} y={92} width={22} height={38} rx={5} className="um-f-card" />
          <rect x={154 + k * 26} y={100} width={14} height={14} rx={3} fill={c} stroke="none" />
        </g>
      ))}
    </g>
  );
}

export function HowSteps({ steps }) {
  const reduced = useReducedMotion();
  const box = useRef(null);
  const path = useRef(null);
  const mask = useRef(null);
  const rider = useRef(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let raf = 0;
    const run = () => {
      raf = 0;
      const p = path.current;
      if (!p) return;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const f = reduced ? 1 : Math.min(1, Math.max(0, (vh * 0.85 - r.top) / (vh * 0.75)));
      const L = p.getTotalLength();
      if (mask.current) mask.current.style.strokeDashoffset = String(1 - f);
      const a = p.getPointAtLength(L * f);
      const b = p.getPointAtLength(Math.min(L, L * f + 2));
      if (rider.current) {
        rider.current.setAttribute("transform", `translate(${a.x.toFixed(1)} ${a.y.toFixed(1)}) rotate(${(Math.atan2(b.y - a.y, b.x - a.x) * RAD).toFixed(1)})`);
        rider.current.style.opacity = f > 0.01 && f < 0.99 ? "1" : "0";
      }
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(run); };
    run();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => { if (raf) cancelAnimationFrame(raf); window.removeEventListener("scroll", on); window.removeEventListener("resize", on); };
  }, [reduced]);

  const d = "M150 92C260 20 330 20 400 74S560 150 620 92S760 0 810 70S960 140 1080 60";
  return (
    <div ref={box} className="um-steps">
      <svg className="um-path" viewBox="0 0 1200 220" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <mask id="um-pm" maskUnits="userSpaceOnUse" x={-50} y={-100} width={1300} height={400}>
            <path ref={mask} d={d} fill="none" stroke="#fff" strokeWidth={12} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1} />
          </mask>
        </defs>
        <path ref={path} d={d} className="um-dash" mask="url(#um-pm)" vectorEffect="non-scaling-stroke" />
        <g ref={rider} style={{ opacity: 0 }}>
          <g transform="translate(-12 -15)" className="um-art" strokeWidth={1.6}>
            <rect width={24} height={30} rx={3} className="um-f-card" />
            <path d="M5 8h14M5 13h14M5 18h9" className="um-thin" />
            <path d="M16 30h8v-8" className="um-f-lime" />
          </g>
        </g>
      </svg>
      {steps.map(([h, text], i) => (
        <div key={h} className="um-step">
          <svg className="um-step-art" viewBox="0 0 240 170" aria-hidden="true"><StepArt i={i % 3} /></svg>
          <span className="ul-n">0{i + 1}</span>
          <h3>{h}</h3>
          <p>{text}</p>
        </div>
      ))}
    </div>
  );
}

// Листок 360×230 в (70, 150), наклон −3°; плечо руки под потолком справа.
const DESK_GEO = {
  bx: 470, by: -20, l1: 230, l2: 210, bend: 1,
  m: shift(placeMatrix(70, 150, -3), 28, 34),
  park: [300, -40], pen: 46, penAngle: -62,
  tube: "M470 -20C470 -60 490 -90 520 -130", housing: -90, k: 0.85,
};
const SHEETS = [
  { lines: ["3/8 + 2/8 = 5/8", "7 x 8 = 56", "125 : 5 = 25"], grade: "5" },
  { lines: ["a^2 + b^2 = c^2", "3^2 + 4^2 = 5^2", "S = a x b"], grade: "5" },
  { lines: ["H2O, CO2, O2", "6CO2 + 6H2O", "= C6H12O6 + 6O2"], grade: "5" },
];

export function WritingDesk({ label }) {
  const reduced = useReducedMotion();
  const ref = useRef(null);
  const vis = useOnScreen(ref, "0px 0px -15% 0px");
  const [n, setN] = useState(0);
  const [done, setDone] = useState(false);
  const [fade, setFade] = useState(false);
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const sheet = SHEETS[n % SHEETS.length];
  const lay = useMemo(() => layoutText(sheet.lines.map((text) => ({ text })), "casual", 30, 300, 1.45), [sheet]);
  const onDone = () => {
    setDone(true);
    if (reduced) return;
    timers.current.push(setTimeout(() => setFade(true), 2600));
    timers.current.push(setTimeout(() => { setDone(false); setFade(false); setN((x) => x + 1); }, 3200));
  };
  return (
    <div ref={ref} className="um-desk" role="img" aria-label={label}>
      <svg viewBox="0 -140 560 510">
        <Plotter
          geo={DESK_GEO}
          strokes={lay.strokes}
          ink="#1f3fd1"
          width={2.4}
          rate={210}
          active={vis.now}
          reduced={reduced}
          epoch={n}
          fade={fade}
          onDone={onDone}
          paper={
            <g>
              <rect x={-28} y={-34} width={360} height={230} rx={10} className="um-sheet" />
              {[0, 1, 2, 3].map((k) => <path key={k} d={`M-8 ${27 + k * 43.5}H312`} className="um-rule" />)}
              <path d="M-4 -34V196" className="um-margin" />
            </g>
          }
          over={
            <g className={`um-grade ${(done || reduced) && !fade ? "on" : ""}`} transform="translate(292 156) rotate(-8)">
              <circle r={26} />
              <text y={10} textAnchor="middle">{sheet.grade}</text>
            </g>
          }
        />
      </svg>
    </div>
  );
}
