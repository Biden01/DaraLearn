import { useEffect, useState } from "react";
import { api } from "../api.js";
import { Box, Crumb, Icon, fox, useApp } from "../ui.jsx";
import { RecentAttempts } from "./Diagnostics.jsx";

export default function Quiz() {
  const { t, L, lang, route, startTest } = useApp();
  const [subjects, setSubjects] = useState([]);
  const [subject, setSubject] = useState(route.query.get("subject") || "math");
  const [bank, setBank] = useState([]);
  const [selected, setSelected] = useState(route.query.get("lesson") ? [route.query.get("lesson")] : []);
  const [count, setCount] = useState(5);
  const [courses, setCourses] = useState([]);
  const fromLink = route.query.get("lesson");
  const [lesson, setLesson] = useState(fromLink || "");
  const [byPlan, setByPlan] = useState(false); // урок подставлен из плана дня
  const [checks, setChecks] = useState([]);
  useEffect(() => { api("/content/subjects").then(setSubjects).catch(() => {}); }, []);
  useEffect(() => {
    let current = true;
    setCourses([]); setBank([]);
    api(`/content/quiz-options?subject=${subject}`).then((value) => { if (current) setBank(value); }).catch(() => {});
    api("/verification/checks").then(setChecks).catch(() => {});
    Promise.all([
      api(`/content/courses?subject=${subject}`).then((cs) => { if (current) setCourses(cs); return cs; }).catch(() => []),
      fromLink || subject !== "math" ? null : api("/plan/today").catch(() => null),
    ]).then(([cs, plan]) => {
      // тест по уроку — по теме сегодняшнего плана: урок занятия с AI Tutor, иначе первый невыполненный шаг
      const items = plan?.items || [];
      const pick = items.find((i) => i.block === "tutor") || items.find((i) => i.status !== "done") || items[0];
      const known = new Set(cs.flatMap((c) => c.lessons.map((l) => l.slug)));
      if (current && pick && known.has(pick.lesson)) {
        setLesson((cur) => cur || pick.lesson);
        setByPlan(true);
      }
    });
    return () => { current = false; };
  }, [subject]);
  const q = t.quiz;
  const available = bank.filter((b) => selected.includes(b.slug)).reduce((sum, b) => sum + b.practice_count, 0);
  const fresh = (slug) => bank.find((b) => b.slug === slug)?.fresh_count || 0;
  const courseReady = (c) => {
    const topics = bank.filter((b) => c.lessons.some((l) => l.slug === b.slug) && b.verification_count > 0);
    return topics.length > 0 && topics.every((b) => b.verification_fresh_count >= 3);
  };
  return (
    <>
      <Crumb items={[[t.nav.quiz]]} />
      <h1>{t.nav.quiz}</h1>
      <p className="subtitle">{q.sub}</p>
      <label className="field" style={{ marginBottom: 20 }}>{lang === "kk" ? "Пән" : "Предмет"}
        <select value={subject} onChange={(e) => { setSubject(e.target.value); setLesson(""); setSelected([]); setByPlan(false); }}>
          {subjects.map((s) => <option key={s.slug} value={s.slug}>{L(s.title)}</option>)}
        </select>
      </label>
      <div className="grid g-main">
        <div className="stack">
          {subject === "it" && <div className="card">
            <h2>{lang === "kk" ? "Өзіме quiz құрастырамын" : "Собрать тренировочный quiz"}</h2>
            <p className="muted">{lang === "kk" ? "Қайталағыңыз келетін 1–3 тақырыпты таңдаңыз. Бұл — жаттығу, оны қайта орындауға болады."
              : "Выберите 1–3 темы для повторения. Практику можно проходить повторно."}</p>
            <button className="btn ghost sm" onClick={() => setSelected(bank.filter((b) => b.practice_count > 0 && ["gap", "learning"].includes(b.status)).slice(0, 3).map((b) => b.slug))}>
              {lang === "kk" ? "Қателерім бойынша" : "По моим ошибкам"}</button>
            {bank.map((b) => <label key={b.slug} className="list-item">
              <input type="checkbox" checked={selected.includes(b.slug)} disabled={!b.practice_count || (!selected.includes(b.slug) && selected.length >= 3)}
                onChange={() => setSelected((s) => s.includes(b.slug) ? s.filter((v) => v !== b.slug) : [...s, b.slug])} />
              <span className="grow">{L(b.title)}</span><small>{b.practice_count} {lang === "kk" ? "сұрақ" : "вопросов"}</small>
            </label>)}
            <div className="row wrap" style={{ gap: 12, marginTop: 14 }}>
              <label className="field">{lang === "kk" ? "Сұрақ саны" : "Число вопросов"}
                <select value={count} onChange={(e) => setCount(Number(e.target.value))}><option value={5}>5</option><option value={10}>10</option></select>
              </label>
              <button className="btn" disabled={!selected.length || available < count} onClick={() => startTest({ kind: "practice", subject, lessons: selected, count })}>{t.start}</button>
            </div>
            {selected.length > 0 && available < count && <p className="muted small">{lang === "kk" ? "Бұл сұрақ санына тағы бір тақырып қосыңыз немесе 5 сұрақты таңдаңыз." : "Добавьте тему или выберите 5 вопросов."}</p>}
          </div>}
          {checks.length > 0 && (
            <div className="card" style={{ borderColor: "var(--amber)" }}>
              <p className="card-title" style={{ marginBottom: 6 }}>{t.me.checksTitle}</p>
              <p className="muted small" style={{ marginTop: 0 }}>{t.me.checksText}</p>
              {checks.map((c) => (
                <div className="list-item" key={c.id}>
                  <Box icon="clock" c="orange" size={36} />
                  <div className="grow"><div className="t-strong">{L(c.lesson.title)}</div>
                    <div className="muted small">{new Date(c.due_at).toLocaleDateString("ru-RU")}</div></div>
                  <button className="btn sm" disabled={!c.due} onClick={() => startTest({ kind: "verification", check_id: c.id })}>{t.me.checkBtn}</button>
                </div>
              ))}
            </div>
          )}
          <div className="card">
            <p className="card-title" style={{ marginBottom: 6 }}>{q.choose}</p>
            <p className="muted" style={{ marginTop: 0 }}>{q.chooseText}</p>
            {courses.map((c) => (
              <div className="list-item" key={c.slug}>
                <Box sym={c.sym} />
                <div className="grow"><div className="t-strong">{L(c.title)}</div><div className="muted small">{q.courseTest} · {t.lessonsN(c.lessons.length)}</div></div>
                <button className="btn sm" disabled={subject === "it" && !courseReady(c)} onClick={() => startTest({ kind: "verification", course: c.slug })}>{t.start}</button>
              </div>
            ))}
            <div style={{ borderTop: "1px solid var(--line)", paddingTop: 16, marginTop: 4 }} className="row wrap">
              <label className="field grow" style={{ minWidth: 220 }}>{q.lessonTest}
                <select value={lesson} onChange={(e) => { setLesson(e.target.value); setByPlan(false); }}>
                  <option value="" disabled>—</option>
                  {courses.map((c) => (
                    <optgroup key={c.slug} label={L(c.title)}>
                      {c.lessons.map((l) => <option key={l.slug} value={l.slug} disabled={subject === "it" && fresh(l.slug) < 3}>{L(l.title)} · {t.status[l.status]}</option>)}
                    </optgroup>
                  ))}
                </select>
              </label>
              <button className="btn" style={{ alignSelf: "flex-end" }} disabled={!lesson || (subject === "it" && fresh(lesson) < 3)}
                onClick={() => startTest({ kind: "verification", lesson })}>{t.start} <Icon n="arrow" s={16} /></button>
            </div>
            {subject === "it" && <p className="muted small">{lang === "kk" ? "Көмексіз тексеру үшін тақырыпта кемінде 3 жаңа сұрақ болуы керек. Жаттығу quiz-ын қайталап тапсыра аласыз." : "Для самостоятельной проверки нужны хотя бы 3 новых вопроса по теме. Тренировочный quiz можно повторять."}</p>}
            {byPlan && lesson && (
              <p className="muted small row" style={{ gap: 6, margin: "8px 0 0" }}>
                <Icon n="cal" s={14} /> {q.byPlan} <a href="#/plan" className="link small">{q.toPlan}</a>
              </p>
            )}
          </div>
          <div className="card soft">
            <div className="row"><Box icon="lock" size={36} /><p className="card-title" style={{ margin: 0 }}>{fox("AI Tutor")}</p></div>
            <p className="muted small" style={{ lineHeight: 1.5, margin: "12px 0 0" }}>{q.noAi}</p>
          </div>
        </div>
        <div className="card" style={{ alignSelf: "start" }}>
          <div className="card-head"><p className="card-title">{t.diag.recent}</p></div>
          <RecentAttempts />
        </div>
      </div>
    </>
  );
}
