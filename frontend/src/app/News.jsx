// Жаңалықтар (#/news) — первый пункт меню у всех ролей. Все читают новости для своей роли;
// админ здесь же пишет, правит, закрепляет и прячет в черновики. Открыл раздел — бейдж в меню гаснет.
import { useCallback, useEffect, useState } from "react";
import { api } from "./api.js";
import { Markdown } from "./markdown.jsx";
import { Crumb, Icon, Loading, useApp } from "./ui.jsx";

const KINDS = ["news", "feature", "update"];
const ROLES = ["teacher", "curator", "student", "parent", "admin"];
const KIND_C = { news: "", feature: "green", update: "orange" };
const EMPTY = { title: "", body: "", kind: "news", audience: [], pinned: false, published: true };
const fmt = (s, lang) => (s ? new Date(s).toLocaleDateString(lang === "kk" ? "kk-KZ" : "ru-RU", { day: "numeric", month: "long", year: "numeric" }) : "");
export const newsSeen = () => window.dispatchEvent(new Event("dl:news"));

// бейдж непрочитанных у пункта «Жаңалықтар»
export function useNewsUnread(enabled, routeKey) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!enabled) return undefined;
    const load = () => api("/news/unread").then((d) => setN(d.count)).catch(() => {});
    load();
    window.addEventListener("dl:news", load);
    return () => window.removeEventListener("dl:news", load);
  }, [enabled, routeKey]);
  return n;
}

function Editor({ item, onSaved, onCancel }) {
  const { t, toast } = useApp();
  const s = t.news;
  const [f, setF] = useState(item ? { ...EMPTY, ...item } : EMPTY);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const role = (r) => setF((x) => ({ ...x, audience: x.audience.includes(r) ? x.audience.filter((y) => y !== r) : [...x.audience, r] }));

  const save = async (e) => {
    e.preventDefault();
    if (!f.title.trim()) return;
    setBusy(true);
    const body = { title: f.title.trim(), body: f.body, kind: f.kind, audience: f.audience, pinned: f.pinned, published: f.published };
    try {
      const r = await api(item ? `/news/${item.id}` : "/news", { method: item ? "PATCH" : "POST", body });
      toast(s.saved);
      onSaved(r);
    } catch { toast(t.error); } finally { setBusy(false); }
  };

  return (
    <form className="card news-edit" onSubmit={save}>
      <label className="field">{s.fTitle}<input maxLength={200} value={f.title} onChange={set("title")} autoFocus required /></label>
      <div className="field">{s.fKind}
        <div className="chips news-chips">{KINDS.map((k) => (
          <button type="button" key={k} className={`chip ${f.kind === k ? "on" : ""}`} onClick={() => setF((x) => ({ ...x, kind: k }))}>{s.kinds[k]}</button>
        ))}</div>
      </div>
      <div className="field">{s.fAudience}
        <div className="chips news-chips">
          <button type="button" className={`chip ${!f.audience.length ? "on" : ""}`} onClick={() => setF((x) => ({ ...x, audience: [] }))}>{s.everyone}</button>
          {ROLES.map((r) => (
            <button type="button" key={r} className={`chip ${f.audience.includes(r) ? "on" : ""}`} onClick={() => role(r)}>{s.roles[r]}</button>
          ))}
        </div>
      </div>
      <label className="field">
        <span className="row news-body-head">{s.fBody}
          <button type="button" className="btn ghost sm" onClick={() => setPreview((p) => !p)}><Icon n={preview ? "doc" : "eye"} s={14} /> {preview ? s.fBody : s.preview}</button>
        </span>
        {preview
          ? <div className="md news-preview"><Markdown text={f.body || "—"} /></div>
          : <textarea rows={8} maxLength={20000} value={f.body} onChange={set("body")} placeholder={s.fBodyHint} />}
      </label>
      <label className="row news-check"><input type="checkbox" checked={f.pinned} onChange={set("pinned")} /> {s.fPinned}</label>
      <label className="row news-check"><input type="checkbox" checked={f.published} onChange={set("published")} /> {s.fPublished}</label>
      <div className="row">
        <button className="btn" disabled={busy || !f.title.trim()}><Icon n="check" s={16} /> {s.save}</button>
        <button type="button" className="btn ghost" onClick={onCancel}>{s.cancel}</button>
      </div>
    </form>
  );
}

export default function News() {
  const { t, lang, user, toast } = useApp();
  const s = t.news;
  const isAdmin = user.role === "admin" && !user.impersonator;
  const [items, setItems] = useState(null);
  const [kind, setKind] = useState("");
  const [editing, setEditing] = useState(null); // null | "new" | id

  const load = useCallback(async () => {
    try {
      const feed = await api("/news");
      let list = feed.items;
      if (isAdmin) { // админ видит и черновики; «новое» — из общей ленты
        const fresh = new Set(feed.items.filter((x) => x.new).map((x) => x.id));
        list = (await api("/news/admin")).items.map((x) => ({ ...x, new: fresh.has(x.id) }));
      }
      setItems(list);
      await api("/news/seen", { method: "POST" });
      newsSeen();
    } catch { setItems(false); }
  }, [isAdmin]);
  useEffect(() => { load(); }, [load]);

  const del = async (id) => {
    if (!window.confirm(s.delAsk)) return;
    try { await api(`/news/${id}`, { method: "DELETE" }); setItems((l) => l.filter((x) => x.id !== id)); } catch { toast(t.error); }
  };
  const saved = () => { setEditing(null); load(); };

  const shown = items ? items.filter((x) => !kind || x.kind === kind) : [];
  return (
    <div className="news-page">
      <Crumb items={[[s.title]]} />
      <div className="page-head"><div><h1>{s.title}</h1><p className="subtitle">{s.sub}</p></div>
        {isAdmin && editing !== "new" && <button className="btn" onClick={() => setEditing("new")}><Icon n="plus" s={16} /> {s.add}</button>}
      </div>
      {editing === "new" && <Editor onSaved={saved} onCancel={() => setEditing(null)} />}
      {items === null ? <Loading /> : items === false ? <p className="muted">{t.error}</p> : (
        <>
          {items.length > 0 && (
            <div className="chips">
              {["", ...KINDS].map((k) => (
                <button key={k || "all"} className={`chip ${kind === k ? "on" : ""}`} onClick={() => setKind(k)}>{k ? s.kinds[k] : s.all}</button>
              ))}
            </div>
          )}
          {!shown.length ? <div className="card news-empty"><Icon n="news" s={28} /><p className="muted">{s.none}</p></div> : (
            <div className="stack news-list">
              {shown.map((x) => editing === x.id ? (
                <Editor key={x.id} item={x} onSaved={saved} onCancel={() => setEditing(null)} />
              ) : (
                <article key={x.id} className={`card news-item ${x.new ? "is-new" : ""} ${x.published ? "" : "is-draft"}`}>
                  <div className="news-meta">
                    <span className={`badge ${KIND_C[x.kind]}`}>{s.kinds[x.kind]}</span>
                    {x.pinned && <span className="badge gray"><Icon n="star" s={11} /> {s.pinned}</span>}
                    {!x.published && <span className="badge gray">{s.draft}</span>}
                    {x.new && x.published && <span className="badge red">{s.fresh}</span>}
                    {isAdmin && x.audience?.length > 0 && <span className="badge gray">{s.onlyFor(x.audience.map((r) => s.roles[r]).join(", "))}</span>}
                    <time className="muted" dateTime={x.published_at || x.created_at}>{fmt(x.published_at || x.created_at, lang)}</time>
                  </div>
                  <h2 className="news-title">{x.title}</h2>
                  {x.body && <div className="md"><Markdown text={x.body} /></div>}
                  {isAdmin && (
                    <div className="row news-actions">
                      <button className="btn ghost sm" onClick={() => setEditing(x.id)}><Icon n="doc" s={14} /> {s.edit}</button>
                      <button className="btn ghost sm" onClick={() => del(x.id)}><Icon n="trash" s={14} /> {s.del}</button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
