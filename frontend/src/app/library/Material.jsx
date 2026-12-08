// Материал библиотеки: просмотр (PDF, презентация, видео, встроенная игра/квиз по ссылке), избранное, похожие.
// Открытие засчитывается в бесплатный лимит месяца (на сервере); при исчерпании — 402 и окно оплаты.
import { useEffect, useState } from "react";
import { api } from "../api.js";
import { Crumb, Icon, Loading, useApp } from "../ui.jsx";
import { MaterialBody } from "./Ai.jsx";

const JUNK = new Set(["", "none", "null", "undefined", "-"]);
const clean = (v) => (v && !JUNK.has(String(v).trim().toLowerCase()) ? String(v).trim() : null);
const abs = (u) => (/^https?:\/\//.test(u) ? u : `${window.location.origin}/${u.replace(/^\//, "")}`);

// что показывать: {kind: "frame"|"video"|"img"|"link", src}
export function viewerOf(c) {
  const url = clean(c.url);
  const file = clean(c.file);
  const video = clean(c.video);
  const ext = (file || "").split("?")[0].split(".").pop().toLowerCase();
  if (file && ext === "pdf") return { kind: "frame", src: file, open: file };
  if (file && ["ppt", "pptx", "doc", "docx", "xls", "xlsx"].includes(ext)) {
    // Office Online показывает документ по публичной ссылке
    return { kind: "frame", src: `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(abs(file))}`, open: file };
  }
  if (file && ["png", "jpg", "jpeg", "gif", "webp"].includes(ext)) return { kind: "img", src: file, open: file };
  if (file && ["mp4", "webm", "mov"].includes(ext)) return { kind: "video", src: file, open: file };
  if (url?.startsWith("<iframe")) {
    const src = url.match(/src=["']([^"']+)["']/i)?.[1];
    if (src) return { kind: "frame", src, open: src };
  }
  if (url?.startsWith("<a ")) {
    const href = url.match(/href=["']([^"']+)["']/i)?.[1];
    if (href) return { kind: "link", src: href, open: href };
  }
  const yt = (url || video || "").match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/);
  if (yt) return { kind: "frame", src: `https://www.youtube.com/embed/${yt[1]}`, open: url || video };
  if (url && /^https?:\/\//.test(url)) return { kind: "frame", src: url, open: url };
  if (video) return { kind: "video", src: video, open: video };
  if (file) return { kind: "link", src: file, open: file };
  return null;
}

function Viewer({ c }) {
  const { t } = useApp();
  const v = viewerOf(c);
  if (c.broken || !v) return <div className="card empty"><Icon n="info" s={28} /><p className="muted">{c.broken ? t.ul.card.broken : t.ul.card.nothing}</p></div>;
  if (v.kind === "frame") return <div className="lib-frame"><iframe src={v.src} title={c.name} allowFullScreen allow="fullscreen; autoplay" /></div>;
  if (v.kind === "video") return <video className="lib-video" src={v.src} controls preload="metadata" />;
  if (v.kind === "img") return <img className="lib-img" src={v.src} alt={c.name} />;
  return (
    <div className="card empty">
      <a className="btn" href={v.src} target="_blank" rel="noopener noreferrer"><Icon n="download" s={18} /> {t.ul.card.open}</a>
    </div>
  );
}

export default function Material() {
  const { t, route, toast, user } = useApp();
  const s = t.ul;
  const [c, setC] = useState(null);
  const [err, setErr] = useState(null);

  // гостю — превью без файла и ссылки (для поисковиков и «поделиться»), открыть — после входа
  useEffect(() => {
    api(`/library/cards/${route.param}${user ? "" : "/preview"}`).then(setC).catch((e) => setErr(e.status || 500));
  }, [route.param, user]);

  if (err === 402) {
    return (
      <div className="lib-page">
        <Crumb items={[[s.card.back, "#/library"]]} />
        <div className="card empty"><Icon n="lock" s={28} /><h2>{s.pay.viewsLimit}</h2>
          <a className="btn" href="#/billing">{s.pay.toBilling}</a></div>
      </div>
    );
  }
  if (err) return <p className="muted">{t.error}</p>;
  if (!c) return <Loading />;

  const fav = async () => {
    const on = !c.favorite;
    setC({ ...c, favorite: on, favorites: c.favorites + (on ? 1 : -1) });
    try { await api(`/library/cards/${c.id}/favorite`, { method: on ? "PUT" : "DELETE" }); } catch { toast(t.error); }
  };
  const remove = async () => {
    if (!window.confirm(s.card.removeAsk)) return;
    await api(`/library/cards/${c.id}`, { method: "DELETE" });
    toast(s.card.removed);
    window.location.hash = "#/library/mine";
  };
  const v = viewerOf(c);
  const meta = [c.type, ...(c.subjects || []).map((x) => s.subj[x] || x), c.for_all_subjects && s.subj.all,
    c.grade ? s.cat.grade(c.grade) : c.level && s.levels[c.level], c.topic].filter(Boolean);

  return (
    <div className="lib-page">
      <Crumb items={[[s.card.back, "#/library"], [c.name]]} />
      <div className="page-head">
        <div style={{ minWidth: 0 }}>
          <h1 className="lib-h1">{c.name}</h1>
          <div className="lib-meta">{meta.map((m) => <span key={m} className="badge gray">{m}</span>)}</div>
          {c.author && <p className="muted small lib-author" style={{ margin: "8px 0 0" }}><Icon n="user" s={15} /> {s.card.author}: <b>{c.author.name}</b></p>}
        </div>
        {user && <div className="row">
          <button className={`btn ghost sm ${c.favorite ? "lib-faved" : ""}`} onClick={fav} aria-pressed={c.favorite}>
            <Icon n="star" s={16} /> {c.favorite ? s.card.faved : s.card.fav}
          </button>
          {c.ai && c.file ? <a className="btn ghost sm" href={c.file} download><Icon n="download" s={16} /> {s.card.download}</a>
            : v?.open && <a className="btn ghost sm" href={v.open} target="_blank" rel="noopener noreferrer">{s.card.open}</a>}
          {c.can_edit && <button className="btn ghost sm" onClick={remove}><Icon n="trash" s={16} /></button>}
        </div>}
      </div>
      {user ? (c.ai ? <MaterialBody m={c.ai} /> : <Viewer c={c} />) : (
        <div className="card lib-guest-lock">
          {c.images?.[0] && <img src={c.images[0]} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.display = "none"; }} />}
          <Icon n="lock" s={28} />
          <h2>{s.guest.lockTitle}</h2>
          <p className="muted">{s.guest.lockText}</p>
          <div className="row" style={{ justifyContent: "center", flexWrap: "wrap" }}>
            <a className="btn" href="#register">{s.guest.register}</a>
            <a className="btn ghost" href="#login">{s.guest.login}</a>
          </div>
        </div>
      )}
      <div className="row between lib-under">
        {c.description ? <p className="lib-desc">{c.description}</p> : <span />}
        <div className="muted small" style={{ textAlign: "right" }}>
          {c.favorites > 0 && <div>{s.card.favorites(c.favorites)}</div>}
          {c.access?.limited && <div>{s.card.views(c.access.used, c.access.limit)} · <a className="link" href="#/billing">{s.pay.toBilling}</a></div>}
        </div>
      </div>
    </div>
  );
}
