import { useState } from "react";
import { api } from "../api.js";
import { Icon, useApp } from "../ui.jsx";

// Недельные цели команды: у каждого свой список на неделю и галочки.
// Галочку ставит не человек, а проверка на сервере: коммиты [dev-<id>] в main, CI и ИИ;
// дизайн и контент подтверждает другой участник команды.

const addDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const fmt = (iso, lang) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(lang === "kk" ? "kk-KZ" : "ru-RU",
  { day: "numeric", month: "short", timeZone: "UTC" });
const ICON = { done: "check", failed: "x", checking: "clock", manual: "eye" };

export function CheckBox({ state, d }) {
  return (
    <span className={`dev-check s-${state || "empty"}`} title={d.check.states[state || "empty"]}>
      {ICON[state] && <Icon n={ICON[state]} s={14} />}
    </span>
  );
}

export default function DevWeek({ tasks, team, me, thisWeek, onTask }) {
  const { t, lang, toast } = useApp();
  const d = t.dev;
  const c = d.check;
  const [week, setWeek] = useState(thisWeek);
  const [open, setOpen] = useState(null); // id задачи, для которой пишем отчёт
  const [evidence, setEvidence] = useState("");
  const [busy, setBusy] = useState(false);

  const mine = tasks.filter((x) => x.week === week);
  const noWeek = tasks.filter((x) => !x.week && x.column !== "done").length;

  const call = async (x, path, body) => {
    setBusy(true);
    try {
      const r = await api(`/dev/tasks/${x.id}/${path}`, { method: "POST", body: body || {} });
      onTask(r);
      return true;
    } catch (e) {
      toast(e?.status === 403 ? c.forbidden : t.error);
      return false;
    } finally { setBusy(false); }
  };
  const send = async (x) => {
    if (await call(x, "claim", { evidence })) { setOpen(null); setEvidence(""); toast(c.sent); }
  };

  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="row between" style={{ flexWrap: "wrap", gap: 10 }}>
        <div className="row" style={{ gap: 6 }}>
          <button className="btn sm ghost" onClick={() => setWeek(addDays(week, -7))} aria-label={c.prev}><Icon n="chevl" s={14} /></button>
          <b style={{ minWidth: 150, textAlign: "center" }}>{fmt(week, lang)} – {fmt(addDays(week, 6), lang)}</b>
          <button className="btn sm ghost" onClick={() => setWeek(addDays(week, 7))} aria-label={c.next}><Icon n="chev" s={14} /></button>
          {week !== thisWeek && <button className="btn sm ghost" onClick={() => setWeek(thisWeek)}>{c.thisWeek}</button>}
        </div>
        {noWeek > 0 && <span className="muted small">{c.noWeek(noWeek)}</span>}
      </div>
      <p className="muted small" style={{ margin: 0 }}>{c.how}</p>

      <div className="dev-week">
        {team.map((m) => {
          const list = mine.filter((x) => x.assignee === m).sort((a, b) => a.position - b.position);
          const ok = list.filter((x) => x.check_state === "done");
          const pts = (l) => l.reduce((s, x) => s + x.points, 0);
          return (
            <section key={m} className={`card dev-week-col ${m === me ? "me" : ""}`}>
              <div className="row between" style={{ marginBottom: 8 }}>
                <span className="row" style={{ gap: 8 }}><span className={`dev-ava m-${m}`}>{m[0].toUpperCase()}</span><b>{m}</b></span>
                <span className="muted small">{ok.length}/{list.length} · {pts(ok)}/{pts(list)} {d.pt}</span>
              </div>
              {list.length > 0 && <div className="bar" style={{ marginBottom: 10 }}><span style={{ width: `${(ok.length / list.length) * 100}%` }} /></div>}
              {!list.length && <p className="muted small">{c.empty}</p>}
              {list.map((x) => {
                const own = me && x.assignee === me;
                const canClaim = own && ["", "failed"].includes(x.check_state);
                return (
                  <div key={x.id} className={`dev-goal s-${x.check_state || "empty"}`}>
                    <div className="row" style={{ gap: 10, alignItems: "flex-start" }}>
                      {canClaim ? (
                        <button className="dev-check-btn" onClick={() => { setOpen(open === x.id ? null : x.id); setEvidence(x.check_evidence || ""); }}
                          aria-label={c.claim} aria-expanded={open === x.id}><CheckBox state={x.check_state} d={d} /></button>
                      ) : <CheckBox state={x.check_state} d={d} />}
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="dev-goal-title"><span className="muted">#{x.id}</span> {x.title}</div>
                        {x.check_note && <div className="dev-goal-note">{x.check_note}</div>}
                        {x.check_state === "checking" && <div className="dev-goal-note">{c.checking}</div>}
                      </div>
                      {x.points > 0 && <span className="badge gray">{x.points}</span>}
                    </div>

                    {open === x.id && canClaim && (
                      <div className="stack" style={{ gap: 8, marginTop: 8 }}>
                        <span className="muted small">{x.label === "design" || x.label === "content" ? c.hintManual : c.hintCode(x.id)}</span>
                        <textarea rows={3} maxLength={2000} value={evidence} placeholder={c.evidencePh} onChange={(e) => setEvidence(e.target.value)} />
                        <div className="row" style={{ gap: 6 }}>
                          <button className="btn sm" disabled={busy} onClick={() => send(x)}>{c.send}</button>
                          <button className="btn sm ghost" onClick={() => setOpen(null)}>{d.cancel}</button>
                        </div>
                      </div>
                    )}

                    <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                      {own && ["failed", "manual"].includes(x.check_state) && (
                        <button className="btn sm ghost" disabled={busy} onClick={() => call(x, "uncheck")}>{c.uncheck}</button>)}
                      {me && x.check_state === "failed" && (
                        <button className="btn sm ghost" disabled={busy} onClick={() => call(x, "recheck")}>{c.recheck}</button>)}
                      {me && !own && x.check_state === "manual" && <>
                        <button className="btn sm" disabled={busy} onClick={() => call(x, "review", { ok: true })}>{c.approve}</button>
                        <button className="btn sm ghost" disabled={busy} onClick={() => {
                          const note = window.prompt(c.rejectWhy);
                          if (note !== null) call(x, "review", { ok: false, note });
                        }}>{c.reject}</button>
                      </>}
                      {x.check_evidence && x.check_state && <details className="small muted"><summary>{c.report}</summary><div style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{x.check_evidence}</div></details>}
                    </div>
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>
    </div>
  );
}
