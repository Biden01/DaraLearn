// Эффекты лендингов: печатающийся текст, бегущая строка, слова, проявляющиеся при прокрутке,
// карточки с наклоном и подсветкой под курсором, «магнитные» кнопки, 3D-макет, который выпрямляется при прокрутке.
import { useEffect, useRef, useState } from "react";

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Прогресс прокрутки элемента в CSS-переменную --p (0 — элемент только показался снизу, 1 — дошёл до верха).
// Пишем прямо в style, без перерисовки React.
export function useScrollVar(ref, { start = 1, end = 0.25 } = {}) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (reduced()) { el.style.setProperty("--p", "1"); return undefined; }
    let raf = 0;
    const tick = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const h = window.innerHeight;
      const p = (h * start - r.top) / (h * (start - end));
      el.style.setProperty("--p", Math.max(0, Math.min(1, p)).toFixed(4));
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(tick); };
    tick();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", on); cancelAnimationFrame(raf); };
  }, [ref, start, end]);
}

export function Typed({ prefix, words }) {
  const [text, setText] = useState(words[0]);
  useEffect(() => {
    if (reduced()) { setText(words[0]); return undefined; }
    let i = 0, n = words[0].length, dir = -1, timer;
    const step = () => {
      const w = words[i];
      if (dir < 0 && n === 0) { i = (i + 1) % words.length; dir = 1; }
      else if (dir > 0 && n === words[i].length) { dir = -1; timer = setTimeout(step, 1600); return; }
      n += dir;
      setText(words[i].slice(0, n));
      timer = setTimeout(step, dir > 0 ? 55 : 28);
    };
    timer = setTimeout(step, 1800);
    return () => clearTimeout(timer);
  }, [words]);
  return (
    <p className="pr-typed">
      <span className="pr-typed-pre">{prefix}</span>{" "}
      <span className="pr-typed-word" aria-hidden="true">{text}<i className="pr-caret" /></span>
      <span className="pr-sr">{words.join(", ")}</span>
    </p>
  );
}

export function Marquee({ items }) {
  const row = items.map((x, i) => <li key={i}>{x}</li>);
  return (
    <div className="pr-marquee" role="presentation">
      <ul>{row}</ul>
      <ul aria-hidden="true">{row}</ul>
    </div>
  );
}

// Крупная фраза: слова темнеют по мере прокрутки (как на mobbin.com)
export function ScrollWords({ text }) {
  const ref = useRef(null);
  useScrollVar(ref, { start: 0.9, end: 0.35 });
  const words = text.split(" ");
  return (
    <p ref={ref} className="pr-words" style={{ "--n": words.length }}>
      {words.map((w, i) => <span key={i} style={{ "--i": i }}>{w} </span>)}
    </p>
  );
}

// Наклон за курсором + пятно света; на сенсорных экранах просто карточка
export function Tilt({ className = "", children, max = 6 }) {
  const ref = useRef(null);
  const move = (e) => {
    const el = ref.current;
    if (!el || e.pointerType === "touch" || reduced()) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    el.style.setProperty("--rx", `${(0.5 - y) * max}deg`);
    el.style.setProperty("--ry", `${(x - 0.5) * max}deg`);
    el.style.setProperty("--mx", `${x * 100}%`);
    el.style.setProperty("--my", `${y * 100}%`);
  };
  const leave = () => { const el = ref.current; if (el) { el.style.setProperty("--rx", "0deg"); el.style.setProperty("--ry", "0deg"); } };
  return <div ref={ref} className={`pr-tilt ${className}`} onPointerMove={move} onPointerLeave={leave}>{children}</div>;
}

// Кнопка, которая тянется к курсору
export function Magnetic({ children }) {
  const ref = useRef(null);
  const move = (e) => {
    const el = ref.current;
    if (!el || e.pointerType === "touch" || reduced()) return;
    const r = el.getBoundingClientRect();
    el.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.22}px, ${(e.clientY - r.top - r.height / 2) * 0.3}px)`;
  };
  const leave = () => { if (ref.current) ref.current.style.transform = ""; };
  return <span ref={ref} className="pr-magnet" onPointerMove={move} onPointerLeave={leave}>{children}</span>;
}

// Экран продукта в рамке: при прокрутке встаёт из наклона в ровное положение
export function DeviceMock({ title, lead, caption, children }) {
  const ref = useRef(null);
  useScrollVar(ref, { start: 1, end: 0.45 });
  return (
    <div className="pr-mock" ref={ref}>
      <div className="pr-mock-text">
        <h2>{title}</h2>
        <p>{lead}</p>
      </div>
      <div className="pr-mock-stage">
        <div className="pr-mock-frame">
          <div className="pr-mock-bar" aria-hidden="true"><i /><i /><i /></div>
          <div className="pr-mock-screen">{children}</div>
        </div>
      </div>
      <p className="pr-mock-cap">{caption}</p>
    </div>
  );
}
