import { useRef } from "react";
import { motion, useInView, useReducedMotion } from "motion/react";
import "./pricing-section.css";

// Блок тарифов: переключатель периода с «перетекающей» пилюлей, цены прокручиваются цифрами при смене периода,
// карточки появляются по очереди (подъём + размытие), популярная карточка подсвечена.
// Перенос компонента PricingSection (21st.dev) под проект: JSX, без Tailwind и shadcn Card,
// «motion/react» вместо TimelineContent; NumberFlow заменён своим Roll (CSS, без зависимостей), иконки — свои SVG.
// Данные и тексты приходят пропсами, сам компонент ничего не знает о DaraUstaz.

const reveal = {
  hidden: { opacity: 0, y: -20, filter: "blur(10px)" },
  visible: (i) => ({ opacity: 1, y: 0, filter: "blur(0px)", transition: { delay: i * 0.18, duration: 0.5 } }),
};

function Reveal({ as = "div", i, inView, reduced, className, children }) {
  const C = motion[as];
  if (reduced) return <C className={className}>{children}</C>;
  return <C className={className} variants={reveal} custom={i} initial="hidden" animate={inView ? "visible" : "hidden"}>{children}</C>;
}

// Число, у которого каждая цифра прокручивается к новому значению (как NumberFlow). Разряды считаются справа.
export function Roll({ value }) {
  const s = Number(value).toLocaleString("ru-RU").replace(/[\s,]/g, " ");
  const chars = s.split("");
  return (
    <span className="ps-roll" aria-label={s}>
      {chars.map((c, i) => {
        const key = chars.length - i;
        if (!/\d/.test(c)) return <span key={`s${key}`} className="ps-roll-sep" aria-hidden="true">{c}</span>;
        return (
          <span key={`d${key}`} className="ps-roll-d" aria-hidden="true">
            <span style={{ transform: `translateY(${-Number(c) * 10}%)` }}>{"0123456789".split("").map((d) => <i key={d}>{d}</i>)}</span>
          </span>
        );
      })}
    </span>
  );
}

const Check = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M18 6 7 17l-5-5" /><path d="m22 10-7.5 7.5L13 16" />
  </svg>
);

export default function PricingSection({ id, kicker, title, accent, lead, periods, period, onPeriod, plans, children }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: "0px 0px -15% 0px" });
  const reduced = useReducedMotion();
  const r = { inView, reduced };
  return (
    <section id={id} className="ps" ref={ref}>
      <div className="ps-glow" aria-hidden="true" />
      <div className="ps-in">
        <div className="ps-head">
          {kicker && <p className="kicker">{kicker}</p>}
          <Reveal as="h2" i={0} {...r} className="ps-title">
            {title}{accent && <>{" "}<Reveal as="span" i={1} {...r} className="ps-accent">{accent}</Reveal></>}
          </Reveal>
          {lead && <Reveal as="p" i={2} {...r} className="ps-lead">{lead}</Reveal>}
        </div>

        {periods?.length > 1 && (
          <Reveal i={3} {...r} className="ps-switch-wrap">
            <div className="ps-switch" role="group">
              {periods.map((x) => (
                <button key={x.value} type="button" aria-pressed={period === x.value} className={period === x.value ? "on" : ""} onClick={() => onPeriod(x.value)}>
                  {period === x.value && <motion.span layoutId="ps-pill" className="ps-pill" transition={{ type: "spring", stiffness: 500, damping: 30 }} />}
                  <span className="ps-switch-t">{x.label}{x.badge && <em>{x.badge}</em>}</span>
                </button>
              ))}
            </div>
          </Reveal>
        )}

        <div className="ps-grid">
          {plans.map((plan, i) => (
            <Reveal key={plan.name} i={4 + i} {...r} className={`ps-cell ${plan.popular ? "pop-first" : ""}`}>
              <div className={`ps-card ${plan.popular ? "popular" : ""}`}>
                <div className="ps-card-top">
                  <h3>{plan.name}</h3>
                  {plan.badge && <span className="ps-badge">{plan.badge}</span>}
                </div>
                {plan.description && <p className="ps-desc">{plan.description}</p>}
                <div className="ps-price">
                  {plan.price != null ? <b><Roll value={plan.price} />{plan.currency && <span className="ps-cur">{plan.currency}</span>}</b> : <b className="ps-price-t">{plan.priceText}</b>}
                  {plan.per && <span>{plan.per}</span>}
                </div>
                <p className="ps-note">{plan.note || " "}</p>
                <a className={`ps-btn ${plan.popular ? "popular" : ""}`} href={plan.cta.href} onClick={plan.cta.onClick} target={plan.cta.target} rel={plan.cta.target ? "noopener" : undefined}>
                  {plan.cta.icon}{plan.cta.label}
                </a>
                <ul className="ps-list">
                  {plan.items.map((x) => <li key={x}><span className="ps-ok"><Check /></span>{x}</li>)}
                </ul>
              </div>
            </Reveal>
          ))}
        </div>
        {children}
      </div>
    </section>
  );
}
