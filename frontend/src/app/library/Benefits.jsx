// «DaraUstaz не береді / Что даёт DaraUstaz» — пункт меню учителя (#/ustaz): что бесплатно, сколько времени
// экономит, 3 главные функции с кнопкой «сделать сейчас». Цифры тарифа — с сервера (/library/billing/plans),
// тот же текст лежит на публичной странице /mugalimge.
import { useEffect, useState } from "react";
import { api } from "../api.js";
import { Box, Crumb, Icon, useApp } from "../ui.jsx";

const FALLBACK = { materials: 26000, free_views: 10, welcome_credits: 30, month_credits: 300, price_month: 2990,
  costs: { lesson_plan: 5, sor: 5, test: 5 } };
const FEATS = [["lesson_plan", "doc", ""], ["sor", "clip", "orange"], ["test", "checkc", "green"]];
const tenge = (n) => `${Number(n).toLocaleString("ru-RU")} ₸`;
const thousands = (n) => (n >= 1000 ? `${Math.floor(n / 1000).toLocaleString("ru-RU")} 000+` : String(n));

export default function Benefits() {
  const { t } = useApp();
  const b = t.ben;
  const [p, setP] = useState(FALLBACK);
  useEffect(() => { api("/library/billing/plans").then((d) => setP({ ...FALLBACK, ...d })).catch(() => {}); }, []);

  const cost = (k) => p.costs?.[k] ?? FALLBACK.costs[k];
  const cards = b.cards({
    materials: thousands(p.materials || FALLBACK.materials), free_views: p.free_views, welcome_credits: p.welcome_credits,
    kmzhN: Math.floor(p.welcome_credits / cost("lesson_plan")), testN: Math.floor(p.welcome_credits / cost("test")),
  });

  return (
    <div className="ben">
      <Crumb items={[[b.nav]]} />
      <div className="page-head"><div><h1>{b.title}</h1><p className="subtitle">{b.sub}</p></div></div>

      <section className="ben-sec" aria-labelledby="ben-free">
        <h2 id="ben-free" className="ben-h"><span className="ben-n">1</span>{b.free}</h2>
        <p className="muted ben-sub">{b.freeSub}</p>
        <div className="ben-free">
          {cards.map(([v, l]) => (
            <div key={l} className="card ben-free-c"><div className="ben-big">{v}</div><p>{l}</p></div>
          ))}
        </div>
        <div className="ben-pro">
          <span>{b.pro(tenge(p.price_month), p.month_credits)}</span>
          <a className="btn ghost sm" href="#/billing"><Icon n="star" s={15} /> {b.proBtn}</a>
        </div>
      </section>

      <section className="ben-sec" aria-labelledby="ben-time">
        <h2 id="ben-time" className="ben-h"><span className="ben-n">2</span>{b.time}</h2>
        <p className="muted ben-sub">{b.timeSub}</p>
        <div className="card ben-time">
          <div className="ben-trow ben-thead">{b.cols.map((c) => <span key={c}>{c}</span>)}</div>
          {b.rows.map(([n, was, now]) => (
            <div key={n} className="ben-trow">
              <span className="ben-tname">{n}</span><span className="ben-was">{was}</span><span className="ben-now">{now}</span>
            </div>
          ))}
        </div>
        <div className="ben-total"><div className="ben-big">{b.total}</div><p>{b.totalText}</p></div>
        <p className="muted small ben-fine">{b.fine}</p>
      </section>

      <section className="ben-sec" aria-labelledby="ben-feats">
        <h2 id="ben-feats" className="ben-h"><span className="ben-n">3</span>{b.feats}</h2>
        <p className="muted ben-sub">{b.featsSub}</p>
        <div className="ben-feats">
          {b.list.map(([title, text, points], i) => {
            const [tool, icon, color] = FEATS[i];
            return (
              <article key={tool} className="card ben-feat">
                <Box icon={icon} c={color} size={44} />
                <h3>{title}</h3>
                <p className="muted">{text}</p>
                <ul>{points.map((x) => <li key={x}><Icon n="check" s={16} /> {x}</li>)}</ul>
                <div className="ben-feat-foot">
                  <span className="badge">{b.tok(cost(tool))}</span>
                  <a className="btn sm" href={`#/aitool/${tool}`}><Icon n="spark" s={15} /> {b.try}</a>
                </div>
              </article>
            );
          })}
        </div>
        <p className="muted ben-also">{b.also} <a className="tlink" href="#/ai">{b.allTools} <Icon n="arrow" s={15} /></a></p>
      </section>
    </div>
  );
}
