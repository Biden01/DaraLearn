// «Подписка и кредиты»: план, баланс (месячные + докупленные), бесплатные открытия, цены.
// Онлайн-оплаты нет: кнопка открывает WhatsApp менеджера с готовым сообщением (тариф, ФИО, ИИН),
// после оплаты менеджер начисляет подписку/кредиты в «Админке DaraUstaz».
import { useEffect, useState } from "react";
import { api } from "../api.js";
import { Crumb, Icon, Loading, useApp } from "../ui.jsx";

const dmy = (iso) => (iso ? iso.slice(0, 10).split("-").reverse().join(".") : "");
export const waLink = (phone, text) => (phone ? `https://wa.me/${String(phone).replace(/\D/g, "")}?text=${encodeURIComponent(text)}` : null);

export default function Billing() {
  const { t, user } = useApp();
  const b = t.ul.bill;
  const [me, setMe] = useState(null);
  const [months, setMonths] = useState(1);

  useEffect(() => { api("/library/billing/me").then(setMe).catch(() => setMe(false)); }, []);
  if (me === null) return <Loading />;
  if (me === false) return <p className="muted">{t.error}</p>;

  const who = [user.name, user.iin || user.phone || "—"];
  const sub = me.subscription;
  const price = me.prices.subscription.find((x) => x.months === months);
  const c = me.credits;

  return (
    <div className="bill-page">
      <Crumb items={[[b.title]]} />
      <h1>{b.title}</h1>
      <p className="subtitle">{b.sub}</p>
      {!me.paywall && <div className="card soft bill-note"><Icon n="info" s={18} /> {b.paywallOff}</div>}

      <div className="card soft bill-wa">
        <div><b>{b.wa}</b><p className="muted small" style={{ margin: "4px 0 0" }}>{b.waSub}</p></div>
        {!me.whatsapp && <span className="muted small">{b.waNoPhone}</span>}
      </div>

      <div className="grid g-2 bill-top">
        <div className="card">
          <div className="muted small">{b.plan}</div>
          <div className="bill-plan">{me.unlimited ? b.unlimited : sub.active ? b.pro : b.free}</div>
          <div className="muted small">
            {sub.active ? b.until(dmy(sub.end_date)) : sub.end_date ? b.expired(dmy(sub.end_date)) : null}
          </div>
          <div className="bill-views">
            <span className="muted small">{b.views}</span>
            <b>{me.views.unlimited ? b.viewsAll : b.viewsFree(me.views.used, me.views.limit)}</b>
          </div>
        </div>
        <div className="card">
          <div className="row between"><span className="muted small">{b.credits}</span><Icon n="spark" s={18} /></div>
          <div className="bill-big">{c.total}</div>
          <div className="bill-split">
            <div><span className="muted small">{b.month}</span><b>{c.month}</b></div>
            <div><span className="muted small">{b.extra}</span><b>{c.extra}</b></div>
          </div>
          <div className="muted small">{b.monthNote(me.prices.month_credits)}</div>
        </div>
      </div>

      {!me.unlimited && (
        <div className="grid g-2">
          <div className="card">
            <h3>{sub.active ? b.extend : b.buySub}</h3>
            <div className="tabs bill-months" role="radiogroup">
              {me.prices.subscription.map((x) => (
                <button key={x.months} role="radio" aria-checked={months === x.months} className={months === x.months ? "on" : ""}
                  onClick={() => setMonths(x.months)}>
                  {b.months(x.months)}{x.discount > 0 && <em className="bill-save">{b.save(x.discount)}</em>}
                </button>
              ))}
            </div>
            <div className="bill-price">{b.tenge(price.amount)}</div>
            <div className="muted small">{b.perMonth(Math.round(price.amount / months))} · {b.credits_n(me.prices.month_credits)} / {b.months(1)}</div>
            <WaButton phone={me.whatsapp} text={b.waSubText(months, ...who)} label={b.waBtn} block />
          </div>
          <div className="card">
            <h3>{b.buyCredits}</h3>
            {!sub.active && <p className="muted small">{b.subFirst}</p>}
            <div className="bill-packs">
              {me.prices.packs.map((p) => (
                <a key={p.product} className={`bill-pack ${!sub.active || !me.whatsapp ? "off" : ""}`}
                  href={sub.active ? waLink(me.whatsapp, b.waPackText(p.credits, ...who)) || undefined : undefined}
                  target="_blank" rel="noopener noreferrer" aria-disabled={!sub.active || !me.whatsapp}>
                  <b>{b.credits_n(p.credits)}</b><span>{b.tenge(p.amount)}</span>
                </a>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="grid g-2">
        <div className="card">
          <h3>{b.costs}</h3>
          <table className="bill-costs"><tbody>
            {Object.entries(me.costs).map(([k, v]) => (
              <tr key={k}><td>{b.costNames[k] || k}</td><td>{v} <Icon n="spark" s={14} /></td></tr>
            ))}
          </tbody></table>
        </div>
      </div>
    </div>
  );
}

function WaButton({ phone, text, label, block }) {
  const href = waLink(phone, text);
  return href ? (
    <a className={`btn wa-btn ${block ? "block" : ""}`} style={block ? { marginTop: 14 } : undefined} href={href} target="_blank" rel="noopener noreferrer">
      <Icon n="wa" s={18} /> {label}
    </a>
  ) : <button className={`btn ${block ? "block" : ""}`} style={block ? { marginTop: 14 } : undefined} disabled>{label}</button>;
}

// Счётчик кредитов в шапке (как у Higgsfield/Bloom): число + переход к пополнению. Обновляется после действий в библиотеке.
export function CreditsChip() {
  const { t } = useApp();
  const [c, setC] = useState(null);
  useEffect(() => {
    const load = () => api("/library/billing/me").then((m) => setC(m.unlimited ? null : m.credits.total)).catch(() => {});
    load();
    window.addEventListener("dl:credits", load);
    return () => window.removeEventListener("dl:credits", load);
  }, []);
  if (c == null) return null;
  return (
    <a href="#/billing" className={`credits-chip ${c === 0 ? "zero" : ""}`} title={t.ul.bill.title} aria-label={t.ul.chip(c)}>
      <Icon n="spark" s={16} /><b>{c}</b>
    </a>
  );
}

// Окно «Кредиты закончились / лимит материалов» — на любой 402 из библиотеки.
export function PaywallModal() {
  const { t, user } = useApp();
  const p = t.ul.pay;
  const [d, setD] = useState(null);
  const [phone, setPhone] = useState("");
  useEffect(() => {
    const on = (e) => {
      setD(e.detail || {});
      api("/library/billing/me").then((m) => setPhone(m.whatsapp || "")).catch(() => {});
    };
    window.addEventListener("dl:paywall", on);
    return () => window.removeEventListener("dl:paywall", on);
  }, []);
  useEffect(() => {
    if (!d) return;
    const onKey = (e) => e.key === "Escape" && setD(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [d]);
  if (!d) return null;
  const views = d.code === "views_limit";
  return (
    <div className="pw-back" onClick={() => setD(null)}>
      <div className="card pw-modal" role="dialog" aria-modal="true" aria-labelledby="pw-t" onClick={(e) => e.stopPropagation()}>
        <div className="icon-box orange"><Icon n={views ? "lock" : "spark"} /></div>
        <h2 id="pw-t">{views ? p.viewsLimit : p.noCredits}</h2>
        <p className="muted">{views ? p.viewsLimitSub(d.limit) : p.noCreditsSub(d.need ?? "?", d.balance ?? 0)}</p>
        <div className="row">
          {phone && <a className="btn wa-btn" href={waLink(phone, t.ul.bill.waSubText(1, user.name, user.iin || user.phone || "—"))}
            target="_blank" rel="noopener noreferrer"><Icon n="wa" s={18} /> {p.toManager}</a>}
          <a className={`btn ${phone ? "ghost" : ""}`} href="#/billing" onClick={() => setD(null)}>{p.toBilling}</a>
          <button className="btn ghost" onClick={() => setD(null)}>{p.close}</button>
        </div>
      </div>
    </div>
  );
}
