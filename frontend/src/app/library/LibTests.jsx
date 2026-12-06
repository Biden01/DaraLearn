// Тесты учителя DaraUstaz: каталог (все / мои), карточка теста (вопросы, ссылка ученикам, результаты), редактор.
// Ученик проходит тест по ссылке /t/<код> без аккаунта (src/public/TakeTest.jsx).
import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { Crumb, Icon, Loading, useApp } from "../ui.jsx";
import { subjectOptions } from "./Ai.jsx";

const qs = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== "")).toString();
const dmy = (iso) => (iso ? iso.slice(0, 10).split("-").reverse().join(".") : "");
const mmss = (s) => (s == null ? "—" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);

export default function LibTests() {
  const { t, route } = useApp();
  const l = t.ul.lt;
  const tab = route.param === "mine" ? "mine" : "all";
  const [q, setQ] = useState("");
  const [subject, setSubject] = useState("");
  const [data, setData] = useState(null);
  const [more, setMore] = useState(false);
  const seq = useRef(0);
  const params = (skip = 0) => qs({ q: q.trim(), subject, mine: tab === "mine" ? "true" : undefined, limit: 30, skip });
  useEffect(() => {
    const n = ++seq.current;
    setData(null);
    const id = setTimeout(() => api(`/library/tests?${params()}`).then((d) => n === seq.current && setData(d)).catch(() => n === seq.current && setData(false)), 300);
    return () => clearTimeout(id);
  }, [q, subject, tab]); // eslint-disable-line react-hooks/exhaustive-deps
  const loadMore = async () => {
    setMore(true);
    try { const d = await api(`/library/tests?${params(data.items.length)}`); setData((x) => ({ ...x, items: [...x.items, ...d.items] })); }
    finally { setMore(false); }
  };
  const subjName = (s) => t.ul.subj[s] || s;

  return (
    <div className="lt-page">
      <Crumb items={[[l.title]]} />
      <div className="page-head">
        <div><h1>{l.title}</h1><p className="subtitle">{l.sub}</p></div>
        <div className="row" style={{ flexWrap: "wrap" }}>
          <a className="btn ghost" href="#/ltestedit/new"><Icon n="plus" s={16} /> {l.create}</a>
          <a className="btn" href="#/aitool/test"><Icon n="spark" s={16} /> {l.fromAi}</a>
        </div>
      </div>
      <div className="lt-bar">
        <div className="tabs" role="tablist">
          {["all", "mine"].map((k) => (
            <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""}
              onClick={() => { window.location.hash = k === "all" ? "#/ltests" : "#/ltests/mine"; }}>{l.tabs[k]}</button>
          ))}
        </div>
        <label className="lib-search">
          <Icon n="search" s={18} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={l.search} aria-label={l.search} />
        </label>
        <select value={subject} onChange={(e) => setSubject(e.target.value)} aria-label={l.ed.subject}>
          <option value="">{t.ul.kmzh.all}</option>
          {subjectOptions(t).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
        </select>
      </div>
      {data === null ? <Loading /> : data === false ? <p className="muted">{t.error}</p> : !data.items.length ? (
        <div className="card empty"><p className="muted">{l.empty}</p></div>
      ) : (
        <>
          <div className="lt-grid">
            {data.items.map((x) => (
              <a key={x.id} href={`#/ltest/${x.id}`} className="card lt-card">
                <span className="ai-tool-ico"><Icon n="checkc" /></span>
                <span className="grow">
                  <b>{x.title}</b>
                  <span className="muted small">{[subjName(x.subject), l.questionsN(x.questions), l.minutes(x.duration)].join(" · ")}</span>
                  <span className="muted small">{x.author || ""}{x.created_at ? ` · ${dmy(x.created_at)}` : ""}</span>
                </span>
                <span className={`badge ${x.difficulty === "hard" ? "red" : x.difficulty === "easy" ? "green" : ""}`}>{l.diff[x.difficulty] || x.difficulty}</span>
              </a>
            ))}
          </div>
          {data.items.length < data.total && <div className="lib-more"><button className="btn ghost" disabled={more} onClick={loadMore}>{t.ul.cat.loadMore}</button></div>}
        </>
      )}
    </div>
  );
}

// ---------- карточка теста
export function LibTest() {
  const { t, route, toast } = useApp();
  const l = t.ul.lt;
  const id = route.param;
  const [x, setX] = useState(null);
  const [res, setRes] = useState(null);
  const [classes, setClasses] = useState([]);
  useEffect(() => { api("/school/classes").then(setClasses).catch(() => {}); }, []);
  const loadRes = () => api(`/library/tests/${id}/results`).then(setRes).catch(() => setRes({ links: [], results: [] }));
  useEffect(() => {
    api(`/library/tests/${id}`).then(setX).catch(() => setX(false));
    loadRes();
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (x === null) return <Loading />;
  if (x === false) return <p className="muted">{t.error}</p>;

  const url = (code) => `${window.location.origin}/t/${code}`;
  const copy = (v) => navigator.clipboard?.writeText(v).then(() => toast(l.copied));
  const makeLink = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    try {
      const link = await api(`/library/tests/${id}/links`, { method: "POST", body: { group_name: f.group || null, days: Number(f.days || 7), class_id: f.cls ? Number(f.cls) : null } });
      copy(url(link.code));
      e.target.reset();
      loadRes();
    } catch { toast(t.error); }
  };
  const startGame = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const tab = window.open("", "_blank");
    try {
      const g = await api("/library/game", { method: "POST", body: { test_id: x.id, class_id: f.gcls ? Number(f.gcls) : null, seconds: Number(f.sec || 20) } });
      if (tab) tab.location = `/game/${g.code}`; else window.location.href = `/game/${g.code}`;
    } catch { tab?.close(); toast(t.error); }
  };
  const copyToMe = async () => {
    try { const c = await api(`/library/tests/${id}/copy`, { method: "POST" }); window.location.hash = `#/ltestedit/${c.id}`; } catch { toast(t.error); }
  };
  const del = async () => {
    if (!window.confirm(l.delAsk)) return;
    try { await api(`/library/tests/${id}`, { method: "DELETE" }); window.location.hash = "#/ltests/mine"; } catch { toast(t.error); }
  };

  return (
    <div className="lt-page">
      <Crumb items={[[l.title, "#/ltests"], [x.title]]} />
      <div className="page-head">
        <div>
          <h1>{x.title}</h1>
          <p className="subtitle">{[t.ul.subj[x.subject] || x.subject, l.questionsN(x.questions.length), l.minutes(x.duration), l.diff[x.difficulty]].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="row" style={{ flexWrap: "wrap" }}>
          {x.can_edit ? <a className="btn ghost" href={`#/ltestedit/${x.id}`}>{l.edit}</a>
            : <button className="btn ghost" onClick={copyToMe}>{l.copyToMe}</button>}
          {x.can_edit && <button className="btn ghost" onClick={del} aria-label={l.del} title={l.del}><Icon n="trash" s={16} /></button>}
        </div>
      </div>

      <form className="card lt-game" onSubmit={startGame}>
        <span className="ai-tool-ico lg"><Icon n="trophy" s={24} /></span>
        <div className="grow"><b>{l.game}</b><p className="muted small" style={{ margin: "2px 0 0" }}>{l.gameSub}</p></div>
        {classes.length > 0 && (
          <select name="gcls" defaultValue="" aria-label={l.cls}>
            <option value="">{l.noCls}</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}
        <select name="sec" defaultValue="20" aria-label={l.gameSec}>{[10, 20, 30, 60].map((n) => <option key={n} value={n}>{l.gameSecN(n)}</option>)}</select>
        <button className="btn"><Icon n="board" s={16} /> {l.gameGo}</button>
      </form>

      <div className="grid g-2 lt-top">
        <form className="card stack" onSubmit={makeLink}>
          <b>{l.link}</b>
          {classes.length > 0 && (
            <label className="field">{l.cls}
              <select name="cls" defaultValue="">
                <option value="">{l.noCls}</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <span className="small muted">{l.clsHelp}</span>
            </label>
          )}
          <div className="grid g-2">
            <label className="field">{l.group}<input name="group" maxLength={200} placeholder="7А" /></label>
            <label className="field">{l.days}<input name="days" type="number" min={1} max={90} defaultValue={7} /></label>
          </div>
          <button className="btn"><Icon n="clip" s={16} /> {l.makeLink}</button>
          {res?.links?.length > 0 && (
            <div className="stack lt-links">
              <span className="muted small">{l.links}</span>
              {res.links.map((k) => (
                <div key={k.id} className="row between lt-link">
                  <span className="grow">
                    <b>{k.group_name || "—"}</b>
                    <span className="muted small">{k.active ? `${l.attempts(k.attempts)}${k.expires_at ? ` · ≤ ${dmy(k.expires_at)}` : ""}` : l.closed}</span>
                  </span>
                  {k.active && <button type="button" className="btn ghost sm" onClick={() => copy(url(k.code))}>{l.copy}</button>}
                </div>
              ))}
            </div>
          )}
        </form>
        <div className="card stack">
          <b>{l.results}</b>
          {!res ? <Loading /> : !res.results.length ? <p className="muted">{l.noResults}</p> : (
            <div className="x-scroll"><table className="tbl">
              <thead><tr><th>{l.name}</th><th>{l.score}</th><th>{l.time}</th><th title={l.warnings}>⚠</th></tr></thead>
              <tbody>{res.results.map((r) => (
                <tr key={r.id}>
                  <td><b>{r.name}</b><div className="muted small">{[r.group, dmy(r.at)].filter(Boolean).join(" · ")}</div></td>
                  <td><span className={`badge ${r.percent >= 80 ? "green" : r.percent >= 50 ? "orange" : "red"}`}>{r.percent}%</span> <span className="muted small">{r.correct}/{r.total}</span></td>
                  <td className="muted small">{mmss(r.seconds)}</td>
                  <td className={r.warnings ? "" : "muted"}>{r.warnings}</td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </div>
      </div>

      <h2 className="ai-group-title">{l.questions}</h2>
      <ol className="ai-qs card">
        {x.questions.map((q) => (
          <li key={q.id}>
            <b>{q.text}</b>
            {q.photo && <img src={q.photo} alt="" className="lt-photo" />}
            <ol type="A">{q.answers.map((a) => <li key={a.id} className={a.correct ? "ok" : ""}>{a.text}{a.correct && <Icon n="check" s={14} />}</li>)}</ol>
          </li>
        ))}
      </ol>
    </div>
  );
}

// ---------- редактор
const blankQ = () => ({ text: "", answers: [{ text: "", correct: true }, { text: "", correct: false }, { text: "", correct: false }, { text: "", correct: false }] });

export function LibTestEdit() {
  const { t, route, toast } = useApp();
  const l = t.ul.lt;
  const e = l.ed;
  const isNew = route.param === "new";
  const [x, setX] = useState(isNew ? { title: "", subject: "math", duration: 30, difficulty: "medium", questions: [blankQ()] } : null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (isNew) return;
    api(`/library/tests/${route.param}`).then((d) => setX({
      ...d, questions: d.questions.map((q) => ({ text: q.text, photo: q.photo ? q.photo.replace(/^\//, "") : null, answers: q.answers.map((a) => ({ text: a.text, correct: !!a.correct })) })),
    })).catch(() => setX(false));
  }, [route.param]); // eslint-disable-line react-hooks/exhaustive-deps
  if (x === null) return <Loading />;
  if (x === false) return <p className="muted">{t.error}</p>;

  const setQ = (i, patch) => setX((y) => ({ ...y, questions: y.questions.map((q, j) => (j === i ? { ...q, ...patch } : q)) }));
  const setA = (i, k, patch) => setQ(i, { answers: x.questions[i].answers.map((a, j) => (j === k ? { ...a, ...patch } : patch.correct ? { ...a, correct: false } : a)) });
  const valid = x.title.trim().length >= 2 && x.questions.length > 0 && x.questions.every((q) => q.text.trim() && q.answers.length >= 2
    && q.answers.every((a) => a.text.trim()) && q.answers.filter((a) => a.correct).length === 1);

  const save = async () => {
    if (!valid) { toast(e.needOne); return; }
    setBusy(true);
    const body = { title: x.title, subject: x.subject, duration: Number(x.duration), difficulty: x.difficulty,
      questions: x.questions.map((q) => ({ text: q.text, photo: q.photo || null, answers: q.answers })) };
    try {
      const d = await api(isNew ? "/library/tests" : `/library/tests/${route.param}`, { method: isNew ? "POST" : "PUT", body });
      window.location.hash = `#/ltest/${d.id}`;
    } catch { toast(t.error); }
    finally { setBusy(false); }
  };

  return (
    <div className="lt-page narrow">
      <Crumb items={[[l.title, "#/ltests"], [isNew ? e.new : e.edit]]} />
      <h1>{isNew ? e.new : e.edit}</h1>
      <div className="card stack">
        <label className="field">{e.title}<input value={x.title} maxLength={200} onChange={(ev) => setX({ ...x, title: ev.target.value })} /></label>
        <div className="grid g-3">
          <label className="field">{e.subject}
            <select value={x.subject} onChange={(ev) => setX({ ...x, subject: ev.target.value })}>
              {!t.ul.subj[x.subject] && <option value={x.subject}>{x.subject}</option>}
              {subjectOptions(t).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
            </select></label>
          <label className="field">{e.duration}<input type="number" min={1} max={240} value={x.duration} onChange={(ev) => setX({ ...x, duration: ev.target.value })} /></label>
          <label className="field">{e.difficulty}
            <select value={x.difficulty} onChange={(ev) => setX({ ...x, difficulty: ev.target.value })}>
              {Object.entries(l.diff).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
            </select></label>
        </div>
      </div>
      {x.questions.map((q, i) => (
        <div key={i} className="card stack lt-q">
          <div className="row between">
            <b>{e.q(i + 1)}</b>
            <button className="btn ghost sm" disabled={x.questions.length < 2} title={e.removeQ}
              onClick={() => setX({ ...x, questions: x.questions.filter((_, j) => j !== i) })}><Icon n="trash" s={14} /></button>
          </div>
          <label className="field">{e.qText}<textarea rows={2} value={q.text} maxLength={5000} onChange={(ev) => setQ(i, { text: ev.target.value })} /></label>
          {q.answers.map((a, k) => (
            <div key={k} className={`lt-ans ${a.correct ? "ok" : ""}`}>
              <input type="radio" name={`c${i}`} checked={a.correct} onChange={() => setA(i, k, { correct: true })} aria-label={e.correct} title={e.correct} />
              <input value={a.text} maxLength={500} placeholder={e.answer(k + 1)} onChange={(ev) => setA(i, k, { text: ev.target.value })} />
              <button className="btn ghost sm" disabled={q.answers.length <= 2} aria-label="×"
                onClick={() => setQ(i, { answers: q.answers.filter((_, j) => j !== k) })}><Icon n="x" s={14} /></button>
            </div>
          ))}
          {q.answers.length < 8 && <button className="link small" style={{ alignSelf: "flex-start" }}
            onClick={() => setQ(i, { answers: [...q.answers, { text: "", correct: false }] })}>+ {e.addAnswer}</button>}
        </div>
      ))}
      <div className="row" style={{ flexWrap: "wrap" }}>
        <button className="btn ghost" disabled={x.questions.length >= 100} onClick={() => setX({ ...x, questions: [...x.questions, blankQ()] })}><Icon n="plus" s={16} /> {e.addQ}</button>
        <button className="btn" disabled={busy} onClick={save}>{e.save}</button>
      </div>
    </div>
  );
}
