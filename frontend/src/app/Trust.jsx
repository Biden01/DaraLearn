import { useEffect, useRef, useState } from "react";
import { useApp } from "./ui.jsx";

// Честность проверки: браузер замечает, что ученик ушёл со страницы теста (другая вкладка, окно, приложение),
// и сколько времени он провёл на каждом задании. Куда именно ушёл — браузер сайту не сообщает.
// Ничего не запрещает — сервер ставит отметку «away», а учитель видит время и уходы по заданиям
// (backend: verification/integrity.py, карточка ученика → «Как проходил проверки»).
//
// Время идёт заданию, которое сейчас на экране: track.show(id) — тест по одному вопросу.
// Если на экране все задания сразу (проверка Tutor), track.answered(id) отдаёт заданию время с прошлого ответа.
const zero = () => ({ seconds: 0, away_count: 0, away_seconds: 0 });

export function useAwayTracker(active) {
  const st = useRef({ count: 0, seconds: 0, since: null, cur: null, seg: Date.now(), tasks: {}, pending: zero() });
  const [count, setCount] = useState(0);
  const bucket = () => {
    const s = st.current;
    if (s.cur == null) return s.pending;
    return (s.tasks[s.cur] ||= zero());
  };
  // время с прошлой отметки — текущему заданию (и уход, если он ещё идёт)
  const flush = () => {
    const s = st.current, now = Date.now();
    const b = bucket();
    b.seconds += (now - s.seg) / 1000;
    s.seg = now;
    if (s.since !== null) {
      const d = (now - s.since) / 1000;
      b.away_seconds += d;
      s.seconds += d;
      s.since = now;
    }
  };
  useEffect(() => {
    if (!active) return;
    st.current.seg = Date.now();
    const leave = () => {
      const s = st.current;
      if (s.since !== null) return;
      flush();
      s.since = Date.now();
      s.count += 1;
      bucket().away_count += 1;
      setCount(s.count);
    };
    const back = () => {
      if (st.current.since === null) return;
      flush();
      st.current.since = null;
    };
    const onVis = () => (document.hidden ? leave() : back());
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("blur", leave);
    window.addEventListener("focus", back);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("blur", leave);
      window.removeEventListener("focus", back);
    };
  }, [active]);
  const show = (id) => {
    if (st.current.cur === id) return;
    flush();
    st.current.cur = id;
  };
  const answered = (id) => {
    flush();
    const s = st.current, p = s.pending, b = (s.tasks[id] ||= zero());
    b.seconds += p.seconds; b.away_count += p.away_count; b.away_seconds += p.away_seconds;
    s.pending = zero();
  };
  const signals = () => {
    flush();
    const s = st.current;
    const tasks = Object.fromEntries(Object.entries(s.tasks).map(([id, b]) => [id, {
      seconds: Math.round(b.seconds), away_count: b.away_count, away_seconds: Math.round(b.away_seconds) }]));
    return { away_count: s.count, away_seconds: Math.round(s.seconds), tasks };
  };
  return { count, signals, show, answered };
}

// Предупреждение на экране проверки.
export function AwayNote({ count }) {
  const { t } = useApp();
  return <p className={`away-note ${count ? "warn" : ""}`} role={count ? "alert" : undefined}>{count ? t.trust.wasAway : t.trust.stayHere}</p>;
}

export function TrustBadge({ trust }) {
  const { t } = useApp();
  if (!trust) return null;
  return <span className={`trust-badge tr-${trust.level}`}>{t.trust.level[trust.level]}</span>;
}

// Причины одной строкой: «Совпадает с ПҚС / БЖБ · Уходил с вкладки во время теста».
export function TrustReasons({ trust, compact }) {
  const { t } = useApp();
  if (!trust?.reasons?.length) return null;
  const pct = (v) => (v == null ? "—" : `${Math.round(v * 100)}%`);
  const nums = !compact && trust.site != null && trust.external != null
    ? ` (${t.trust.site} ${pct(trust.site)}, ${t.trust.external} ${pct(trust.external)})` : "";
  return <span className="trust-why">{trust.reasons.map((r) => t.trust.reasons[r] || r).join(" · ")}{nums}</span>;
}

// Итог по ученику: уровень и сколько навыков на каждом уровне.
export function TrustSummary({ trust, help }) {
  const { t } = useApp();
  if (!trust) return null;
  const c = trust.counts || {};
  return (
    <div className="card trust-card">
      <div className="row between" style={{ gap: 8, flexWrap: "wrap" }}>
        <p className="card-title" style={{ margin: 0 }}>{t.trust.title}</p>
        <TrustBadge trust={trust} />
      </div>
      <div className="trust-counts">
        {["high", "medium", "low"].map((k) => (
          <span key={k} className={`tr-${k}`}><b>{c[k] || 0}</b> {t.trust.level[k]}</span>
        ))}
      </div>
      <p className="muted small" style={{ margin: "10px 0 0" }}>{help}</p>
    </div>
  );
}
