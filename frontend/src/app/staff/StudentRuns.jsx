import { useEffect, useState } from "react";
import { api } from "../api.js";
import { MathText, useApp } from "../ui.jsx";

// «Как проходил проверки» в карточке ученика: время всего и на каждом задании, уходы со страницы, отметки честности.
// Данные: GET /verification/students/{id}/runs (backend: verification/router.py, integrity.record).
const FAST = 6; // секунд на задание — как FAST_SECONDS_PER_TASK в integrity.py

const dur = (s) => {
  if (s == null) return "—";
  const m = Math.floor(s / 60), r = s % 60;
  return m ? `${m}:${String(r).padStart(2, "0")}` : `${r} с`;
};

export default function StudentRuns({ studentId }) {
  const { t, L } = useApp();
  const [runs, setRuns] = useState(null);
  useEffect(() => { api(`/verification/students/${studentId}/runs`).then(setRuns).catch(() => setRuns([])); }, [studentId]);
  if (runs === null) return null;
  const r = t.trust.runs;
  return (
    <div className="card">
      <p className="card-title" style={{ marginBottom: 4 }}>{r.title}</p>
      <p className="muted small" style={{ margin: "0 0 10px" }}>{r.help}</p>
      {!runs.length && <p className="muted small">{r.empty}</p>}
      {runs.map((run) => (
        <details className="run" key={`${run.kind}-${run.id}`}>
          <summary>
            <div className="row between wrap" style={{ gap: 6 }}>
              <span className="small" style={{ fontWeight: 600 }}>{r.kind[run.kind]} · {L(run.title)}</span>
              <span className="muted small">{new Date(run.finished_at).toLocaleDateString("ru-RU")}{run.score != null ? ` · ${run.score}/${run.total}` : ""}</span>
            </div>
            {run.recorded ? (
              <div className="run-meta small">
                <span>{r.spent}: {dur(run.spent)}{run.time_limit ? ` (${r.limit} ${dur(run.time_limit)})` : ""}</span>
                <span className={run.away_count ? "run-warn" : "muted"}>{run.away_count ? r.away(run.away_count, dur(run.away_seconds)) : r.noAway}</span>
                {run.flags.map((f) => <span key={f} className="trust-badge tr-low">{t.trust.reasons[f] || f}</span>)}
              </div>
            ) : <div className="muted small">{r.noData}</div>}
          </summary>
          {run.tasks.length > 0 && (
            <table className="run-tasks small">
              <thead><tr><th>{r.cols.n}</th><th>{r.cols.q}</th><th>{r.cols.res}</th><th>{r.cols.time}</th><th>{r.cols.away}</th></tr></thead>
              <tbody>
                {run.tasks.map((x, i) => (
                  <tr key={x.task_id}>
                    <td className="run-n">{run.kind === "tutor" ? 7 + i : i + 1}</td>
                    <td className="run-q"><MathText>{L(x.question)}</MathText>{x.repeat && <span className="muted"> · {r.repeat}</span>}</td>
                    <td data-l={r.cols.res} className={x.answered ? (x.correct ? "st-mastered" : "st-gap") : "muted"}>{x.answered ? (x.correct ? r.right : r.wrong) : r.skipped}</td>
                    <td data-l={r.cols.time} className={x.answered && x.seconds != null && x.seconds < FAST ? "run-warn" : ""}>
                      {dur(x.seconds)}{x.answered && x.seconds != null && x.seconds < FAST ? ` · ${r.fast}` : ""}</td>
                    <td data-l={r.cols.away} className={x.away_count ? "run-warn" : "muted"}>{x.away_count ? `${x.away_count}× · ${dur(x.away_seconds)}` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </details>
      ))}
    </div>
  );
}
