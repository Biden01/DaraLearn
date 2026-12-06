// Ученик проходит тест учителя по ссылке /t/<код> без аккаунта: имя → вопросы → результат с разбором.
// Уходы со страницы считаются и видны учителю.
import { useEffect, useRef, useState } from "react";
import "./public.css";

const L = (() => { try { return localStorage.getItem("dl_lang") === "ru" ? "ru" : "kk"; } catch { return "kk"; } })();
const T = {
  kk: { name: "Аты-жөніңіз", group: "Сынып", start: "Бастау", submit: "Аяқтау", minutes: (n) => `${n} минут`, questions: (n) => `${n} сұрақ`,
    left: "Қалған уақыт", answered: (a, n) => `${a}/${n} жауап берілді`, unanswered: (n) => `${n} сұраққа жауап жоқ. Аяқтайсыз ба?`,
    result: "Нәтиже", score: (c, n, p) => `${c} / ${n} · ${p}%`, closed: "Бұл сілтеме жабылған.", notFound: "Тест табылмады.", error: "Қате. Қайта көріңіз.",
    sent: "Нәтиже мұғалімге жіберілді." },
  ru: { name: "Имя и фамилия", group: "Класс", start: "Начать", submit: "Завершить", minutes: (n) => `${n} минут`, questions: (n) => `${n} вопросов`,
    left: "Осталось", answered: (a, n) => `Отвечено ${a} из ${n}`, unanswered: (n) => `Без ответа ${n} вопр. Завершить?`,
    result: "Результат", score: (c, n, p) => `${c} из ${n} · ${p}%`, closed: "Ссылка закрыта.", notFound: "Тест не найден.", error: "Ошибка. Попробуйте ещё раз.",
    sent: "Результат отправлен учителю." },
}[L];

const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export default function TakeTest({ code }) {
  const [test, setTest] = useState(null);
  const [err, setErr] = useState("");
  const [who, setWho] = useState(null);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [left, setLeft] = useState(0);
  const started = useRef(0);
  const warnings = useRef(0);
  const busy = useRef(false);

  useEffect(() => {
    fetch(`/api/library/tests/go/${encodeURIComponent(code)}`).then(async (r) => {
      if (r.ok) setTest(await r.json());
      else setErr(r.status === 410 ? T.closed : T.notFound);
    }).catch(() => setErr(T.error));
  }, [code]);

  const submit = async (auto = false) => {
    if (busy.current) return;
    const miss = test.questions.length - Object.keys(answers).length;
    if (!auto && miss > 0 && !window.confirm(T.unanswered(miss))) return;
    busy.current = true;
    try {
      const r = await fetch(`/api/library/tests/go/${encodeURIComponent(code)}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...who, answers, seconds: Math.round((Date.now() - started.current) / 1000), warnings: warnings.current }),
      });
      if (!r.ok) throw new Error();
      setResult(await r.json());
    } catch { alert(T.error); busy.current = false; }
  };

  useEffect(() => {
    if (!who || result) return undefined;
    const onHide = () => { if (document.hidden) warnings.current += 1; };
    document.addEventListener("visibilitychange", onHide);
    const id = setInterval(() => {
      const rest = test.duration * 60 - Math.round((Date.now() - started.current) / 1000);
      setLeft(Math.max(0, rest));
      if (rest <= 0) { clearInterval(id); submit(true); }
    }, 1000);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", onHide); };
  }, [who, result]); // eslint-disable-line react-hooks/exhaustive-deps

  if (err) return <div className="pub-center"><div className="pub-card"><b>{err}</b></div></div>;
  if (!test) return <div className="pub-center"><p>…</p></div>;

  if (!who) {
    return (
      <div className="pub-center">
        <form className="pub-card" onSubmit={(e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.target));
          started.current = Date.now();
          setLeft(test.duration * 60);
          setWho({ name: f.name.trim(), group_name: f.group?.trim() || test.group_name || null });
        }}>
          <h1>{test.title}</h1>
          <p className="pub-muted">{T.questions(test.questions.length)} · {T.minutes(test.duration)}</p>
          {test.me ? <><input type="hidden" name="name" value={test.me.name} /><p className="pub-muted"><b>{test.me.name}</b>{test.group_name ? ` · ${test.group_name}` : ""}</p></>
            : <label>{T.name}<input name="name" required minLength={2} maxLength={200} autoFocus /></label>}
          {!test.group_name && !test.me && <label>{T.group}<input name="group" maxLength={200} /></label>}
          <button className="pub-btn">{T.start}</button>
        </form>
      </div>
    );
  }

  const done = !!result;
  const review = done ? Object.fromEntries(result.review.map((r) => [r.question, r])) : {};
  return (
    <div className="take">
      <header className="take-head">
        <b>{test.title}</b>
        {done ? <span className="take-score">{T.result}: {T.score(result.correct, result.total, result.percent)}</span>
          : <span>{T.answered(Object.keys(answers).length, test.questions.length)} · {T.left} {mmss(left)}</span>}
      </header>
      {done && <p className="take-sent">{T.sent}</p>}
      <ol className="take-qs">
        {test.questions.map((q, i) => (
          <li key={q.id} className="pub-card">
            <div className="take-q"><span>{i + 1}.</span> {q.text}</div>
            {q.photo && <img src={q.photo} alt="" className="take-photo" />}
            {q.answers.map((a) => {
              const r = review[q.id];
              const cls = !done ? (answers[q.id] === a.id ? "on" : "") : a.id === r?.correct ? "ok" : a.id === r?.chosen ? "bad" : "";
              return (
                <button key={a.id} type="button" className={`take-a ${cls}`} disabled={done}
                  onClick={() => setAnswers({ ...answers, [q.id]: a.id })}>{a.text}</button>
              );
            })}
          </li>
        ))}
      </ol>
      {!done && <div className="take-foot"><button className="pub-btn" onClick={() => submit(false)}>{T.submit}</button></div>}
    </div>
  );
}
