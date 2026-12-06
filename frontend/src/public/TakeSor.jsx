// Ученик выполняет БЖБ/ТЖБ по ссылке /s/<код> без аккаунта: имя → задания (ответ текстом) → «Жіберу».
// Учитель проверяет по дескрипторам; по той же ссылке ученик потом видит балл (токен работы — в localStorage).
import { useEffect, useRef, useState } from "react";
import "./public.css";

const L = (() => { try { return localStorage.getItem("dl_lang") === "ru" ? "ru" : "kk"; } catch { return "kk"; } })();
const T = {
  kk: { name: "Аты-жөніңіз", start: "Бастау", send: "Мұғалімге жіберу", minutes: (n) => `${n} минут`, tasks: (n) => `${n} тапсырма`,
    points: (n) => `${n} балл`, ph: "Жауабыңызды жазыңыз…", empty: (n) => `${n} тапсырмаға жауап жоқ. Жібересіз бе?`,
    sent: "Жұмысыңыз мұғалімге жіберілді", wait: "Мұғалім тексергеннен кейін нәтиже осы бетте шығады.", refresh: "Нәтижені тексеру",
    graded: "Нәтиже", score: (p, m) => `${p} / ${m} балл`, comment: "Мұғалімнің пікірі", closed: "Бұл сілтеме жабылған.",
    notFound: "Тапсырма табылмады.", error: "Қате. Қайта көріңіз.", left: "Уақыт", yours: "Сіздің жауабыңыз" },
  ru: { name: "Имя и фамилия", start: "Начать", send: "Отправить учителю", minutes: (n) => `${n} минут`, tasks: (n) => `Заданий: ${n}`,
    points: (n) => `${n} балл.`, ph: "Напишите ответ…", empty: (n) => `Без ответа заданий: ${n}. Отправить?`,
    sent: "Работа отправлена учителю", wait: "Когда учитель проверит, результат появится на этой странице.", refresh: "Проверить результат",
    graded: "Результат", score: (p, m) => `${p} из ${m} балл.`, comment: "Комментарий учителя", closed: "Ссылка закрыта.",
    notFound: "Задание не найдено.", error: "Ошибка. Попробуйте ещё раз.", left: "Время", yours: "Ваш ответ" },
}[L];
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, "0")}`;

async function call(path, body) {
  const r = await fetch(`/api/library/sor/go/${path}`, {
    method: body ? "POST" : "GET", credentials: "include",
    headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error("api"), { status: r.status });
  return data;
}

export default function TakeSor({ code }) {
  const key = `dl_sor_${code}`;
  const [s, setS] = useState(null);
  const [err, setErr] = useState("");
  const [name, setName] = useState(null);
  const [answers, setAnswers] = useState({});
  const [token, setToken] = useState(() => { try { return localStorage.getItem(key); } catch { return null; } });
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const started = useRef(0);
  const [, tick] = useState(0);

  useEffect(() => {
    call(code).then((d) => { setS(d); if (d.me) setName(d.me.name); })
      .catch((e) => setErr(e.status === 404 ? T.notFound : T.error));
  }, [code]);
  const loadRes = () => token && call(`${code}/result/${token}`).then(setRes).catch(() => { setToken(null); localStorage.removeItem(key); });
  useEffect(() => { loadRes(); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!name || token) return undefined;
    started.current = started.current || Date.now();
    const id = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, [name, token]);

  if (err) return <div className="pub-center"><p className="pub-err">{err}</p></div>;
  if (!s) return <div className="pub-center"><p className="pub-muted">…</p></div>;

  if (token && res) {
    return (
      <div className="sor-pub">
        <h1>{s.title}</h1>
        {!res.graded ? (
          <div className="pub-card sor-done"><b>✓ {T.sent}</b><p className="pub-muted">{T.wait}</p>
            <button className="pub-btn" onClick={loadRes}>{T.refresh}</button></div>
        ) : (
          <>
            <div className="pub-card sor-done"><span className="pub-muted">{T.graded}</span><b className="sor-score">{T.score(res.points, res.max)}</b>
              {res.comment && <p><span className="pub-muted">{T.comment}:</span> {res.comment}</p>}</div>
            {s.tasks.map((x) => {
              const g = (res.tasks || []).find((y) => String(y.n) === String(x.n));
              return (
                <div key={x.n} className="pub-card sor-task">
                  <p><b>{x.n}.</b> {x.task}</p>
                  <div className="sor-ans"><span className="pub-muted">{T.yours}</span>{res.answers?.[String(x.n)] || "—"}</div>
                  {g?.descriptors?.map((d, i) => <p key={i} className={`sor-d ${d.ok ? "ok" : ""}`}>{d.ok ? "✓" : "✗"} {d.text} <b>{d.points}</b></p>)}
                </div>
              );
            })}
          </>
        )}
      </div>
    );
  }
  if (!s.active) return <div className="pub-center"><p className="pub-err">{T.closed}</p></div>;

  if (!name) {
    const go = (e) => { e.preventDefault(); const v = new FormData(e.target).get("name").trim(); if (v.length >= 2) setName(v); };
    return (
      <div className="pub-center">
        <form className="pub-card" onSubmit={go}>
          <h1>{s.title}</h1>
          <p className="pub-muted">{[s.subject, s.grade, s.time && T.minutes(s.time), T.tasks(s.tasks.length)].filter(Boolean).join(" · ")}</p>
          <label>{T.name}<input name="name" required minLength={2} maxLength={200} autoComplete="name" /></label>
          <button className="pub-btn">{T.start}</button>
        </form>
      </div>
    );
  }

  const left = s.time ? s.time * 60 - Math.round((Date.now() - (started.current || Date.now())) / 1000) : null;
  const send = async () => {
    const miss = s.tasks.filter((x) => !(answers[String(x.n)] || "").trim()).length;
    if (miss && !window.confirm(T.empty(miss))) return;
    setBusy(true);
    try {
      const d = await call(code, { name, answers, seconds: Math.round((Date.now() - started.current) / 1000) });
      localStorage.setItem(key, d.token);
      setToken(d.token);
    } catch (e) { alert(e.status === 410 ? T.closed : T.error); } finally { setBusy(false); }
  };
  return (
    <div className="sor-pub">
      <header className="sor-top"><b>{name}</b>{left != null && <span className={left < 120 ? "late" : ""}>{T.left}: {mmss(left)}</span>}</header>
      <h1>{s.title}</h1>
      {s.tasks.map((x) => (
        <div key={x.n} className="pub-card sor-task">
          <p><b>{x.n}.</b> {x.task} <span className="pub-muted">({T.points(x.points)})</span></p>
          <textarea rows={4} placeholder={T.ph} value={answers[String(x.n)] || ""} maxLength={4000}
            onChange={(e) => setAnswers((a) => ({ ...a, [String(x.n)]: e.target.value }))} />
        </div>
      ))}
      <button className="pub-btn sor-send" disabled={busy} onClick={send}>{T.send}</button>
    </div>
  );
}
