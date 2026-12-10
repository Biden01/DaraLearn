// «DaraUstaz-ты қалай қолдану / Как пользоваться DaraUstaz» (#/guide) — видеоуроки, пункт меню под «Жаңалықтар».
// Ссылки на YouTube и Vimeo встраиваются плеером, .mp4/.webm — тегом video. Админ добавляет, правит, двигает и скрывает уроки.
// Вместо ссылки админ может загрузить видеофайл с компьютера (POST /tutorials/video, до 100 МБ — как LIMITS и client_max_body_size nginx).
// У урока может быть вторая ссылка — вертикальная версия 9:16: на телефоне показываем её (в вертикальном плеере), на компьютере — основную.
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api.js";
import { Crumb, Icon, Loading, useApp } from "./ui.jsx";

const EMPTY = { title: "", description: "", video_url: "", video_url_mobile: "", published: true };

// телефон: узкий экран или сенсорный экран в портретной ориентации (планшет, повёрнутый вертикально)
const MOBILE_Q = "(max-width: 760px), (pointer: coarse) and (orientation: portrait)";
function useMobile() {
  const mq = typeof window !== "undefined" && window.matchMedia ? window.matchMedia(MOBILE_Q) : null;
  const [m, setM] = useState(() => !!mq?.matches);
  useEffect(() => {
    if (!mq) return undefined;
    const on = () => setM(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return m;
}

const MAX_MB = 100;

// загрузка видео с процентами (fetch прогресс отправки не показывает)
function uploadVideo(file, onProgress) {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("POST", "/api/tutorials/video");
    x.withCredentials = true;
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    x.onload = () => {
      let d = null;
      try { d = JSON.parse(x.responseText); } catch { /* nginx отвечает HTML */ }
      if (x.status >= 200 && x.status < 300 && d) resolve(d);
      else reject(Object.assign(new Error("upload"), { status: x.status, code: typeof d?.detail === "string" ? d.detail : null }));
    };
    x.onerror = () => reject(Object.assign(new Error("upload"), { status: 0 }));
    const fd = new FormData();
    fd.append("file", file);
    x.send(fd);
  });
}

// поле видео: ссылка или загруженный файл
function VideoField({ label, value, onChange, hint, placeholder, required }) {
  const { t, toast } = useApp();
  const s = t.guide;
  const inp = useRef(null);
  const [pct, setPct] = useState(null);
  const v = videoInfo(value);
  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX_MB * 1024 * 1024) { toast(s.tooBig); return; }
    setPct(0);
    try {
      const r = await uploadVideo(file, setPct);
      onChange(r.url);
    } catch (err) {
      toast(err.status === 413 ? s.tooBig : err.code === "file_type" ? s.badType : t.error);
    } finally { setPct(null); }
  };
  const own = value.startsWith("/uploads/");
  return (
    <div className="field">
      <span>{label}</span>
      <div className="row guide-vf">
        <input type="text" inputMode="url" maxLength={500} value={value} onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder} required={required} disabled={pct !== null} aria-label={label} />
        <input ref={inp} type="file" accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov" hidden onChange={pick} />
        <button type="button" className="btn ghost" disabled={pct !== null} onClick={() => inp.current.click()}>
          <Icon n="download" s={16} /> {pct !== null ? s.uploading(pct) : s.upload}
        </button>
      </div>
      {pct !== null && <div className="guide-progress"><i style={{ width: `${pct}%` }} /></div>}
      {own && v.file && <video className="guide-preview" src={value} controls preload="metadata" playsInline />}
      <span className="muted small">{value && !own && !v.embed && !v.file ? s.urlWarn : hint}</span>
    </div>
  );
}

// какое видео показать на этом устройстве и вертикальное ли оно
export function pickVideo(item, mobile) {
  const url = (mobile && item.video_url_mobile) || item.video_url;
  return { url, vertical: url === item.video_url_mobile || /youtube\.com\/shorts\//.test(url) };
}

// ссылка → {embed, thumb, file}
export function videoInfo(url) {
  const u = (url || "").trim();
  const yt = u.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})/);
  if (yt) return { embed: `https://www.youtube-nocookie.com/embed/${yt[1]}?autoplay=1&rel=0`, thumb: `https://i.ytimg.com/vi/${yt[1]}/hqdefault.jpg` };
  const vm = u.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vm) return { embed: `https://player.vimeo.com/video/${vm[1]}?autoplay=1` };
  if (/\.(mp4|webm|mov)(\?|#|$)/i.test(u)) return { file: u };
  return {};
}

function Player({ item, mobile, onClose }) {
  const pick = pickVideo(item, mobile);
  const v = videoInfo(pick.url);
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="guide-back" onClick={onClose}>
      <div className={`guide-player ${pick.vertical ? "vert" : ""}`} role="dialog" aria-modal="true" aria-label={item.title} onClick={(e) => e.stopPropagation()}>
        <button className="guide-close" aria-label="×" onClick={onClose}><Icon n="x" s={20} /></button>
        <div className="guide-frame">
          {v.embed ? <iframe src={v.embed} title={item.title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
            : v.file ? <video src={v.file} controls autoPlay playsInline />
            : null}
        </div>
        <div className="guide-cap"><b>{item.title}</b>{item.description && <p>{item.description}</p>}</div>
      </div>
    </div>
  );
}

function Editor({ item, onSaved, onCancel }) {
  const { t, toast } = useApp();
  const s = t.guide;
  const [f, setF] = useState(item ? { ...EMPTY, ...item, video_url_mobile: item.video_url_mobile || "" } : EMPTY);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const setV = (k) => (val) => setF((x) => ({ ...x, [k]: val }));
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    const body = { title: f.title.trim(), description: f.description, video_url: f.video_url.trim(),
      video_url_mobile: f.video_url_mobile.trim(), published: f.published };
    try {
      await api(item ? `/tutorials/${item.id}` : "/tutorials", { method: item ? "PATCH" : "POST", body });
      toast(s.saved);
      onSaved();
    } catch (err) { toast(err.status === 422 ? s.badUrl : t.error); } finally { setBusy(false); }
  };
  return (
    <form className="card guide-edit" onSubmit={save}>
      <label className="field">{s.fTitle}<input maxLength={200} value={f.title} onChange={set("title")} autoFocus required /></label>
      <VideoField label={s.fUrl} value={f.video_url} onChange={setV("video_url")} hint={s.urlHint} placeholder="https://youtu.be/…" required />
      <VideoField label={s.fUrlMobile} value={f.video_url_mobile} onChange={setV("video_url_mobile")} hint={s.mobileHint} placeholder="https://youtube.com/shorts/…" />
      <label className="field">{s.fDesc}<textarea rows={3} maxLength={3000} value={f.description} onChange={set("description")} /></label>
      <label className="row news-check"><input type="checkbox" checked={f.published} onChange={set("published")} /> {s.fPublished}</label>
      <div className="row">
        <button className="btn" disabled={busy || !f.title.trim() || !f.video_url.trim()}><Icon n="check" s={16} /> {s.save}</button>
        <button type="button" className="btn ghost" onClick={onCancel}>{s.cancel}</button>
      </div>
    </form>
  );
}

export default function Guide() {
  const { t, user, toast } = useApp();
  const s = t.guide;
  const isAdmin = user.role === "admin" && !user.impersonator;
  const [items, setItems] = useState(null);
  const [editing, setEditing] = useState(null); // null | "new" | id
  const [playing, setPlaying] = useState(null);
  const mobile = useMobile();

  const load = useCallback(() => api("/tutorials").then((d) => setItems(d.items)).catch(() => setItems(false)), []);
  useEffect(() => { load(); }, [load]);

  const saved = () => { setEditing(null); load(); };
  const del = async (id) => {
    if (!window.confirm(s.delAsk)) return;
    try { await api(`/tutorials/${id}`, { method: "DELETE" }); load(); } catch { toast(t.error); }
  };
  // сдвинуть на место соседа: меняемся позициями
  const move = async (k, d) => {
    const a = items[k];
    const b = items[k + d];
    if (!b) return;
    try {
      await api(`/tutorials/${a.id}`, { method: "PATCH", body: { position: b.position } });
      await api(`/tutorials/${b.id}`, { method: "PATCH", body: { position: a.position } });
      load();
    } catch { toast(t.error); }
  };

  return (
    <div className="guide-page">
      <Crumb items={[[s.nav]]} />
      <section className="guide-hero">
        <div className="guide-hero-ico"><Icon n="play" s={30} /></div>
        <div className="guide-hero-txt">
          <h1>{s.title}</h1>
          <p>{s.sub}</p>
        </div>
        {isAdmin && editing !== "new" && <button className="btn guide-add" onClick={() => setEditing("new")}><Icon n="plus" s={16} /> {s.add}</button>}
      </section>
      {editing === "new" && <Editor onSaved={saved} onCancel={() => setEditing(null)} />}
      {items === null ? <Loading /> : items === false ? <p className="muted">{t.error}</p> : !items.length ? (
        <div className="card guide-empty">
          <div className="guide-empty-ico"><Icon n="play" s={34} /></div>
          <h3>{s.none}</h3>
          <p className="muted">{s.noneSub}</p>
        </div>
      ) : (
        <div className="guide-grid">
          {items.map((x, k) => {
            if (editing === x.id) return <Editor key={x.id} item={x} onSaved={saved} onCancel={() => setEditing(null)} />;
            const pick = pickVideo(x, mobile);
            const v = videoInfo(pick.url);
            const playable = v.embed || v.file;
            return (
              <article key={x.id} className={`guide-card ${x.published ? "" : "is-draft"}`}>
                <button type="button" className="guide-thumb" onClick={() => (playable ? setPlaying(x) : window.open(pick.url, "_blank", "noopener"))}
                  aria-label={`${s.watch}: ${x.title}`}>
                  {v.thumb ? <img src={v.thumb} alt="" loading="lazy" />
                    : v.file ? <video src={`${v.file}#t=1`} muted preload="metadata" playsInline tabIndex={-1} />
                    : <span className="guide-thumb-bg" />}
                  <span className="guide-num">{k + 1}</span>
                  <span className="guide-play"><svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor" /></svg></span>
                </button>
                <div className="guide-body">
                  {!x.published && <span className="badge gray">{s.hidden}</span>}
                  {isAdmin && x.video_url_mobile && <span className="badge">{s.hasMobile}</span>}
                  <h3>{x.title}</h3>
                  {x.description && <p className="muted">{x.description}</p>}
                  {isAdmin && (
                    <div className="row guide-actions">
                      <button className="btn ghost sm" onClick={() => setEditing(x.id)} aria-label={s.edit}><Icon n="doc" s={14} /></button>
                      <button className="btn ghost sm" onClick={() => move(k, -1)} disabled={!k} aria-label={s.up}><Icon n="chevl" s={14} /></button>
                      <button className="btn ghost sm" onClick={() => move(k, 1)} disabled={k === items.length - 1} aria-label={s.down}><Icon n="chev" s={14} /></button>
                      <button className="btn ghost sm" onClick={() => del(x.id)} aria-label={s.del}><Icon n="trash" s={14} /></button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
      {playing && <Player item={playing} mobile={mobile} onClose={() => setPlaying(null)} />}
    </div>
  );
}
