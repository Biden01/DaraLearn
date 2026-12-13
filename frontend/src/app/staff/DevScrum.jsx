// Scrum-ритуалы рядом с доской: графики (burndown, velocity), daily stand-up, ретроспектива спринта.
import { useEffect, useState } from "react";
import { api } from "../api.js";
import { Icon, Loading, useApp } from "../ui.jsx";

const W = 480, H = 220, PAD = { l: 34, r: 10, t: 16, b: 30 }; // координаты SVG; ширину растягивает CSS
const fmtDay = (iso, lang) => new Date(`${iso}T00:00:00`).toLocaleDateString(lang === "kk" ? "kk-KZ" : "ru-RU", { day: "numeric", month: "short" });
const addDays = (iso, n) => {
  const x = new Date(`${iso}T00:00:00`);
  x.setDate(x.getDate() + n);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};

/* ---------- Графики ---------- */

export function DevCharts({ sprints }) {
  const { t, lang } = useApp();
  const d = t.dev;
  const [bd, setBd] = useState(null);
  useEffect(() => { api("/dev/burndown").then(setBd).catch(() => setBd({ error: true })); }, [sprints]);
  if (!bd) return <Loading />;
  return (
    <div className="dev-charts">
      <section className="card">
        <div className="card-title">{d.burndown}</div>
        <div className="muted small" style={{ marginBottom: 10 }}>{d.burndownHint}</div>
        {bd.error ? <p className="muted">{t.error}</p> : <Burndown bd={bd} d={d} lang={lang} />}
      </section>
      <section className="card">
        <div className="card-title">{d.velocity}</div>
        <div className="muted small" style={{ marginBottom: 10 }}>{d.velocityHint}</div>
        <Velocity sprints={sprints} d={d} />
      </section>
    </div>
  );
}

function Burndown({ bd, d, lang }) {
  if (!bd.scope) return <p className="muted">{d.noScope}</p>;
  // ось X: дни спринта; если спринт затянулся дольше типичной длины — растягиваем ось
  const span = Math.max(bd.length, bd.days.length - 1, 1);
  const x = (i) => PAD.l + (i / span) * (W - PAD.l - PAD.r);
  const y = (v) => PAD.t + (1 - v / bd.scope) * (H - PAD.t - PAD.b);
  const actual = bd.days.map((p, i) => `${x(i)},${y(p.remaining)}`).join(" ");
  const last = bd.days[bd.days.length - 1];
  const ideal = Math.max(0, bd.scope * (1 - (bd.days.length - 1) / bd.length)); // где «надо» быть сегодня
  const ticks = [0, Math.round(span / 2), span];
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} className="dev-chart" role="img"
        aria-label={d.burndownAria(last.remaining, bd.scope)}>
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(bd.scope * f)} y2={y(bd.scope * f)} className="grid" />
            <text x={PAD.l - 6} y={y(bd.scope * f) + 4} textAnchor="end">{Math.round(bd.scope * f)}</text>
          </g>
        ))}
        {ticks.map((i, k) => (
          <text key={i} x={x(i)} y={H - 8} textAnchor={k === 0 ? "start" : k === ticks.length - 1 ? "end" : "middle"}>
            {fmtDay(addDays(bd.start, i), lang)}
          </text>
        ))}
        <line x1={x(0)} y1={y(bd.scope)} x2={x(bd.length)} y2={y(0)} className="ideal" />
        <polyline points={actual} className="actual" />
        {bd.days.map((p, i) => <circle key={p.day} cx={x(i)} cy={y(p.remaining)} r={i === bd.days.length - 1 ? 4.5 : 2.5} className="dot" />)}
      </svg>
      <div className="row dev-legend">
        <span><i className="sw actual" />{d.remaining}: <b>{last.remaining}</b> {d.pt}</span>
        <span><i className="sw ideal" />{d.ideal}: {Math.round(ideal)} {d.pt}</span>
        <span className={last.remaining > ideal ? "dev-behind" : "dev-ahead"}>
          {last.remaining > ideal ? d.behind : d.onTrack}
        </span>
      </div>
    </>
  );
}

function Velocity({ sprints, d }) {
  const list = [...sprints].slice(0, 8).reverse(); // старые слева
  if (!list.length) return <p className="muted">{d.noSprints}</p>;
  const max = Math.max(...list.map((s) => s.points), 1);
  const recent = sprints.slice(0, 3);
  const avg = recent.reduce((a, s) => a + s.points, 0) / recent.length;
  const bw = (W - PAD.l - PAD.r) / list.length;
  const y = (v) => PAD.t + (1 - v / max) * (H - PAD.t - PAD.b);
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} className="dev-chart" role="img" aria-label={d.velocityAria(Math.round(avg))}>
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(max * f)} y2={y(max * f)} className="grid" />
            <text x={PAD.l - 6} y={y(max * f) + 4} textAnchor="end">{Math.round(max * f)}</text>
          </g>
        ))}
        {list.map((s, i) => {
          const bx = PAD.l + i * bw + bw * 0.2, h = H - PAD.b - y(s.points);
          return (
            <g key={s.sprint}>
              <rect x={bx} y={y(s.points)} width={bw * 0.6} height={Math.max(h, 0)} rx="4" className="vbar" />
              <text x={bx + bw * 0.3} y={y(s.points) - 5} textAnchor="middle" className="val">{s.points}</text>
              <text x={bx + bw * 0.3} y={H - 8} textAnchor="middle">#{s.sprint}</text>
            </g>
          );
        })}
        <line x1={PAD.l} x2={W - PAD.r} y1={y(avg)} y2={y(avg)} className="avg" />
      </svg>
      <div className="row dev-legend">
        <span><i className="sw vbar" />{d.donePoints}</span>
        <span><i className="sw avg" />{d.avg3}: <b>{Math.round(avg)}</b> {d.pt}</span>
      </div>
      <p className="muted small" style={{ margin: "8px 0 0" }}>{d.planHint(Math.round(avg))}</p>
    </>
  );
}

/* ---------- Daily stand-up ---------- */

export function DevStandup() {
  const { t, lang, toast } = useApp();
  const d = t.dev;
  const [day, setDay] = useState(null); // null — сегодня
  const [data, setData] = useState(null);
  const [form, setForm] = useState({ yesterday: "", today: "", blockers: "" });
  const [saving, setSaving] = useState(false);

  const load = (dd) => api(`/dev/standup${dd ? `?day=${dd}` : ""}`).then((r) => {
    setData(r);
    const mine = r.entries.find((e) => e.member === r.me);
    setForm({ yesterday: mine?.yesterday ?? "", today: mine?.today ?? "", blockers: mine?.blockers ?? "" });
  }).catch(() => toast(t.error));
  useEffect(() => { load(day); }, [day]);
  if (!data) return <Loading />;

  const isToday = data.day === data.today;
  const editable = isToday && data.me;
  const byMember = Object.fromEntries(data.entries.map((e) => [e.member, e]));
  const blockers = data.entries.filter((e) => e.blockers);

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try { await api("/dev/standup", { method: "PUT", body: form }); toast(d.saved); load(day); }
    catch { toast(t.error); } finally { setSaving(false); }
  };

  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="row between" style={{ flexWrap: "wrap", gap: 10 }}>
        <div className="row" style={{ gap: 6 }}>
          <button className="btn sm ghost" onClick={() => setDay(addDays(data.day, -1))} aria-label={d.prevDay}><Icon n="chevl" s={14} /></button>
          <b style={{ minWidth: 120, textAlign: "center" }}>{isToday ? d.today : fmtDay(data.day, lang)}</b>
          <button className="btn sm ghost" onClick={() => setDay(addDays(data.day, 1))} disabled={isToday} aria-label={d.nextDay}><Icon n="chev" s={14} /></button>
          {!isToday && <button className="btn sm ghost" onClick={() => setDay(null)}>{d.today}</button>}
        </div>
        <span className="muted small">{d.filled(data.entries.length, data.team.length)}</span>
      </div>

      {blockers.length > 0 && (
        <div className="card dev-blockers">
          <b>{d.blockersTitle}</b>
          {blockers.map((e) => <div key={e.member}><span className={`dev-ava m-${e.member}`}>{e.member[0].toUpperCase()}</span> {e.member}: {e.blockers}</div>)}
        </div>
      )}

      {editable && (
        <form className="card stack" style={{ gap: 10 }} onSubmit={save}>
          <div className="card-title">{d.myStandup}</div>
          <label className="field">{d.yesterday}<textarea rows={2} maxLength={3000} value={form.yesterday} onChange={(e) => setForm({ ...form, yesterday: e.target.value })} /></label>
          <label className="field">{d.todayPlan}<textarea rows={2} maxLength={3000} value={form.today} onChange={(e) => setForm({ ...form, today: e.target.value })} /></label>
          <label className="field">{d.blockers}<textarea rows={2} maxLength={3000} value={form.blockers} placeholder={d.blockersPh} onChange={(e) => setForm({ ...form, blockers: e.target.value })} /></label>
          <div><button className="btn sm" disabled={saving || !(form.yesterday.trim() || form.today.trim() || form.blockers.trim())}>{d.save}</button></div>
        </form>
      )}
      {isToday && !data.me && <p className="muted small">{d.notInTeam}</p>}

      <div className="dev-standups">
        {data.team.map((m) => {
          const e = byMember[m];
          return (
            <article key={m} className={`card dev-standup ${e ? "" : "empty"}`}>
              <div className="row" style={{ gap: 8, marginBottom: 8 }}>
                <span className={`dev-ava m-${m}`}>{m[0].toUpperCase()}</span><b>{m}</b>
              </div>
              {e ? (
                <>
                  {e.yesterday && <p><span className="muted small">{d.yesterday}</span><br />{e.yesterday}</p>}
                  {e.today && <p><span className="muted small">{d.todayPlan}</span><br />{e.today}</p>}
                  {e.blockers && <p className="dev-blocker"><span className="small">{d.blockers}</span><br />{e.blockers}</p>}
                </>
              ) : <p className="muted small">{d.noEntry}</p>}
            </article>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- Ретроспектива ---------- */

export function DevRetro({ sprints, initial, onSaved }) {
  const { t, toast } = useApp();
  const d = t.dev;
  const [n, setN] = useState(initial ?? sprints[0]?.sprint ?? null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (initial) setN(initial); }, [initial]);
  useEffect(() => {
    if (n == null) return;
    setForm(null);
    api(`/dev/sprints/${n}/retro`).then((r) => setForm({ good: r.good, improve: r.improve, actions: r.actions }))
      .catch(() => toast(t.error));
  }, [n]);
  if (!sprints.length) return <p className="muted">{d.noSprints}</p>;

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try { await api(`/dev/sprints/${n}/retro`, { method: "PUT", body: form }); toast(d.saved); onSaved?.(); }
    catch { toast(t.error); } finally { setSaving(false); }
  };
  const sp = sprints.find((s) => s.sprint === n);
  const field = (k, title, ph) => (
    <label className={`field dev-retro-${k}`}>{title}
      <textarea rows={4} maxLength={5000} value={form[k]} placeholder={ph} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
    </label>
  );
  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
        {sprints.map((s) => (
          <button key={s.sprint} className={`chip ${s.sprint === n ? "on" : ""}`} onClick={() => setN(s.sprint)}>
            {d.sprint(s.sprint)}{s.has_retro ? " ✓" : ""}
          </button>
        ))}
      </div>
      {sp && <div className="muted small">{d.sprintSummary(sp.tasks, sp.points)}</div>}
      {!form ? <Loading /> : (
        <form className="card stack" style={{ gap: 12 }} onSubmit={save}>
          <div className="dev-retro">
            {field("good", d.retroGood, d.retroGoodPh)}
            {field("improve", d.retroImprove, d.retroImprovePh)}
            {field("actions", d.retroActions, d.retroActionsPh)}
          </div>
          <div><button className="btn sm" disabled={saving}>{d.save}</button></div>
        </form>
      )}
    </div>
  );
}
