// Жаңалықтар (#/news) — первый пункт меню у всех ролей. Все читают новости для своей роли;
// админ здесь же пишет, правит, закрепляет и прячет в черновики. Открыл раздел — бейдж в меню гаснет.
import { useCallback, useEffect, useRef, useState } from "react";
import { api, upload } from "./api.js";
import { Markdown } from "./markdown.jsx";
import { Crumb, Icon, Loading, useApp } from "./ui.jsx";

const KINDS = ["news", "feature", "update"];
const ROLES = ["teacher", "curator", "student", "parent", "admin"];
const KIND_C = { news: "", feature: "green", update: "orange" };
const EMPTY = { title: "", body: "", kind: "news", audience: [], image: null, image_url: null, pinned: false, published: true };
const AUTOPLAY = 5000;
const LIB_ROLES = ["teacher", "curator", "admin"];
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

// Встроенные баннеры DaraUstaz — пока админ не добавил новостей с картинкой (учитель, куратор, админ)
const DEFAULT_BANNERS = [["guide", "play", "a-blue", "#/guide"], ["ai", "spark", "a-purple", "#/ai"],
  ["pres", "board", "a-orange", "#/pres"], ["library", "book", "a-green", "#/library"]];
const defaults = (s) => DEFAULT_BANNERS.map(([k, icon, art, href]) => ({ id: `d-${k}`, icon, art, href, ...s.def[k] }));

// Карусель баннеров во всю ширину: новости с картинкой, сама листается раз в 5 секунд
// (пауза под мышью, на скрытой вкладке и при «меньше движения»), стрелки, точки, свайп.
function Banner({ items, onOpen }) {
  const { t } = useApp();
  const s = t.news;
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const touch = useRef(null);
  const n = items.length;
  const go = useCallback((d) => setI((x) => (x + d + n) % n), [n]);

  useEffect(() => { if (i >= n) setI(0); }, [i, n]);
  useEffect(() => {
    if (n < 2 || paused || matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    const id = setInterval(() => { if (!document.hidden) go(1); }, AUTOPLAY);
    return () => clearInterval(id);
  }, [n, paused, go, i]);

  if (!n) return null;
  const onKey = (e) => {
    if (e.key === "ArrowRight") go(1);
    if (e.key === "ArrowLeft") go(-1);
  };
  return (
    <section className="news-banner" role="region" aria-roledescription="carousel" aria-label={s.title} tabIndex={0} onKeyDown={onKey}
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}
      onTouchStart={(e) => { touch.current = e.touches[0].clientX; setPaused(true); }}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - (touch.current ?? e.changedTouches[0].clientX);
        if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
        touch.current = null; setPaused(false);
      }}>
      <div className="nb-track" style={{ transform: `translateX(-${i * 100}%)` }}>
        {items.map((x, k) => (
          <button key={x.id} type="button" className={`nb-slide ${x.art ? `nb-art ${x.art}` : ""}`} aria-hidden={k !== i} tabIndex={k === i ? 0 : -1}
            aria-label={x.title} onClick={() => (x.href ? (window.location.hash = x.href) : onOpen(x.id))}>
            {x.image_url ? <img src={x.image_url} alt="" draggable="false" loading={k === 0 ? "eager" : "lazy"} /> : (
              <span className="nb-deco" aria-hidden="true"><Icon n={x.icon} s={180} /></span>
            )}
            <span className="nb-shade" />
            <span className="nb-text">
              <span className="nb-kind">{x.label || s.kinds[x.kind]}</span>
              <span className="nb-title">{x.title}</span>
              {x.sub && <span className="nb-sub">{x.sub}</span>}
              {x.cta && <span className="nb-cta">{x.cta} <Icon n="arrow" s={16} /></span>}
            </span>
          </button>
        ))}
      </div>
      {n > 1 && (
        <>
          <button type="button" className="nb-arrow prev" aria-label="‹" onClick={() => go(-1)}><Icon n="chevl" s={20} /></button>
          <button type="button" className="nb-arrow next" aria-label="›" onClick={() => go(1)}><Icon n="chev" s={20} /></button>
          <div className="nb-dots">
            {items.map((x, k) => (
              <button key={x.id} type="button" className={k === i ? "on" : ""} aria-label={`${k + 1} / ${n}`} aria-current={k === i}
                onClick={() => setI(k)}>{k === i && !paused && <i key={i} style={{ animationDuration: `${AUTOPLAY}ms` }} />}</button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function Editor({ item, onSaved, onCancel }) {
  const { t, toast } = useApp();
  const s = t.news;
  const [f, setF] = useState(item ? { ...EMPTY, ...item } : EMPTY);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const [uploading, setUploading] = useState(false);
  const pickImage = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const r = await upload("/news/image", file);
      setF((x) => ({ ...x, image: r.path, image_url: r.url }));
    } catch (err) { toast(err.status === 413 ? s.tooBig : err.code === "file_type" ? s.badType : t.error); } finally { setUploading(false); }
  };
  const role = (r) => setF((x) => ({ ...x, audience: x.audience.includes(r) ? x.audience.filter((y) => y !== r) : [...x.audience, r] }));

  const save = async (e) => {
    e.preventDefault();
    if (!f.title.trim()) return;
    setBusy(true);
    const body = { title: f.title.trim(), body: f.body, kind: f.kind, audience: f.audience, image: f.image || null, pinned: f.pinned, published: f.published };
    try {
      const r = await api(item ? `/news/${item.id}` : "/news", { method: item ? "PATCH" : "POST", body });
      toast(s.saved);
      onSaved(r);
    } catch { toast(t.error); } finally { setBusy(false); }
  };

  return (
    <form className="card news-edit" onSubmit={save}>
      <label className="field">{s.fTitle}<input maxLength={200} value={f.title} onChange={set("title")} autoFocus required /></label>
      <div className="field">{s.fImage}
        {f.image_url ? (
          <div className="news-img-prev">
            <img src={f.image_url} alt="" />
            <div className="row">
              <label className="btn ghost sm"><Icon n="download" s={14} /> {s.imgChange}
                <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={pickImage} /></label>
              <button type="button" className="btn ghost sm" onClick={() => setF((x) => ({ ...x, image: null, image_url: null }))}><Icon n="trash" s={14} /> {s.imgRemove}</button>
            </div>
          </div>
        ) : (
          <label className={`news-img-drop ${uploading ? "busy" : ""}`}>
            <Icon n="plus" s={22} /><b>{uploading ? "…" : s.imgAdd}</b><span>{s.imgHint}</span>
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={pickImage} disabled={uploading} />
          </label>
        )}
      </div>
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
        <button className="btn" disabled={busy || uploading || !f.title.trim()}><Icon n="check" s={16} /> {s.save}</button>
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
  const open = (id) => {
    setKind("");
    requestAnimationFrame(() => document.getElementById(`news-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const own = items ? items.filter((x) => x.image_url && x.published) : [];
  const banners = own.length || !LIB_ROLES.includes(user.role) ? own : defaults(s);

  const shown = items ? items.filter((x) => !kind || x.kind === kind) : [];
  return (
    <div className="news-page">
      <Crumb items={[[s.title]]} />
      <div className="page-head"><div><h1>{s.title}</h1><p className="subtitle">{s.sub}</p></div>
        {isAdmin && editing !== "new" && <button className="btn" onClick={() => setEditing("new")}><Icon n="plus" s={16} /> {s.add}</button>}
      </div>
      <Banner items={banners} onOpen={open} />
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
                <article key={x.id} id={`news-${x.id}`} className={`card news-item ${x.new ? "is-new" : ""} ${x.published ? "" : "is-draft"}`}>
                  <div className="news-meta">
                    <span className={`badge ${KIND_C[x.kind]}`}>{s.kinds[x.kind]}</span>
                    {x.pinned && <span className="badge gray"><Icon n="star" s={11} /> {s.pinned}</span>}
                    {!x.published && <span className="badge gray">{s.draft}</span>}
                    {x.new && x.published && <span className="badge red">{s.fresh}</span>}
                    {isAdmin && x.audience?.length > 0 && <span className="badge gray">{s.onlyFor(x.audience.map((r) => s.roles[r]).join(", "))}</span>}
                    <time className="muted" dateTime={x.published_at || x.created_at}>{fmt(x.published_at || x.created_at, lang)}</time>
                  </div>
                  <h2 className="news-title">{x.title}</h2>
                  {x.image_url && <img className="news-img" src={x.image_url} alt="" loading="lazy" />}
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
