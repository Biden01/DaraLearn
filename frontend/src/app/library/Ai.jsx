// ИИ-помощник учителя DaraUstaz: главная с инструментами (как AI Studio у Jasper/Snowflake — строка «спросить»,
// карточки инструментов группами с ценой в токенах, недавние работы), форма инструмента, результат и чат.
import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { Markdown } from "../markdown.jsx";
import { Crumb, Icon, Loading, useApp } from "../ui.jsx";
import { Stars } from "./Feedback.jsx";

export const GRADES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const TOOL_ICON = { lesson_plan: "doc", presentation: "board", homework: "book", test: "checkc", rubric: "star", chat: "spark",
  sor: "docchk", soch: "trophy", worksheet: "clip", class_hour: "user", open_lesson: "bulb", ktp: "cal", adapt: "target" };
// главное — крупно (то, что учитель делает каждую неделю), остальное — компактным списком по группам
const MAIN = ["lesson_plan", "sor", "presentation", "test"];
const GROUPS = [["plan", ["open_lesson", "ktp", "soch"]], ["lesson", ["worksheet", "homework", "class_hour", "adapt"]],
  ["assess", ["rubric", "chat"]]];
const TONE = { lesson_plan: "blue", sor: "orange", presentation: "purple", test: "green" };
// откуда открыт инструмент: генерация ҚМЖ остаётся в разделе ҚМЖ, теста — в «Тестах», презентации — в «Презентациях»
export const TOOL_HOME = { lesson_plan: "kmzh", test: "ltests", presentation: "pres" };
const HOME_HREF = { kmzh: "#/kmzh", ltests: "#/ltests", pres: "#/pres" };

// цены в токенах — один запрос на сессию
let costsCache = null;
export function useCosts() {
  const [c, setC] = useState(costsCache);
  useEffect(() => {
    if (!costsCache) api("/library/billing/me").then((m) => { costsCache = m.costs; setC(m.costs); }).catch(() => {});
  }, []);
  return c || {};
}

export function aiError(t, ex) {
  if (ex?.status === 402) return null; // окно оплаты открывается само
  return t.ul.ai.err[ex?.code] || t.error;
}

export function subjectOptions(t) {
  return Object.entries(t.ul.subj).filter(([k]) => k !== "all");
}

export default function AiHub() {
  const { t } = useApp();
  const a = t.ul.ai;
  const costs = useCosts();
  const [q, setQ] = useState("");
  const [recent, setRecent] = useState(null);
  useEffect(() => { api("/library/ai/materials?limit=8").then((d) => setRecent(d.items)).catch(() => setRecent([])); }, []);

  const ask = (e) => {
    e.preventDefault();
    if (!q.trim()) return;
    sessionStorage.setItem("dl_ai_ask", q.trim());
    window.location.hash = "#/aichat";
  };
  const href = (k) => (k === "chat" ? "#/aichat" : `#/aitool/${k}`);

  return (
    <div className="ai-page">
      <Crumb items={[[a.title]]} />
      <h1>{a.title}</h1>
      <p className="subtitle">{a.sub}</p>
      <form className="ai-ask card" onSubmit={ask}>
        <Icon n="spark" s={20} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={a.askPh} aria-label={a.askPh} />
        <button className="btn" disabled={!q.trim()}>{a.ask}</button>
      </form>
      <div className="ai-main">
        {MAIN.map((k) => (
          <a key={k} href={href(k)} className={`card ai-main-tile ${TONE[k]}`}>
            <span className="ai-tool-ico lg"><Icon n={TOOL_ICON[k]} s={24} /></span>
            <b>{a.tools[k][0]}</b>
            <span className="muted small">{a.short[k]}</span>
          </a>
        ))}
      </div>
      <section className="ai-more">
        <h2 className="ai-group-title">{a.more}</h2>
        <div className="ai-more-cols">
          {GROUPS.map(([g, keys]) => (
            <div key={g} className="ai-more-col">
              <div className="muted small ai-more-h">{a.groups[g]}</div>
              {keys.map((k) => (
                <a key={k} href={href(k)} className="ai-more-row">
                  <span className="ai-tool-ico sm"><Icon n={TOOL_ICON[k]} s={16} /></span><span>{a.tools[k][0]}</span>
                  <Icon n="chev" s={14} />
                </a>
              ))}
            </div>
          ))}
        </div>
      </section>
      <section className="ai-group">
        <h2 className="ai-group-title">{a.recent}</h2>
        {recent === null ? <Loading /> : recent.length ? (
          <div className="card ai-recent">
            {recent.map((m) => (
              <a key={m.id} href={`#/aimat/${m.id}`} className="ai-recent-row">
                <span className="ai-tool-ico sm"><Icon n={TOOL_ICON[m.kind] || "doc"} s={16} /></span>
                <span className="grow"><b>{m.title}</b><span className="muted small">{[a.kinds[m.kind], m.subject, m.grade].filter(Boolean).join(" · ")}</span></span>
                <span className="muted small">{(m.created_at || "").slice(0, 10).split("-").reverse().join(".")}</span>
              </a>
            ))}
          </div>
        ) : <p className="muted">{a.none}</p>}
      </section>
    </div>
  );
}

// ---------- форма инструмента
export function AiTool() {
  const { t, route, lang, toast } = useApp();
  const a = t.ul.ai;
  const f = a.f;
  const kind = route.param in a.tools && route.param !== "chat" ? route.param : "lesson_plan";
  const costs = useCosts();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [templates, setTemplates] = useState([]);
  useEffect(() => { if (kind === "presentation") api("/library/present/templates").then(setTemplates).catch(() => {}); }, [kind]);

  const submit = async (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target));
    const topic = kind === "adapt" ? (v.text || "").trim().split(/\s+/).slice(0, 8).join(" ") : (v.topic || "").trim();
    const body = { subject: t.ul.subj[v.subject] || v.subject, grade: v.grade, topic, lang: v.lang };
    if (kind === "presentation") Object.assign(body, { slides: Number(v.slides), template: v.template, notes: v.notes || null });
    else Object.assign(body, {
      duration: Number(v.duration || 45), count: Number(v.count || 10), difficulty: v.difficulty || "medium",
      goals: v.goals || null, work_type: v.work_type || null, section: v.section || null,
      quarter: Number(v.quarter || 1), hours: Number(v.hours || 2), text: v.text || null, mode: v.mode || "simplify",
    });
    setBusy(true); setErr("");
    try {
      if (kind === "presentation") {
        const p = await api("/library/present/presentations/generate", { method: "POST", body });
        window.location.hash = `#/slides/${p.id}`;
      } else {
        const m = await api(`/library/ai/generate/${kind}`, { method: "POST", body });
        window.location.hash = `#/aimat/${m.id}`;
      }
    } catch (ex) {
      const msg = aiError(t, ex);
      if (msg) { setErr(msg); toast(msg); }
    } finally { setBusy(false); }
  };

  return (
    <div className="ai-page narrow">
      <Crumb items={[TOOL_HOME[kind] ? [t.lib[{ kmzh: "plans", ltests: "tests", pres: "show" }[TOOL_HOME[kind]]], HOME_HREF[TOOL_HOME[kind]]] : [a.title, "#/ai"], [a.tools[kind][0]]]} />
      <div className="row" style={{ gap: 14, alignItems: "center" }}>
        <span className="ai-tool-ico lg"><Icon n={TOOL_ICON[kind]} s={24} /></span>
        <div><h1 style={{ margin: 0 }}>{a.tools[kind][0]}</h1><p className="subtitle" style={{ margin: "4px 0 0" }}>{a.tools[kind][1]}</p></div>
      </div>
      <form className="card stack ai-form" onSubmit={submit}>
        <div className="grid g-2">
          <label className="field">{f.subject}
            <select name="subject" required defaultValue="math">
              {subjectOptions(t).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
            </select></label>
          <label className="field">{f.grade}
            <select name="grade" defaultValue="5">{GRADES.map((g) => <option key={g} value={g}>{t.ul.cat.grade(g)}</option>)}</select></label>
        </div>
        {kind === "adapt" ? (
          <label className="field">{f.text}<textarea name="text" required minLength={20} maxLength={8000} rows={8} placeholder={f.textPh} /></label>
        ) : (
          <label className="field">{kind === "ktp" ? f.ktpTopic : kind === "class_hour" ? f.chTopic : f.topic}
            <input name="topic" required minLength={2} maxLength={300}
              placeholder={kind === "ktp" ? f.ktpTopicPh : kind === "class_hour" ? f.chTopicPh : f.topicPh} /></label>
        )}
        {(kind === "lesson_plan" || kind === "sor") && (
          <label className="field">{f.section}<input name="section" maxLength={300} placeholder={f.sectionPh} /></label>
        )}
        <div className="grid g-2">
          <label className="field">{kind === "adapt" ? f.langTo : f.lang}
            <select name="lang" defaultValue={lang}><option value="kk">Қазақша</option><option value="ru">Русский</option></select></label>
          {kind === "presentation" ? (
            <label className="field">{f.slides}<input name="slides" type="number" min={4} max={25} defaultValue={10} /></label>
          ) : kind === "rubric" ? (
            <label className="field">{f.workType}<input name="work_type" maxLength={200} placeholder={f.workTypePh} /></label>
          ) : kind === "adapt" ? (
            <label className="field">{f.mode}
              <select name="mode" defaultValue="simplify">{Object.entries(f.modes).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          ) : kind === "ktp" ? (
            <label className="field">{f.hours}<input name="hours" type="number" min={1} max={10} defaultValue={2} /></label>
          ) : (
            <label className="field">{f.duration}<input name="duration" type="number" min={10} max={180}
              defaultValue={kind === "homework" ? 30 : kind === "sor" ? 20 : kind === "worksheet" ? 20 : kind === "class_hour" ? 30 : 45} /></label>
          )}
        </div>
        {(kind === "soch" || kind === "ktp") && (
          <label className="field">{f.quarter}
            <select name="quarter" defaultValue="1">{[1, 2, 3, 4].map((q) => <option key={q} value={q}>{q}</option>)}</select></label>
        )}
        {["test", "homework", "worksheet", "sor", "soch"].includes(kind) && (
          <div className="grid g-2">
            <label className="field">{kind === "test" ? f.count : f.tasks}
              <input name="count" type="number" min={3} max={30} defaultValue={kind === "test" ? 10 : kind === "homework" ? 5 : kind === "soch" ? 6 : kind === "sor" ? 4 : 6} /></label>
            <label className="field">{f.difficulty}
              <select name="difficulty" defaultValue="medium">{Object.entries(f.diff).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          </div>
        )}
        {kind === "presentation" ? (
          <>
            <label className="field">{f.template}
              <select name="template" defaultValue="auto">
                <option value="auto">{f.tplAuto}</option><option value="none">{f.tplNone}</option>
                {templates.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select></label>
            <label className="field">{f.notes}<textarea name="notes" rows={3} maxLength={1000} /></label>
          </>
        ) : !["rubric", "adapt", "class_hour", "ktp"].includes(kind) && (
          <label className="field">{f.goals}<input name="goals" maxLength={1000} placeholder={f.goalsPh} /></label>
        )}
        {err && <p className="form-error" role="alert">{err}</p>}
        {busy && <p className="muted small ai-working"><span className="typing"><i /><i /><i /></span>{f.working}</p>}
        <button className="btn" disabled={busy}>{f.go(costs[kind] ?? "…")}</button>
      </form>
    </div>
  );
}

// ---------- результат
const list = (x) => (Array.isArray(x) ? x : x ? [x] : []);

function Section({ title, children }) {
  return <section className="ai-sec"><h3>{title}</h3>{children}</section>;
}
const Bullets = ({ items }) => (list(items).length ? <ul>{list(items).map((x, i) => <li key={i}>{String(x)}</li>)}</ul> : null);

// ҚМЖ по форме приказа №130 (новый формат: flow); старые планы (lesson_flow) — LessonPlanOld
function LessonPlan({ c, r, m, t }) {
  if (!c.flow) return <LessonPlanOld c={c} r={r} />;
  return (
    <>
      <table className="tbl kmzh-head"><tbody>
        {c.section && <tr><th>{r.section}</th><td>{c.section}</td></tr>}
        <tr><th>{t.ul.ai.f.topic}</th><td>{m.topic}</td></tr>
        <tr><th>{r.lo}</th><td><Bullets items={c.learning_objectives} /></td></tr>
        <tr><th>{r.goal}</th><td><Bullets items={c.lesson_objectives} /></td></tr>
      </tbody></table>
      <div className="x-scroll"><table className="tbl ai-flow kmzh-flow">
        <thead><tr>{r.cols.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{list(c.flow).map((s, i) => (
          <tr key={i}><td><b>{s.stage}</b><div className="muted small">{s.minutes} {r.min.toLowerCase()}</div></td>
            <td>{s.teacher}</td><td>{s.students}</td><td>{s.assessment}</td><td>{s.resources}</td></tr>
        ))}
          {c.homework && <tr><td colSpan={5}><b>{r.homework}:</b> {c.homework}</td></tr>}
        </tbody></table></div>
      {c.special_needs && <Section title={r.sen}><p>{c.special_needs}</p></Section>}
    </>
  );
}

function Sor({ c, r }) {
  return (
    <>
      <p className="muted">{[c.section, c.time && r.time(c.time), c.total_points != null && r.total(c.total_points)].filter(Boolean).join(" · ")}</p>
      <ol className="ai-qs">
        {list(c.tasks).map((x, i) => (
          <li key={i}>
            <b>{x.task}</b>
            <div className="muted small">{[x.objective, x.criterion, x.thinking].filter(Boolean).join(" · ")}</div>
            <table className="tbl sor-desc"><tbody>
              {list(x.descriptors).map((d, j) => <tr key={j}><td>{d.text}</td><td style={{ width: 70 }}>{r.points(d.points)}</td></tr>)}
            </tbody></table>
            {x.answer && <p className="muted small">{r.answer}: {x.answer}</p>}
          </li>
        ))}
      </ol>
    </>
  );
}

function Worksheet({ c, r }) {
  return (
    <>
      {c.instructions && <p>{c.instructions}</p>}
      <ol className="ai-qs">
        {list(c.tasks).map((x, i) => (
          <li key={i}>{x.type && <span className="badge">{x.type}</span>} {x.task}
            {x.answer && <p className="muted small">{r.answer}: {x.answer}</p>}</li>
        ))}
      </ol>
      {list(c.self_check).length > 0 && <Section title={r.selfCheck}><Bullets items={c.self_check} /></Section>}
    </>
  );
}

function Scenario({ c, r, open }) {
  return (
    <>
      {c.goal && <p><b>{r.aim}:</b> {c.goal}</p>}
      {list(c.values).length > 0 && <Section title={r.values}><Bullets items={c.values} /></Section>}
      {list(c.methods).length > 0 && <Section title={r.methods}><Bullets items={c.methods} /></Section>}
      {list(c.materials || c.equipment).length > 0 && <Section title={r.equipment}><Bullets items={c.materials || c.equipment} /></Section>}
      <div className="x-scroll"><table className="tbl ai-flow">
        <thead><tr><th>{r.stage}</th><th>{r.min}</th>{open ? <><th>{r.teacher}</th><th>{r.students}</th><th>{r.assess}</th></> : <th>{r.content}</th>}</tr></thead>
        <tbody>{list(c.flow).map((s, i) => (
          <tr key={i}><td><b>{s.stage}</b></td><td>{s.minutes}</td>
            {open ? <><td>{s.teacher}</td><td>{s.students}</td><td>{s.assessment}</td></> : <td>{s.content}</td>}</tr>
        ))}</tbody></table></div>
      {c.conclusion && <Section title={r.conclusion}><p>{c.conclusion}</p></Section>}
      {c.reflection && <Section title={r.reflection}><p>{c.reflection}</p></Section>}
      {c.homework && <Section title={r.homework}><p>{c.homework}</p></Section>}
    </>
  );
}

function Ktp({ c, r }) {
  return (
    <div className="x-scroll"><table className="tbl">
      <thead><tr>{r.ktpCols.map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{list(c.rows).map((x, i) => (
        <tr key={i}><td>{x.n}</td><td>{x.section}</td><td><b>{x.topic}</b>{x.note && <div className="muted small">{x.note}</div>}</td>
          <td className="small">{x.objectives}</td><td>{x.hours}</td></tr>
      ))}</tbody></table></div>
  );
}

function Adapted({ c, r }) {
  return (
    <>
      <div className="ai-text">{String(c.text || "").split("\n").map((p, i) => <p key={i}>{p}</p>)}</div>
      {list(c.glossary).length > 0 && (
        <Section title={r.glossary}><table className="tbl"><tbody>
          {list(c.glossary).map((g, i) => <tr key={i}><td style={{ width: 180 }}><b>{g.word}</b></td><td>{g.meaning}</td></tr>)}
        </tbody></table></Section>
      )}
      {list(c.questions).length > 0 && <Section title={r.questions}><Bullets items={c.questions} /></Section>}
    </>
  );
}

function LessonPlanOld({ c, r }) {
  const d = c.differentiation || {};
  return (
    <>
      {list(c.objectives).length > 0 && <Section title={r.objectives}><Bullets items={c.objectives} /></Section>}
      {list(c.success_criteria).length > 0 && <Section title={r.criteria}><Bullets items={c.success_criteria} /></Section>}
      {list(c.materials).length > 0 && <Section title={r.materials}><Bullets items={c.materials} /></Section>}
      {list(c.lesson_flow).length > 0 && (
        <Section title={r.flow}>
          <div className="x-scroll"><table className="tbl ai-flow"><thead><tr><th>{r.stage}</th><th>{r.min}</th><th>{r.teacher}</th><th>{r.students}</th><th>{r.assess}</th></tr></thead>
            <tbody>{c.lesson_flow.map((s, i) => <tr key={i}><td><b>{s.stage}</b></td><td>{s.duration}</td><td>{s.teacher}</td><td>{s.students}</td><td>{s.assessment}</td></tr>)}</tbody></table></div>
        </Section>
      )}
      {typeof d === "object" && Object.keys(d).length > 0 && (
        <Section title={r.diff}><ul>{["support", "core", "challenge"].filter((k) => d[k]).map((k) => <li key={k}><b>{r[k]}:</b> {d[k]}</li>)}</ul></Section>
      )}
      {c.homework && <Section title={r.homework}><p>{String(c.homework)}</p></Section>}
      {list(c.reflection).length > 0 && <Section title={r.reflection}><Bullets items={c.reflection} /></Section>}
    </>
  );
}

function TestView({ c, r }) {
  return (
    <ol className="ai-qs">
      {list(c.questions).map((q, i) => (
        <li key={i}>
          <b>{q.question}</b>
          <ol type="A">{list(q.options).map((o, j) => <li key={j} className={j === q.correct ? "ok" : ""}>{String(o)}{j === q.correct && <Icon n="check" s={14} />}</li>)}</ol>
          {q.explanation && <p className="muted small">{r.answer}: {q.explanation}</p>}
        </li>
      ))}
    </ol>
  );
}

function Homework({ c, r }) {
  return (
    <>
      {c.instructions && <p>{c.instructions}</p>}
      <ol className="ai-qs">
        {list(c.tasks).map((x, i) => (
          <li key={i}><span className="badge">{x.level}</span> {x.task} {x.points != null && <span className="muted small">· {r.points(x.points)}</span>}
            {x.answer && <p className="muted small">{r.answer}: {x.answer}</p>}</li>
        ))}
      </ol>
      {list(c.tips).length > 0 && <Section title={r.tips}><Bullets items={c.tips} /></Section>}
    </>
  );
}

function Rubric({ c, r }) {
  return (
    <>
      {c.total_points != null && <p className="muted">{r.total(c.total_points)}</p>}
      {list(c.criteria).map((cr, i) => (
        <Section key={i} title={cr.name}>
          <div className="x-scroll"><table className="tbl"><tbody>
            {list(cr.descriptors).map((d, j) => <tr key={j}><td style={{ width: 160 }}><b>{d.level}</b></td><td style={{ width: 70 }}>{r.points(d.points)}</td><td>{d.description}</td></tr>)}
          </tbody></table></div>
        </Section>
      ))}
    </>
  );
}

// Содержимое ИИ-материала (только чтение) — и для учителя, и в админке DaraUstaz
export function MaterialBody({ m }) {
  const { t } = useApp();
  const r = t.ul.ai.r;
  const c = m.content || {};
  return (
    <div className="card ai-result">
      {m.kind === "lesson_plan" ? <LessonPlan c={c} r={r} m={m} t={t} /> : m.kind === "test" ? <TestView c={c} r={r} />
        : m.kind === "homework" ? <Homework c={c} r={r} /> : m.kind === "rubric" ? <Rubric c={c} r={r} />
        : m.kind === "sor" || m.kind === "soch" ? <Sor c={c} r={r} /> : m.kind === "worksheet" ? <Worksheet c={c} r={r} />
        : m.kind === "class_hour" || m.kind === "open_lesson" ? <Scenario c={c} r={r} open={m.kind === "open_lesson"} />
        : m.kind === "ktp" ? <Ktp c={c} r={r} /> : m.kind === "adapt" ? <Adapted c={c} r={r} />
        : <pre className="small">{JSON.stringify(c, null, 2)}</pre>}
    </div>
  );
}

export function AiMaterial() {
  const { t, route, toast } = useApp();
  const a = t.ul.ai;
  const r = a.r;
  const [m, setM] = useState(null);
  useEffect(() => { api(`/library/ai/materials/${route.param}`).then(setM).catch(() => setM(false)); }, [route.param]);
  if (m === null) return <Loading />;
  if (m === false) return <p className="muted">{t.error}</p>;
  const c = m.content || {};
  const toTest = async () => {
    try { const d = await api(`/library/ai/materials/${m.id}/to-test`, { method: "POST" }); toast(r.made); window.location.hash = `#/ltest/${d.test_id}`; }
    catch { toast(t.error); }
  };
  const del = async () => {
    if (!window.confirm(r.delAsk)) return;
    try { await api(`/library/ai/materials/${m.id}`, { method: "DELETE" }); window.location.hash = "#/ai"; } catch { toast(t.error); }
  };
  return (
    <div className="ai-page narrow">
      <Crumb items={[TOOL_HOME[m.kind] ? [t.lib[{ kmzh: "plans", ltests: "tests", pres: "show" }[TOOL_HOME[m.kind]]], HOME_HREF[TOOL_HOME[m.kind]]] : [a.title, "#/ai"], [a.kinds[m.kind] || m.kind]]} />
      <div className="page-head">
        <div>
          <h1>{c.title || m.title}</h1>
          <p className="subtitle">{[m.subject, m.grade && t.ul.cat.grade(m.grade), m.topic].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="row" style={{ flexWrap: "wrap" }}>
          <a className="btn" href={`/api/library/ai/materials/${m.id}/docx`}><Icon n="download" s={16} /> {r.docx}</a>
          {m.kind === "test" && <button className="btn ghost" onClick={toTest}>{r.toTest}</button>}
          <button className="btn ghost" onClick={del} aria-label={r.del} title={r.del}><Icon n="trash" s={16} /></button>
        </div>
      </div>
      <RateAi m={m} onSaved={(rating) => setM((x) => ({ ...x, rating }))} />
      <MaterialBody m={m} />
      {(m.kind === "sor" || m.kind === "soch") && list(c.tasks).length > 0 && <SorOnline m={m} />}
      <Publish m={m} onChange={(publication) => setM((x) => ({ ...x, publication }))} />
    </div>
  );
}

// «Қалай шықты?» — сразу под заголовком новой генерации: звёзды, а если не 5 — что не понравилось
const ISSUES = ["errors", "off_topic", "form", "language", "level", "shallow", "too_long", "other"];

function RateAi({ m, onSaved }) {
  const { t, toast } = useApp();
  const s = t.ul.ai.rate;
  const [rating, setRating] = useState(m.rating?.rating || 0);
  const [issues, setIssues] = useState(m.rating?.issues || []);
  const [text, setText] = useState(m.rating?.text || "");
  const [edit, setEdit] = useState(!m.rating);
  const [busy, setBusy] = useState(false);
  const save = async (r = rating) => {
    setBusy(true);
    try {
      const out = await api(`/library/ai/materials/${m.id}/rate`, { method: "POST", body: { rating: r, issues: r < 5 ? issues : [], text: text.trim() || null } });
      onSaved(out); setEdit(false); toast(s.thanks);
    } catch { toast(t.error); } finally { setBusy(false); }
  };
  const pick = (n) => { setRating(n); if (n === 5) save(5); };
  if (!edit && m.rating) {
    return (
      <div className="card row ai-rate done" style={{ gap: 10, alignItems: "center", flexWrap: "wrap", padding: "10px 16px" }}>
        <span className="muted small">{s.yours}</span>
        <Stars value={m.rating.rating} onChange={() => setEdit(true)} labels={s.stars} size={20} />
        {m.rating.issues?.length > 0 && <span className="muted small">{m.rating.issues.map((i) => s.issues[i]).join(", ")}</span>}
        <button className="link-btn small" onClick={() => setEdit(true)}>{s.change}</button>
      </div>
    );
  }
  return (
    <div className="card stack ai-rate" style={{ gap: 10 }}>
      <div className="row" style={{ gap: 14, alignItems: "center", flexWrap: "wrap" }}>
        <b>{s.ask}</b>
        <Stars value={rating} onChange={pick} labels={s.stars} />
      </div>
      {rating > 0 && rating < 5 && (
        <>
          <span className="muted small">{s.what}</span>
          <div className="chips" style={{ marginBottom: 0 }}>
            {ISSUES.map((k) => (
              <button key={k} type="button" className={`chip ${issues.includes(k) ? "on" : ""}`} aria-pressed={issues.includes(k)}
                onClick={() => setIssues((x) => (x.includes(k) ? x.filter((i) => i !== k) : [...x, k]))}>{s.issues[k]}</button>
            ))}
          </div>
          <textarea rows={2} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder={s.textPh} aria-label={s.what} />
          <button className="btn sm" style={{ alignSelf: "flex-start" }} disabled={busy} onClick={() => save()}>{s.send}</button>
        </>
      )}
    </div>
  );
}

// Опубликовать в общий каталог: только по кнопке учителя → модерация → карточка «Автор: …»
function Publish({ m, onChange }) {
  const { t, toast } = useApp();
  const s = t.ul.ai.pub;
  const p = m.publication;
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!window.confirm(s.ask)) return;
    setBusy(true);
    try { onChange(await api(`/library/ai/materials/${m.id}/publish`, { method: "POST" })); toast(s.sent); }
    catch { toast(t.error); } finally { setBusy(false); }
  };
  const withdraw = async () => {
    if (!window.confirm(p.status === "approved" ? s.removeAsk : s.cancelAsk)) return;
    setBusy(true);
    try { await api(`/library/ai/materials/${m.id}/publish`, { method: "DELETE" }); onChange(null); }
    catch { toast(t.error); } finally { setBusy(false); }
  };
  const live = p?.status === "approved" && p.card_id;
  return (
    <div className="card stack ai-pub" style={{ gap: 8 }}>
      <div className="row" style={{ gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <Icon n="book" s={20} />
        <b className="grow">{s.title}</b>
        {p && <span className={`badge ${live ? "green" : p.status === "pending" ? "orange" : "red"}`}>{s.status[live ? "approved" : p.status === "approved" ? "rejected" : p.status]}</span>}
      </div>
      {!p ? <p className="muted small" style={{ margin: 0 }}>{s.hint}</p>
        : p.status === "pending" ? <p className="muted small" style={{ margin: 0 }}>{s.pending}</p>
        : live ? <p className="muted small" style={{ margin: 0 }}>{s.live(p.viewers, p.earned)}</p>
        : <p className="muted small" style={{ margin: 0 }}>{p.reason ? s.rejected(p.reason) : s.rejectedNo}</p>}
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        {(!p || (p.status !== "pending" && !live)) && <button className="btn sm" disabled={busy} onClick={send}>{p ? s.again : s.send}</button>}
        {live && <a className="btn ghost sm" href={`#/material/${p.card_id}`}>{s.open}</a>}
        {p && (p.status === "pending" || live) && <button className="btn ghost sm" disabled={busy} onClick={withdraw}>{live ? s.remove : s.cancel}</button>}
      </div>
    </div>
  );
}


// ---------- БЖБ/ТЖБ онлайн: ссылка ученикам, работы, проверка по дескрипторам
function SorOnline({ m }) {
  const { t, toast } = useApp();
  const so = t.ul.ai.so;
  const [d, setD] = useState(null);
  const [classes, setClasses] = useState([]);
  const [open, setOpen] = useState(null); // работа, которую проверяем
  const load = () => api(`/library/sor/${m.id}`).then(setD).catch(() => setD({ links: [], answers: [] }));
  useEffect(() => { load(); api("/school/classes").then(setClasses).catch(() => {}); }, [m.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const url = (code) => `${window.location.origin}/s/${code}`;
  const copy = (code) => navigator.clipboard?.writeText(url(code)).then(() => toast(so.copied)).catch(() => window.prompt(so.copy, url(code)));
  const make = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    try {
      const k = await api(`/library/sor/${m.id}/links`, { method: "POST", body: { class_id: f.cls ? Number(f.cls) : null, days: Number(f.days || 7) } });
      copy(k.code);
      load();
    } catch { toast(t.error); }
  };
  const close = async (id) => { try { await api(`/library/sor/links/${id}/close`, { method: "POST" }); load(); } catch { toast(t.error); } };
  const openWork = async (id) => { try { setOpen(await api(`/library/sor/answers/${id}`)); } catch { toast(t.error); } };

  if (open) {
    const ungraded = (d?.answers || []).filter((a) => !a.graded && a.id !== open.id);
    return <SorGrade m={m} a={open} so={so} onBack={() => { setOpen(null); load(); }}
      onNext={ungraded.length ? () => openWork(ungraded[ungraded.length - 1].id) : null} />;
  }
  return (
    <div className="card stack sor-online">
      <div className="row" style={{ gap: 14 }}>
        <span className="ai-tool-ico lg"><Icon n="docchk" s={24} /></span>
        <div className="grow"><b>{so.title}</b><p className="muted small" style={{ margin: "2px 0 0" }}>{so.sub}</p></div>
      </div>
      <form className="row sor-make" onSubmit={make}>
        {classes.length > 0 && (
          <select name="cls" defaultValue="" aria-label={so.cls}>
            <option value="">{so.noCls}</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}
        <select name="days" defaultValue="7" aria-label={so.days}>{[1, 3, 7, 14, 30].map((n) => <option key={n} value={n}>{n} {so.dayN}</option>)}</select>
        <button className="btn"><Icon n="clip" s={16} /> {so.make}</button>
      </form>
      {d?.links?.length > 0 && (
        <div className="stack" style={{ gap: 6 }}>
          <span className="muted small">{so.links}</span>
          {d.links.map((k) => (
            <div key={k.id} className="row between lt-link">
              <span className="grow"><b>{k.group_name || "—"}</b> <span className="muted small">{k.active ? so.n(k.answers) : so.closed}</span></span>
              {k.active && <><button type="button" className="btn ghost sm" onClick={() => copy(k.code)}>{so.copy}</button>
                <button type="button" className="btn ghost sm" onClick={() => close(k.id)}>{so.close}</button></>}
            </div>
          ))}
        </div>
      )}
      {d && d.links.length > 0 && (
        <div className="stack" style={{ gap: 6 }}>
          <span className="muted small">{so.works}</span>
          {!d.answers.length ? <p className="muted">{so.none}</p> : (
            <div className="x-scroll"><table className="tbl">
              <tbody>{d.answers.map((a) => (
                <tr key={a.id}>
                  <td><b>{a.name}</b><div className="muted small">{a.group || ""}</div></td>
                  <td>{a.graded ? <span className="pill done">{so.total(a.points, a.max)}</span> : <span className="muted small">{so.wait}</span>}</td>
                  <td style={{ textAlign: "right" }}><button className={a.graded ? "btn ghost sm" : "btn sm"} onClick={() => openWork(a.id)}>{so.check}</button></td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </div>
      )}
    </div>
  );
}

function SorGrade({ m, a, so, onBack, onNext }) {
  const { t, toast } = useApp();
  const tasks = list(m.content?.tasks);
  const [marks, setMarks] = useState(() => Object.fromEntries(tasks.map((x) => [String(x.n), a.marks?.[String(x.n)] || []])));
  const [comment, setComment] = useState(a.comment || "");
  const [busy, setBusy] = useState(false);
  const toggle = (n, i) => setMarks((mk) => ({ ...mk, [n]: mk[n].includes(i) ? mk[n].filter((x) => x !== i) : [...mk[n], i] }));
  const total = tasks.reduce((s, x) => s + list(x.descriptors).reduce((ss, dd, i) => ss + (marks[String(x.n)]?.includes(i) ? Number(dd.points) || 0 : 0), 0), 0);
  const save = async (next) => {
    setBusy(true);
    try {
      await api(`/library/sor/answers/${a.id}`, { method: "PUT", body: { marks, comment } });
      toast(so.saved);
      if (next && onNext) onNext(); else onBack();
    } catch { toast(t.error); } finally { setBusy(false); }
  };
  return (
    <div className="card stack sor-grade">
      <div className="row between">
        <button className="btn ghost sm" onClick={onBack}>← {so.back}</button>
        <b className="sor-total">{so.total(total, a.max)}</b>
      </div>
      <h3 style={{ margin: 0 }}>{a.name}</h3>
      {tasks.map((x) => {
        const n = String(x.n);
        return (
          <div key={n} className="sor-g-task">
            <p style={{ margin: 0 }}><b>{x.n}.</b> {x.task}</p>
            <div className="sor-g-ans"><span className="muted small">{so.answer}</span><div>{a.answers?.[n] || <span className="muted">{so.empty}</span>}</div></div>
            {x.answer && <p className="muted small" style={{ margin: 0 }}>{so.key}: {x.answer}</p>}
            <div className="sor-g-desc">
              {list(x.descriptors).map((dd, i) => (
                <label key={i} className={marks[n]?.includes(i) ? "on" : ""}>
                  <input type="checkbox" checked={!!marks[n]?.includes(i)} onChange={() => toggle(n, i)} />
                  <span className="grow">{dd.text}</span><b>{dd.points}</b>
                </label>
              ))}
            </div>
          </div>
        );
      })}
      <label className="field">{so.comment}<textarea rows={2} value={comment} maxLength={2000} onChange={(e) => setComment(e.target.value)} /></label>
      <div className="row" style={{ justifyContent: "flex-end", flexWrap: "wrap" }}>
        <button className="btn ghost" disabled={busy} onClick={() => save(false)}>{so.save}</button>
        {onNext && <button className="btn" disabled={busy} onClick={() => save(true)}>{so.saveNext} →</button>}
      </div>
    </div>
  );
}

// ---------- чат
export function AiChat() {
  const { t, route, toast } = useApp();
  const a = t.ul.ai;
  const ch = a.chat;
  const costs = useCosts();
  const cid = route.param ? Number(route.param) : null;
  const [convs, setConvs] = useState([]);
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef(null);
  const sentFirst = useRef(false);

  const loadConvs = () => api("/library/ai/conversations").then(setConvs).catch(() => {});
  useEffect(() => { loadConvs(); }, []);
  useEffect(() => {
    if (cid) api(`/library/ai/conversations/${cid}`).then((c) => setMsgs(c.messages)).catch(() => setMsgs([]));
    else setMsgs([]);
  }, [cid]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs, busy]);

  const send = async (body) => {
    const m = (body ?? text).trim();
    if (!m || busy) return;
    setText("");
    setMsgs((x) => [...x, { id: `u${Date.now()}`, role: "user", content: m }]);
    setBusy(true);
    try {
      const d = await api("/library/ai/chat", { method: "POST", body: { message: m, conversation_id: cid } });
      setMsgs((x) => [...x, { id: `a${Date.now()}`, role: "assistant", content: d.reply }]);
      loadConvs();
      if (!cid) window.history.replaceState(null, "", `#/aichat/${d.conversation.id}`);
    } catch (ex) {
      setMsgs((x) => x.slice(0, -1));
      setText(m);
      const msg = aiError(t, ex);
      if (msg) toast(msg);
    } finally { setBusy(false); }
  };
  // вопрос со строки «Спросить» на главной ИИ
  useEffect(() => {
    const q = sessionStorage.getItem("dl_ai_ask");
    if (q && !cid && !sentFirst.current) { sentFirst.current = true; sessionStorage.removeItem("dl_ai_ask"); send(q); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const del = async (id) => {
    if (!window.confirm(ch.delAsk)) return;
    try { await api(`/library/ai/conversations/${id}`, { method: "DELETE" }); loadConvs(); if (id === cid) window.location.hash = "#/aichat"; }
    catch { toast(t.error); }
  };

  return (
    <div className="ai-chat-page">
      <Crumb items={[[a.title, "#/ai"], [ch.title]]} />
      <div className="ai-chat">
        <aside className="ai-chat-side card">
          <a className="btn block" href="#/aichat" onClick={() => setMsgs([])}><Icon n="plus" s={16} /> {ch.fresh}</a>
          <div className="muted small ai-chat-h">{ch.history}</div>
          <nav>
            {convs.map((c) => (
              <div key={c.id} className={`ai-conv ${c.id === cid ? "on" : ""}`}>
                <a href={`#/aichat/${c.id}`}>{c.title || "…"}</a>
                <button onClick={() => del(c.id)} aria-label={ch.del} title={ch.del}><Icon n="trash" s={14} /></button>
              </div>
            ))}
          </nav>
        </aside>
        <section className="card ai-chat-main">
          <div className="ai-chat-msgs">
            {msgs.length === 0 && !busy ? (
              <div className="chat-empty">
                <span className="ai-tool-ico lg" style={{ margin: "0 auto 12px" }}><Icon n="spark" s={24} /></span>
                <p className="muted">{ch.empty}</p>
                <div className="starters">{ch.starters.map((s) => <button key={s} onClick={() => send(s)}>{s}<Icon n="arrow" s={14} /></button>)}</div>
              </div>
            ) : msgs.map((m) => (
              <div key={m.id} className={`msg ${m.role === "user" ? "me" : "bot"}`}>
                <div className="bubble">{m.role === "user" ? m.content : <div className="md"><Markdown text={m.content} /></div>}</div>
              </div>
            ))}
            {busy && <div className="msg bot"><div className="typing"><i /><i /><i /></div></div>}
            <div ref={end} />
          </div>
          <div className="chat-foot">
            <form className="chat-input" onSubmit={(e) => { e.preventDefault(); send(); }}>
              <textarea rows={1} value={text} placeholder={ch.ph} disabled={busy} onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
              <button className="btn send" disabled={busy || !text.trim()} aria-label={a.ask}><Icon n="send" s={18} /></button>
            </form>
            {costs.chat != null && <div className="chat-hint">{ch.note(costs.chat)}</div>}
          </div>
        </section>
      </div>
    </div>
  );
}
