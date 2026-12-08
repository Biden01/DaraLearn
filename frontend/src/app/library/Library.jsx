// Библиотека DaraUstaz: один каталог вместо прежних «предметы → окна → материалы».
// Слева фасеты со счётчиками (каждый учитывает остальные выбранные фильтры), сверху поиск, чипы выбранного и сортировка.
// Фильтры живут в адресе (#/library?subject=math&grade=5) — ссылкой можно поделиться, «назад» возвращает к выдаче.
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api.js";
import { Crumb, Icon, useApp } from "../ui.jsx";

const PAGE = 24;
const KEYS = ["subject", "level", "type_id", "grade", "lang", "q", "sort"];

function readFilters(query) {
  const f = {};
  for (const k of KEYS) if (query.get(k)) f[k] = query.get(k);
  return f;
}

function qs(obj) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(obj)) if (v !== undefined && v !== null && v !== "") p.set(k, v);
  return p.toString();
}

function Facet({ title, items, value, onPick, label, initial = 6 }) {
  const [all, setAll] = useState(false);
  if (!items?.length) return null;
  const shown = all ? items : items.slice(0, initial);
  return (
    <fieldset className="lib-facet">
      <legend>{title}</legend>
      {shown.map((it) => {
        const on = String(value ?? "") === String(it.key);
        return (
          <label key={it.key} className={on ? "on" : ""}>
            <input type="checkbox" checked={on} onChange={() => onPick(on ? undefined : String(it.key))} />
            <span>{label(it)}</span><em>{it.count.toLocaleString("ru-RU")}</em>
          </label>
        );
      })}
      {items.length > initial && <MoreBtn all={all} n={items.length - initial} onClick={() => setAll(!all)} />}
    </fieldset>
  );
}

function MoreBtn({ all, n, onClick }) {
  const { t } = useApp();
  return <button type="button" className="link small" onClick={onClick}>{all ? t.ul.cat.less : t.ul.cat.more(n)}</button>;
}

export function MaterialCard({ c }) {
  const { t } = useApp();
  const s = t.ul;
  return (
    <a className="lib-card" href={`#/material/${c.id}`}>
      <div className="lib-thumb">
        {c.image ? <img src={c.image} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.display = "none"; }} />
          : <Icon n="book" s={28} />}
        {c.type && <span className="lib-type">{c.type}</span>}
      </div>
      <div className="lib-card-body">
        <div className="lib-card-title">{c.name}</div>
        <div className="muted small">
          {[c.subjects?.length ? s.subj[c.subjects[0]] || c.subjects[0] : c.for_all_subjects ? s.subj.all : null,
            c.grade ? s.cat.grade(c.grade) : c.level ? s.levels[c.level] : null].filter(Boolean).join(" · ")}
        </div>
      </div>
    </a>
  );
}

export default function Library() {
  const { t, route, user } = useApp();
  const s = t.ul;
  const tab = user ? route.param || "all" : "all"; // all | favorites | mine; гостю — только каталог
  const [f, setF] = useState(() => readFilters(route.query));
  const [q, setQ] = useState(f.q || "");
  const [facets, setFacets] = useState(null);
  const [list, setList] = useState(null);
  const [more, setMore] = useState(false);
  const [total, setTotal] = useState(null); // размер всего каталога — для подзаголовка, не меняется от фильтров
  const seq = useRef(0);

  // фильтры → адрес без перехода (иначе страница прыгает наверх)
  useEffect(() => {
    if (tab !== "all") return;
    const h = `#/library${Object.keys(f).length ? "?" + qs(f) : ""}`;
    if (window.location.hash !== h) window.history.replaceState(null, "", h);
  }, [f, tab]);

  // поиск — с задержкой, чтобы не дёргать сервер на каждую букву
  useEffect(() => {
    const id = setTimeout(() => setF((x) => ({ ...x, q: q.trim() || undefined })), 350);
    return () => clearTimeout(id);
  }, [q]);

  useEffect(() => {
    const n = ++seq.current;
    setList(null);
    const base = { ...f };
    delete base.sort;
    const path = tab === "favorites" ? "/library/favorites" : tab === "mine" ? "/library/mine" : `/library/cards?${qs({ ...f, limit: PAGE })}`;
    api(path).then((d) => { if (n === seq.current) setList(d); }).catch(() => n === seq.current && setList(false));
    if (tab === "all") api(`/library/facets?${qs(base)}`).then((d) => n === seq.current && setFacets(d)).catch(() => {});
  }, [f, tab]);

  useEffect(() => { api("/library/facets").then((d) => setTotal(d.total)).catch(() => {}); }, []);

  const loadMore = async () => {
    setMore(true);
    try {
      const d = await api(`/library/cards?${qs({ ...f, limit: PAGE, skip: list.items.length })}`);
      setList((x) => ({ ...x, items: [...x.items, ...d.items] }));
    } finally { setMore(false); }
  };

  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const typeName = useMemo(() => Object.fromEntries((facets?.types || []).map((x) => [String(x.key), x.name])), [facets]);
  const active = [
    f.subject && ["subject", s.subj[f.subject] || f.subject],
    f.level && ["level", s.levels[f.level]],
    f.type_id && ["type_id", typeName[f.type_id] || "…"],
    f.grade && ["grade", s.cat.grade(f.grade)],
    f.lang && ["lang", s.cat.langs[f.lang]],
    f.q && ["q", `«${f.q}»`],
  ].filter(Boolean);

  return (
    <div className="lib-page">
      <Crumb items={[[s.cat.title]]} />
      <div className="page-head">
        <div>
          <h1>{s.cat.title}</h1>
          <p className="subtitle">{total != null ? s.cat.sub(total) : " "}</p>
        </div>
        {user && <div className="tabs" role="tablist">
          {["all", "favorites", "mine"].map((k) => (
            <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""}
              onClick={() => { window.location.hash = k === "all" ? "#/library" : `#/library/${k}`; }}>{s.cat.tabs[k]}</button>
          ))}
        </div>}
      </div>

      {tab === "all" ? (
        <div className="lib-layout">
          <aside className="lib-filters" aria-label={s.cat.filters}>
            <Facet title={s.cat.subject} items={facets?.subjects} value={f.subject} onPick={set("subject")}
              label={(x) => s.subj[x.key] || x.key} />
            <Facet title={s.cat.langTitle} items={facets?.langs} value={f.lang} onPick={set("lang")} label={(x) => s.cat.langs[x.key]} />
            <Facet title={s.cat.gradeTitle} items={facets?.grades} value={f.grade} onPick={set("grade")}
              label={(x) => (x.key === 0 ? s.levels.preschool : s.cat.grade(x.key))} initial={12} />
            <Facet title={s.cat.type} items={facets?.types} value={f.type_id} onPick={set("type_id")} label={(x) => x.name} />
            <Facet title={s.cat.level} items={facets?.levels} value={f.level} onPick={set("level")} label={(x) => s.levels[x.key]} />
          </aside>
          <section className="lib-results">
            <div className="lib-bar">
              <label className="lib-search">
                <Icon n="search" s={18} />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={s.cat.search} aria-label={s.cat.search} />
                {q && <button type="button" aria-label="×" onClick={() => setQ("")}><Icon n="x" s={16} /></button>}
              </label>
              <select value={f.sort || "new"} onChange={(e) => set("sort")(e.target.value === "new" ? undefined : e.target.value)}
                aria-label="sort">
                <option value="new">{s.cat.sortNew}</option>
                <option value="popular">{s.cat.sortPopular}</option>
              </select>
            </div>
            {active.length > 0 && (
              <div className="lib-active">
                {active.map(([k, label]) => (
                  <button key={k} className="chip on" onClick={() => { if (k === "q") setQ(""); set(k)(undefined); }}>
                    {label} <Icon n="x" s={14} />
                  </button>
                ))}
                <button className="link small" onClick={() => { setQ(""); setF(f.sort ? { sort: f.sort } : {}); }}>{s.cat.clear}</button>
              </div>
            )}
            <Results list={list} more={more} onMore={loadMore} empty={[s.cat.empty, s.cat.emptySub]} />
          </section>
        </div>
      ) : (
        <Results list={list} empty={[tab === "favorites" ? s.cat.noFav : s.cat.noMine, null]} />
      )}
    </div>
  );
}

function Results({ list, more, onMore, empty }) {
  const { t } = useApp();
  if (list === null) return <div className="lib-grid">{Array.from({ length: 8 }, (_, i) => <div key={i} className="skeleton lib-skel" />)}</div>;
  if (list === false) return <p className="muted">{t.error}</p>;
  if (!list.items.length) {
    return <div className="card empty"><b>{empty[0]}</b>{empty[1] && <p className="muted">{empty[1]}</p>}</div>;
  }
  return (
    <>
      {list.total != null && <div className="muted small lib-count">{t.ul.cat.found(list.total)}</div>}
      <div className="lib-grid">{list.items.map((c) => <MaterialCard key={c.id} c={c} />)}</div>
      {onMore && list.items.length < list.total && (
        <div className="lib-more"><button className="btn ghost" disabled={more} onClick={onMore}>{t.ul.cat.loadMore}</button></div>
      )}
    </>
  );
}
