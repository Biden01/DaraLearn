// ҚМЖ (краткосрочные планы): таблица по предмету, классу и четверти; свои планы с файлами.
// Фильтры живут в адресе (#/kmzh?subject=math&grade=5&quarter=1).
import { useEffect, useRef, useState } from "react";
import { api, sendForm } from "../api.js";
import { Crumb, Icon, Loading, useApp } from "../ui.jsx";
import { GRADES, subjectOptions } from "./Ai.jsx";

const PAGE = 100;
const qs = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== "")).toString();

function PlanForm({ init, onSave, onCancel }) {
  const { t } = useApp();
  const k = t.ul.kmzh;
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    setBusy(true);
    try {
      await onSave({ title: f.title.trim(), text: f.text || null, subject: f.subject || undefined, grade: Number(f.grade),
        quarter: Number(f.quarter), hour: Number(f.hour || 1) });
    } finally { setBusy(false); }
  };
  return (
    <form className="card stack" onSubmit={submit}>
      <h3 style={{ margin: 0 }}>{init?.id ? k.form.edit : k.form.title}</h3>
      {!init?.id && (
        <label className="field">{k.subject}
          <select name="subject" defaultValue={init?.subject || "math"}>{subjectOptions(t).map(([s, n]) => <option key={s} value={s}>{n}</option>)}</select></label>
      )}
      <div className="grid g-3">
        <label className="field">{k.grade}
          <select name="grade" defaultValue={init?.grade ?? 5}>{GRADES.map((g) => <option key={g} value={g}>{t.ul.cat.grade(g)}</option>)}</select></label>
        <label className="field">{k.quarterL}
          <select name="quarter" defaultValue={init?.quarter ?? 1}>{[1, 2, 3, 4].map((q) => <option key={q} value={q}>{k.quarter(q)}</option>)}</select></label>
        <label className="field">{k.form.hour}<input name="hour" type="number" min={1} max={10} defaultValue={init?.hour ?? 1} /></label>
      </div>
      <label className="field">{k.form.topic}<input name="title" required minLength={2} maxLength={2000} defaultValue={init?.title || ""} /></label>
      <label className="field">{k.form.text}<textarea name="text" rows={6} maxLength={20000} defaultValue={init?.text || ""} /></label>
      <div className="row">
        <button className="btn" disabled={busy}>{k.form.save}</button>
        <button type="button" className="btn ghost" onClick={onCancel}>{k.form.cancel}</button>
      </div>
    </form>
  );
}

export default function Kmzh() {
  const { t, route, toast } = useApp();
  const k = t.ul.kmzh;
  const [f, setF] = useState(() => ({
    subject: route.query.get("subject") || "math", grade: route.query.get("grade") || "5",
    quarter: route.query.get("quarter") || "1", q: route.query.get("q") || "", mine: route.query.get("mine") || "",
  }));
  const [q, setQ] = useState(f.q);
  const [data, setData] = useState(null);
  const [adding, setAdding] = useState(false);
  const seq = useRef(0);

  useEffect(() => { const id = setTimeout(() => setF((x) => ({ ...x, q: q.trim() })), 350); return () => clearTimeout(id); }, [q]);
  useEffect(() => {
    const h = `#/kmzh?${qs(f)}`;
    if (window.location.hash !== h) window.history.replaceState(null, "", h);
    const n = ++seq.current;
    setData(null);
    const params = { subject: f.mine ? undefined : f.subject, grade: f.mine ? undefined : f.grade, quarter: f.mine ? undefined : f.quarter, q: f.q, mine: f.mine ? "true" : undefined, limit: PAGE };
    api(`/library/kmzh?${qs(params)}`).then((d) => n === seq.current && setData(d)).catch(() => n === seq.current && setData(false));
  }, [f]);
  const set = (key) => (e) => setF((x) => ({ ...x, [key]: e.target?.value ?? e }));

  const create = async (body) => {
    try { const p = await api("/library/kmzh", { method: "POST", body }); window.location.hash = `#/kmzhp/${p.id}`; }
    catch { toast(t.error); }
  };

  return (
    <div className="kmzh-page">
      <Crumb items={[[k.title]]} />
      <div className="page-head">
        <div><h1>{k.title}</h1><p className="subtitle">{k.sub}</p></div>
        <div className="row" style={{ flexWrap: "wrap" }}>
          <a className="btn ghost" href="#/aitool/lesson_plan"><Icon n="spark" s={16} /> {t.ul.ai.tools.lesson_plan[0]}</a>
          <button className="btn" onClick={() => setAdding(true)}><Icon n="plus" s={16} /> {k.add}</button>
        </div>
      </div>
      {adding && <PlanForm init={{ subject: f.subject, grade: Number(f.grade), quarter: Number(f.quarter) }} onSave={create} onCancel={() => setAdding(false)} />}

      <div className="card kmzh-filters">
        <label className="field">{k.subject}
          <select value={f.subject} onChange={set("subject")} disabled={!!f.mine}>{subjectOptions(t).map(([s, n]) => <option key={s} value={s}>{n}</option>)}</select></label>
        <label className="field">{k.grade}
          <select value={f.grade} onChange={set("grade")} disabled={!!f.mine}>{GRADES.map((g) => <option key={g} value={g}>{t.ul.cat.grade(g)}</option>)}</select></label>
        <div className="field">{k.quarterL}
          <div className="tabs" role="tablist">
            {["1", "2", "3", "4"].map((x) => (
              <button key={x} role="tab" aria-selected={f.quarter === x} className={f.quarter === x ? "on" : ""} disabled={!!f.mine}
                onClick={() => setF((y) => ({ ...y, quarter: x }))}>{k.quarter(x)}</button>
            ))}
          </div>
        </div>
        <label className="lib-search kmzh-search">
          <Icon n="search" s={18} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={k.search} aria-label={k.search} />
        </label>
        <label className="row small kmzh-mine">
          <input type="checkbox" checked={!!f.mine} onChange={(e) => setF((x) => ({ ...x, mine: e.target.checked ? "1" : "" }))} /> {k.mine}
        </label>
      </div>

      {data === null ? <Loading /> : data === false ? <p className="muted">{t.error}</p> : !data.items.length ? (
        <div className="card empty"><p className="muted">{k.empty}</p></div>
      ) : (
        <div className="card x-scroll">
          <table className="tbl kmzh-tbl">
            <thead><tr><th>№</th><th>{k.topic}</th><th>{k.hour}</th><th>{k.author}</th><th>{k.files}</th></tr></thead>
            <tbody>
              {data.items.map((p, i) => (
                <tr key={p.id} onClick={() => { window.location.hash = `#/kmzhp/${p.id}`; }}>
                  <td className="muted">{i + 1}</td>
                  <td><a href={`#/kmzhp/${p.id}`} onClick={(e) => e.stopPropagation()}>{p.title}</a>
                    {f.mine && <div className="muted small">{t.ul.cat.grade(p.grade)} · {k.quarter(p.quarter)}</div>}</td>
                  <td>{p.hour}</td>
                  <td className="muted small">{p.author || "—"}</td>
                  <td>{p.files > 0 ? <span className="badge">{p.files}</span> : <span className="muted">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ---------- карточка плана
export function KmzhPlan() {
  const { t, route, toast } = useApp();
  const k = t.ul.kmzh;
  const [p, setP] = useState(null);
  const [edit, setEdit] = useState(false);
  const file = useRef(null);
  const load = () => api(`/library/kmzh/${route.param}`).then(setP).catch(() => setP(false));
  useEffect(() => { load(); }, [route.param]); // eslint-disable-line react-hooks/exhaustive-deps
  if (p === null) return <Loading />;
  if (p === false) return <p className="muted">{t.error}</p>;

  const save = async (body) => {
    const { subject, ...rest } = body; // предмет после создания не меняется
    try { setP({ ...p, ...(await api(`/library/kmzh/${p.id}`, { method: "PATCH", body: rest })) }); setEdit(false); } catch { toast(t.error); }
  };
  const del = async () => {
    if (!window.confirm(k.delAsk)) return;
    try { await api(`/library/kmzh/${p.id}`, { method: "DELETE" }); window.location.hash = "#/kmzh"; } catch { toast(t.error); }
  };
  const attach = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try { await sendForm(`/library/kmzh/${p.id}/files`, { file: f }); load(); } catch (ex) { toast(ex.code === "too_many_files" ? "10 max" : t.error); }
  };
  const delFile = async (id) => {
    if (!window.confirm(k.fileDelAsk)) return;
    try { await api(`/library/kmzh/files/${id}`, { method: "DELETE" }); load(); } catch { toast(t.error); }
  };
  const viewer = (url) => (/\.(pdf)$/i.test(url) ? url : /\.(docx?|pptx?|xlsx?)$/i.test(url)
    ? `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(window.location.origin + url)}` : null);
  const first = p.file_list.find((x) => /\.pdf$/i.test(x.url)) || p.file_list.find((x) => viewer(x.url)); // PDF — без внешнего просмотрщика

  return (
    <div className="kmzh-page narrow">
      <Crumb items={[[k.title, "#/kmzh"], [p.title.slice(0, 60)]]} />
      <div className="page-head">
        <div>
          <h1 className="kmzh-title">{p.title}</h1>
          <p className="subtitle">{[p.grade != null && t.ul.cat.grade(p.grade), p.quarter && k.quarter(p.quarter), `${k.hour}: ${p.hour}`, p.author].filter(Boolean).join(" · ")}</p>
        </div>
        {p.can_edit && (
          <div className="row" style={{ flexWrap: "wrap" }}>
            <button className="btn ghost" onClick={() => setEdit(true)}>{k.edit}</button>
            <input ref={file} type="file" hidden onChange={attach} />
            <button className="btn ghost" onClick={() => file.current.click()}><Icon n="clip" s={16} /> {k.attach}</button>
            <button className="btn ghost" onClick={del} aria-label={k.del} title={k.del}><Icon n="trash" s={16} /></button>
          </div>
        )}
      </div>
      {edit && <PlanForm init={p} onSave={save} onCancel={() => setEdit(false)} />}
      {p.text ? <div className="card kmzh-text">{p.text}</div> : !p.file_list.length && <p className="muted">{k.noText}</p>}
      {p.file_list.length > 0 && (
        <div className="card stack">
          <b>{k.files}</b>
          {p.file_list.map((x, i) => (
            <div key={x.id ?? `f${i}`} className="row between kmzh-file">
              <a href={x.url} target="_blank" rel="noopener noreferrer"><Icon n="doc" s={16} /> {x.url.split("/").pop()}</a>
              <span className="row" style={{ gap: 6 }}>
                <span className="badge gray">{x.type}</span>
                {p.can_edit && x.id != null && <button className="btn ghost sm" onClick={() => delFile(x.id)} aria-label={k.del}><Icon n="trash" s={14} /></button>}
              </span>
            </div>
          ))}
          {first && <iframe className="kmzh-view" src={viewer(first.url)} title={p.title} />}
        </div>
      )}
    </div>
  );
}
