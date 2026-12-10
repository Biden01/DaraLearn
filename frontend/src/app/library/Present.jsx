// Презентации учителя: список (загрузка PDF/PPTX, создание с ИИ), карточка с запуском показа на уроке и редактор слайдов.
// Ссылка (Google Slides, Google Drive, PDF/PPTX в интернете) → сервер сам скачивает файл (POST /presentations/link).
// Показ: код показа → экран в классе (/present/show/<код>) → телефон по QR становится пультом (/present/control/...).
import { useEffect, useRef, useState } from "react";
import qrcode from "qrcode-generator";
import { api, sendForm } from "../api.js";
import { Crumb, Icon, Loading, useApp } from "../ui.jsx";
import { aiError, useCosts } from "./Ai.jsx";

export function QR({ text, size = 180 }) {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  return <img className="qr" width={size} height={size} alt="QR" src={qr.createDataURL(8, 2)} />;
}

const statusBadge = { processing: "orange", ready: "green", failed: "red" };

function usePolling(load, active) {
  useEffect(() => {
    if (!active) return undefined;
    const id = setInterval(load, 3000);
    return () => clearInterval(id);
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
}

// понятный текст ошибки: коды link_* из present_link.py, иначе текст сервера или общий
export const presError = (p, err) => (err && p.linkErr[err]) || p.failed;

function LinkForm({ onClose }) {
  const { t, toast } = useApp();
  const p = t.ul.pres;
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    setBusy(true);
    try {
      const d = await api("/library/present/presentations/link", { method: "POST", body: { url: String(f.url).trim(), title: String(f.title || "").trim() } });
      window.location.hash = `#/slides/${d.id}`;
    } catch (ex) { toast(ex.status === 422 ? p.linkErr.link_bad : t.error); }
    finally { setBusy(false); }
  };
  return (
    <form className="card stack pres-link" onSubmit={submit}>
      <b>{p.linkTitle}</b>
      <label className="field">{p.linkUrl}<input name="url" type="url" required maxLength={2000} autoFocus placeholder="https://docs.google.com/presentation/d/…" /></label>
      <p className="muted small" style={{ margin: 0 }}>{p.linkHint}</p>
      <label className="field">{p.linkName}<input name="title" maxLength={300} placeholder={p.linkNamePh} /></label>
      <div className="row" style={{ flexWrap: "wrap" }}>
        <button className="btn" disabled={busy}><Icon n="link" s={16} /> {busy ? p.uploading : p.linkGo}</button>
        <button type="button" className="btn ghost" onClick={onClose}>{p.linkCancel}</button>
      </div>
    </form>
  );
}

export default function Presentations() {
  const { t, toast } = useApp();
  const p = t.ul.pres;
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const file = useRef(null);
  const load = () => api("/library/present/presentations").then(setList).catch(() => setList(false));
  useEffect(() => { load(); }, []);
  usePolling(load, !!list && list.some((x) => x.status === "processing"));

  const upload = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setBusy(true);
    try { const d = await sendForm("/library/present/presentations/upload", { file: f, title: f.name.replace(/\.[^.]+$/, "") }); window.location.hash = `#/slides/${d.id}`; }
    catch (ex) { toast(ex.code === "bad_extension" || ex.status === 400 ? p.failed : t.error); }
    finally { setBusy(false); }
  };

  return (
    <div className="pres-page">
      <Crumb items={[[p.title]]} />
      <div className="page-head">
        <div><h1>{p.title}</h1><p className="subtitle">{p.sub}</p></div>
        <div className="row" style={{ flexWrap: "wrap" }}>
          <input ref={file} type="file" accept=".pdf,.pptx" hidden onChange={upload} />
          <button className="btn ghost" disabled={busy} onClick={() => file.current.click()}><Icon n="download" s={16} /> {busy ? p.uploading : p.upload}</button>
          <button className="btn ghost" onClick={() => setLinkOpen((v) => !v)} aria-expanded={linkOpen}><Icon n="link" s={16} /> {p.byLink}</button>
          <a className="btn" href="#/aitool/presentation"><Icon n="spark" s={16} /> {p.create}</a>
        </div>
      </div>
      {linkOpen && <LinkForm onClose={() => setLinkOpen(false)} />}
      {list === null ? <Loading /> : list === false ? <p className="muted">{t.error}</p> : !list.length ? (
        <div className="card empty"><span className="ai-tool-ico lg" style={{ margin: "0 auto 12px" }}><Icon n="board" s={24} /></span><p className="muted">{p.empty}</p></div>
      ) : (
        <div className="pres-grid">
          {list.map((x) => (
            <a key={x.id} href={`#/slides/${x.id}`} className="card pres-card">
              <div className="pres-thumb">{x.slides[0] ? <img src={x.slides[0]} alt="" loading="lazy" /> : <Icon n="board" s={28} />}</div>
              <div className="pres-body">
                <b>{x.title}</b>
                <div className="row small" style={{ gap: 6, flexWrap: "wrap" }}>
                  <span className={`badge ${statusBadge[x.status] || "gray"}`}>{p.status[x.status] || x.status}</span>
                  {x.slide_count > 0 && <span className="muted">{p.slidesN(x.slide_count)}</span>}
                  {x.source === "ai" && <span className="badge">{p.ai}</span>}
                </div>
              </div>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- карточка презентации и показ
export function Slides() {
  const { t, route, toast } = useApp();
  const p = t.ul.pres;
  const id = route.param;
  const [x, setX] = useState(null);
  const [show, setShow] = useState(null);
  const [cur, setCur] = useState(0);
  const load = () => api(`/library/present/presentations/${id}`).then(setX).catch(() => setX(false));
  useEffect(() => { load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  usePolling(load, x?.status === "processing");
  if (x === null) return <Loading />;
  if (x === false) return <p className="muted">{t.error}</p>;

  const start = async () => {
    try { setShow(await api("/library/present/sessions", { method: "POST", body: { presentation_id: x.id } })); }
    catch { toast(t.error); }
  };
  const end = async () => {
    try { await api(`/library/present/sessions/${show.show_code}/end`, { method: "POST" }); } catch { /* уже закончен */ }
    setShow(null);
  };
  const rename = async () => {
    const title = window.prompt(p.rename, x.title);
    if (!title?.trim()) return;
    try { setX(await api(`/library/present/presentations/${x.id}`, { method: "PATCH", body: { title } })); } catch { toast(t.error); }
  };
  const del = async () => {
    if (!window.confirm(p.delAsk)) return;
    try { await api(`/library/present/presentations/${x.id}`, { method: "DELETE" }); window.location.hash = "#/pres"; } catch { toast(t.error); }
  };
  const origin = window.location.origin;
  const copy = (v) => navigator.clipboard?.writeText(v).then(() => toast(p.copied));

  return (
    <div className="pres-page">
      <Crumb items={[[p.title, "#/pres"], [x.title]]} />
      <div className="page-head">
        <div>
          <h1>{x.title}</h1>
          <p className="subtitle"><span className={`badge ${statusBadge[x.status] || "gray"}`}>{p.status[x.status]}</span>{" "}
            {x.slide_count > 0 && p.slidesN(x.slide_count)}</p>
        </div>
        <div className="row" style={{ flexWrap: "wrap" }}>
          {x.status === "ready" && !show && <button className="btn" onClick={start}><Icon n="board" s={16} /> {p.show}</button>}
          {x.source === "ai" && <a className="btn ghost" href={`#/slidedit/${x.id}`}>{p.edit}</a>}
          {x.source === "ai" && <a className="btn ghost" href={`/api/library/present/presentations/${x.id}/file`}><Icon n="download" s={16} /> {p.download}</a>}
          <button className="btn ghost" onClick={rename}>{p.rename}</button>
          <button className="btn ghost" onClick={del} aria-label={p.del} title={p.del}><Icon n="trash" s={16} /></button>
        </div>
      </div>

      {show && (
        <div className="card pres-live">
          <div className="pres-live-main">
            <span className="badge green">● {p.live}</span>
            <div className="muted small">{p.code}</div>
            <button className="pres-code" onClick={() => copy(show.show_code)} title={p.copy}>{show.show_code}</button>
            <p className="small">{p.step1(`${origin.replace(/^https?:\/\//, "")}/present/join`)}</p>
            <p className="small">{p.step2}</p>
            <div className="row" style={{ flexWrap: "wrap" }}>
              <a className="btn" href={`/present/show/${show.show_code}`} target="_blank" rel="noopener">{p.openScreen}</a>
              <a className="btn ghost" href={`/present/control/${show.show_code}`} target="_blank" rel="noopener">{p.remote}</a>
              <button className="btn ghost" onClick={end}>{p.end}</button>
            </div>
          </div>
          <QR text={`${origin}/present/show/${show.show_code}`} size={150} />
        </div>
      )}

      {x.status === "failed" && <div className="card soft"><Icon n="info" s={18} /> {presError(p, x.error)}</div>}
      {x.status === "processing" && <div className="card soft"><span className="typing"><i /><i /><i /></span> {p.status.processing}</div>}
      {x.slides.length > 0 && (
        <div className="pres-view">
          <div className="pres-stage card"><img src={x.slides[cur]} alt={`${cur + 1}`} /></div>
          <div className="pres-strip">
            {x.slides.map((s, i) => (
              <button key={s} className={i === cur ? "on" : ""} onClick={() => setCur(i)} aria-label={`${i + 1}`}>
                <img src={s} alt="" loading="lazy" /><span>{i + 1}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- редактор слайдов (только презентации, созданные ИИ)
const lines = (v) => (v || []).join("\n");
const unlines = (s) => s.split("\n").map((x) => x.trim()).filter(Boolean);

export function SlideEditor() {
  const { t, route, toast } = useApp();
  const p = t.ul.pres;
  const e = p.ed;
  const costs = useCosts();
  const id = route.param;
  const [d, setD] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [busy, setBusy] = useState(-1);
  const [asks, setAsks] = useState({});
  useEffect(() => {
    api(`/library/present/presentations/${id}/draft`).then(setD).catch((ex) => setD(ex.code === "not_editable" ? "ro" : false));
    api("/library/present/templates").then(setTemplates).catch(() => {});
  }, [id]);
  if (d === null) return <Loading />;
  if (d === "ro") return <div className="card empty"><p className="muted">{e.notEditable}</p><a className="btn ghost" href={`#/slides/${id}`}>←</a></div>;
  if (d === false) return <p className="muted">{t.error}</p>;

  const setSlide = (i, patch) => setD((x) => ({ ...x, slides: x.slides.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));
  const move = (i, k) => setD((x) => {
    const s = [...x.slides];
    [s[i], s[i + k]] = [s[i + k], s[i]];
    return { ...x, slides: s };
  });
  const rewrite = async (i) => {
    const instruction = (asks[i] || "").trim();
    if (instruction.length < 2) return;
    setBusy(i);
    try {
      const r = await api(`/library/present/presentations/${id}/slides/rewrite`, { method: "POST", body: { slide: d.slides[i], instruction } });
      setSlide(i, r.slide);
      setAsks((a) => ({ ...a, [i]: "" }));
    } catch (ex) { const m = aiError(t, ex); if (m) toast(m); }
    finally { setBusy(-1); }
  };
  const save = async () => {
    setBusy(-2);
    try {
      await api(`/library/present/presentations/${id}/draft`, { method: "PUT", body: { template_id: d.template_id, title: d.title, slides: d.slides } });
      toast(e.saved);
      window.location.hash = `#/slides/${id}`;
    } catch (ex) { toast(ex.code === "still_processing" ? p.status.processing : t.error); }
    finally { setBusy(-1); }
  };

  return (
    <div className="pres-page narrow">
      <Crumb items={[[p.title, "#/pres"], [d.title, `#/slides/${id}`], [e.title]]} />
      <h1>{e.title}</h1>
      <div className="card grid g-2">
        <label className="field">{e.deckTitle}<input value={d.title} maxLength={300} onChange={(ev) => setD({ ...d, title: ev.target.value })} /></label>
        <label className="field">{e.template}
          <select value={d.template_id ?? ""} onChange={(ev) => setD({ ...d, template_id: ev.target.value ? Number(ev.target.value) : null })}>
            <option value="">{e.tplNone}</option>
            {templates.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select></label>
      </div>
      {d.slides.map((s, i) => (
        <div key={i} className="card stack slide-ed">
          <div className="row between">
            <b>{e.slide(i + 1)}</b>
            <div className="row" style={{ gap: 6 }}>
              <select value={s.type} onChange={(ev) => setSlide(i, { type: ev.target.value })} aria-label="type">
                {Object.entries(e.types).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
              </select>
              <button className="btn ghost sm" disabled={i === 0} onClick={() => move(i, -1)} title={e.up}>↑</button>
              <button className="btn ghost sm" disabled={i === d.slides.length - 1} onClick={() => move(i, 1)} title={e.down}>↓</button>
              <button className="btn ghost sm" disabled={d.slides.length < 2} title={e.remove}
                onClick={() => setD({ ...d, slides: d.slides.filter((_, j) => j !== i) })}><Icon n="trash" s={14} /></button>
            </div>
          </div>
          <label className="field">{e.tTitle}<input value={s.title || ""} maxLength={300} onChange={(ev) => setSlide(i, { title: ev.target.value })} /></label>
          {s.type === "title" && <label className="field">{e.tSub}<input value={s.subtitle || ""} maxLength={500} onChange={(ev) => setSlide(i, { subtitle: ev.target.value })} /></label>}
          {s.type === "content" && <label className="field">{e.points}<textarea rows={5} value={lines(s.content)} onChange={(ev) => setSlide(i, { content: unlines(ev.target.value) })} /></label>}
          {s.type === "two_column" && (
            <div className="grid g-2">
              <label className="field">{e.left}<textarea rows={5} value={lines(s.left_content)} onChange={(ev) => setSlide(i, { left_content: unlines(ev.target.value) })} /></label>
              <label className="field">{e.right}<textarea rows={5} value={lines(s.right_content)} onChange={(ev) => setSlide(i, { right_content: unlines(ev.target.value) })} /></label>
            </div>
          )}
          <div className="slide-ai">
            <Icon n="spark" s={16} />
            <input value={asks[i] || ""} placeholder={e.rewritePh} aria-label={e.rewrite} onChange={(ev) => setAsks({ ...asks, [i]: ev.target.value })}
              onKeyDown={(ev) => { if (ev.key === "Enter") { ev.preventDefault(); rewrite(i); } }} />
            <button className="btn ghost sm" disabled={busy !== -1 || (asks[i] || "").trim().length < 2} onClick={() => rewrite(i)}>
              {busy === i ? "…" : `${e.apply}${costs.slide_rewrite != null ? ` · ${t.ul.ai.cost(costs.slide_rewrite)}` : ""}`}
            </button>
          </div>
        </div>
      ))}
      <div className="row" style={{ flexWrap: "wrap" }}>
        <button className="btn ghost" disabled={d.slides.length >= 30}
          onClick={() => setD({ ...d, slides: [...d.slides, { type: "content", title: "", content: [] }] })}><Icon n="plus" s={16} /> {e.add}</button>
        <button className="btn" disabled={busy !== -1} onClick={save}>{e.save}</button>
      </div>
    </div>
  );
}
