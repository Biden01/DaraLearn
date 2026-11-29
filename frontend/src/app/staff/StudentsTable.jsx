// Таблица учеников для учителя и куратора: показатели за 7 / 30 дней по четырём критериям
// (активность, успеваемость, скорость, доверие) с оценкой по каждому. Данные — /state/table (backend: state/table.py).
import { useEffect, useMemo, useState } from "react";
import { api } from "../api.js";
import { Crumb, Icon, Loading, useApp } from "../ui.jsx";

const CRIT = ["activity", "success", "speed", "trust"];
const RANK = { bad: 0, ok: 1, none: 2, good: 3 };

const hm = (sec, u) => {
  if (!sec) return `0 ${u.min}`;
  const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
  return h ? `${h} ${u.h} ${String(m).padStart(2, "0")} ${u.min}` : `${m || "<1"} ${u.min}`;
};
const secs = (s, u) => (s == null ? "—" : s >= 60 ? `${Math.floor(s / 60)} ${u.min} ${s % 60} ${u.s}` : `${s} ${u.s}`);
const bads = (r) => CRIT.filter((k) => r.grades[k] === "bad").length;
const pc = (v) => (v == null ? "—" : `${Math.round(v * 100)}%`);

// колонки: [ключ, критерий, значение для сортировки, ячейка, подсказка]
function columns(tb, days) {
  const c = tb.cols, h = tb.hint;
  return [
    ["site", "activity", (r) => r.activity.site_seconds, (r) => hm(r.activity.site_seconds, tb.u), h.site],
    ["days", "activity", (r) => r.activity.active_days, (r) => tb.outOf(r.activity.active_days, days)],
    ["answers", "activity", (r) => r.activity.answers, (r) => r.activity.answers, h.answers],
    ["perDay", "activity", (r) => r.activity.per_day, (r) => r.activity.per_day || "—", h.perDay],
    ["progress", "success", (r) => r.success.percent, (r) => `${r.success.percent}%`],
    ["accuracy", "success", (r) => r.success.accuracy ?? -1, (r) => pc(r.success.accuracy), h.accuracy],
    ["gaps", "success", (r) => r.success.gaps, (r) => r.success.gaps || "—"],
    ["avg", "speed", (r) => r.speed.avg_seconds ?? -1, (r) => secs(r.speed.avg_seconds, tb.u), h.avg],
    ["fast", "speed", (r) => r.speed.fast_share ?? -1, (r) => pc(r.speed.fast_share)],
    ["level", "trust", (r) => RANK[{ high: "good", medium: "ok", low: "bad", insufficient: "none" }[r.trust.level]], null],
    ["away", "trust", (r) => r.trust.away_runs, (r) => (r.trust.runs ? tb.outOf(r.trust.away_runs, r.trust.runs) : "—"), h.away],
  ].map(([k, crit, val, cell, hint]) => ({ k, crit, val, cell, hint, label: c[k] }));
}

function toCsv(rows, cols, tb, t) {
  const head = [tb.cols.student, tb.cols.klass, ...cols.map((x) => `${tb.crit[x.crit]}: ${x.label}`), ...CRIT.map((k) => tb.crit[k])];
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = rows.map((r) => [r.name, r.class_name,
    ...cols.map((x) => (x.k === "level" ? tb.level[r.trust.level] : x.cell(r))),
    ...CRIT.map((k) => tb.grade[r.grades[k]])].map(esc).join(";"));
  return "﻿" + [head.map(esc).join(";"), ...lines].join("\n");
}

export default function StudentsTable() {
  const { t } = useApp();
  const tb = t.tbl;
  const [days, setDays] = useState(7);
  const [d, setD] = useState(null);
  const [cls, setCls] = useState("");
  const [q, setQ] = useState("");
  const [only, setOnly] = useState("all");
  const [sort, setSort] = useState({ k: "attention", dir: 1 });
  useEffect(() => { setD(null); api(`/state/table?days=${days}`).then(setD).catch(() => setD(false)); }, [days]);
  const cols = useMemo(() => columns(tb, days), [tb, days]);

  if (d === null) return <Loading />;
  if (d === false) return <p className="muted">{t.error}</p>;

  const scope = d.students.filter((r) => !cls || String(r.class_id) === cls);
  const col = cols.find((x) => x.k === sort.k);
  const list = scope
    .filter((r) => !q || r.name.toLowerCase().includes(q.toLowerCase()))
    .filter((r) => only === "all" || (only === "any" ? CRIT.some((k) => r.grades[k] === "bad") : r.grades[only] === "bad"))
    .sort((a, b) => {
      if (sort.k === "name") return sort.dir * a.name.localeCompare(b.name);
      if (sort.k === "attention") return bads(b) - bads(a) || a.name.localeCompare(b.name);
      if (CRIT.includes(sort.k)) return sort.dir * (RANK[a.grades[sort.k]] - RANK[b.grades[sort.k]]);
      return sort.dir * (col.val(a) - col.val(b));
    });
  const sortBy = (k) => setSort((s) => ({ k, dir: s.k === k ? -s.dir : k === "name" ? 1 : -1 }));
  const arrow = (k) => (sort.k === k ? (sort.dir > 0 ? " ▲" : " ▼") : "");

  const download = () => {
    const blob = new Blob([toCsv(list, cols, tb, t)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `students-${d.today}-${days}d.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="tbl-page">
      <Crumb items={[[tb.title]]} />
      <h1>{tb.title}</h1>
      <p className="subtitle">{tb.sub}</p>

      <div className="tbl-crits">
        {CRIT.map((k) => {
          const n = (g) => scope.filter((r) => r.grades[k] === g).length;
          return (
            <button key={k} className={`card tbl-crit ${only === k ? "on" : ""}`} onClick={() => setOnly(only === k ? "all" : k)}>
              <div className="card-title" style={{ margin: 0 }}>{tb.crit[k]}</div>
              <div className="tbl-counts">
                {["good", "ok", "bad"].map((g) => <span key={g} className={`g-${g}`} title={tb.grade[g]}><b>{n(g)}</b> {tb.grade[g]}</span>)}
              </div>
            </button>
          );
        })}
      </div>

      {!d.students.length ? <div className="card empty muted">{tb.empty}</div> : (
        <div className="card">
          <div className="prog-filters">
            {d.classes.length > 1 && (
              <select value={cls} onChange={(e) => setCls(e.target.value)} aria-label={tb.all}>
                <option value="">{tb.all}</option>{d.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            )}
            <div className="seg" role="group">
              {[7, 30].map((n) => <button key={n} className={days === n ? "on" : ""} onClick={() => setDays(n)}>{tb.period[n]}</button>)}
            </div>
            <label className="search prog-search"><Icon n="search" s={16} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tb.search} aria-label={tb.search} /></label>
            <select value={only} onChange={(e) => setOnly(e.target.value)} aria-label="filter">
              {Object.entries(tb.filter).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            <select className="tbl-sort-sm" value={sort.k} aria-label={tb.sortBy}
              onChange={(e) => setSort({ k: e.target.value, dir: e.target.value === "name" ? 1 : -1 })}>
              {Object.entries(tb.sort).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            <button className="btn ghost sm" onClick={download}><Icon n="doc" s={16} /> {tb.csv}</button>
          </div>
          <p className="muted small" style={{ margin: "0 0 8px" }}>{tb.students(list.length)} · {d.from.slice(8, 10)}.{d.from.slice(5, 7)} – {d.today.slice(8, 10)}.{d.today.slice(5, 7)}</p>

          {list.length > 0 && (
            <div className="tbl-cards">
              {list.map((r) => (
                <a key={`${r.id}-${r.class_id}`} href={`#/student/${r.id}`} className="tbl-card">
                  <div className="tbl-card-top">
                    <div><b>{r.name}</b> <span className="muted small">{r.class_name}</span></div>
                    <Icon n="chev" s={16} />
                  </div>
                  <div className="tbl-card-grid">
                    {CRIT.map((k) => (
                      <div key={k} className={`tbl-cell g-${r.grades[k]}`}>
                        <div className="tbl-cell-h"><span>{tb.crit[k]}</span><em>{tb.grade[r.grades[k]]}</em></div>
                        {cols.filter((x) => x.crit === k).map((x) => (
                          <div key={x.k} className="tbl-kv"><span>{tb.short[x.k] || x.label}</span>
                            <b>{x.k === "level" ? tb.level[r.trust.level] : x.cell(r)}</b></div>
                        ))}
                      </div>
                    ))}
                  </div>
                </a>
              ))}
            </div>
          )}
          {list.length ? (
            <div className="tbl-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th rowSpan={2} className="tbl-name sortable" onClick={() => sortBy("name")}>{tb.cols.student}{arrow("name")}</th>
                    {CRIT.map((k) => (
                      <th key={k} colSpan={cols.filter((x) => x.crit === k).length} className={`tbl-group sortable gh-${k}`} onClick={() => sortBy(k)}>
                        {tb.crit[k]}{arrow(k)}</th>
                    ))}
                  </tr>
                  <tr>
                    {cols.map((x) => (
                      <th key={x.k} className={`sortable ${cols.find((y) => y.crit === x.crit) === x ? "first" : ""}`} onClick={() => sortBy(x.k)}
                        title={typeof x.hint === "function" ? x.hint(d.thresholds.fast_seconds) : x.hint || undefined}>{x.label}{arrow(x.k)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {list.map((r) => (
                    <tr key={`${r.id}-${r.class_id}`} onClick={() => { window.location.hash = `#/student/${r.id}`; }}>
                      <td className="tbl-name"><a href={`#/student/${r.id}`} onClick={(e) => e.stopPropagation()}><b>{r.name}</b></a>
                        <span className="muted small">{r.class_name}</span></td>
                      {cols.map((x) => {
                        const g = r.grades[x.crit];
                        const first = cols.find((y) => y.crit === x.crit) === x;
                        return (
                          <td key={x.k} className={`g-${g} ${first ? "first" : ""}`} title={`${tb.crit[x.crit]}: ${tb.grade[g]}`}>
                            {x.k === "level" ? tb.level[r.trust.level] : x.cell(r)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="muted" style={{ padding: "16px 0 0" }}>{tb.nothing}</p>}

          <div className="tbl-legend small muted">
            <span className="g-good">{tb.grade.good}</span><span className="g-ok">{tb.grade.ok}</span>
            <span className="g-bad">{tb.grade.bad}</span><span className="g-none">{tb.grade.none}</span>
          </div>
          <ul className="muted small tbl-rules">{tb.legend(d.thresholds, days).map((x) => <li key={x}>{x}</li>)}</ul>
        </div>
      )}
    </div>
  );
}
