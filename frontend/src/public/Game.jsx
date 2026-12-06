// Игра на уроке (живая викторина по тесту):
//   /game/<код>   — экран в классе для учителя (нужен вход): лобби с QR → вопрос с таймером → ответ и таблица → итог
//   /g[/<код>]    — телефон ученика: код и имя (вошедший ученик класса — сразу под своим аккаунтом) → кнопки ответа
// Опрос раз в секунду (/api/library/game/*), без WebSocket.
import { useEffect, useRef, useState } from "react";
import qrcode from "qrcode-generator";
import "./public.css";

const L = (() => { try { return localStorage.getItem("dl_lang") === "ru" ? "ru" : "kk"; } catch { return "kk"; } })();
const T = {
  kk: {
    join: "Ойынға қосылу", code: "Ойын коды", name: "Атың", go: "Кіру", wait: "Мұғалім ойынды бастағанша күте тұр…",
    joinAt: (h) => `${h}/g сайтын ашып, кодты енгізіңдер`, players: (n) => `${n} ойыншы`, start: "Бастау", next: "Келесі",
    show: "Жауапты көрсету", finish: "Нәтиже", q: (n, t) => `${n}/${t}-сұрақ`, answered: (n, t) => `Жауап берді: ${n}/${t}`,
    sent: "Жауап қабылданды!", right: "Дұрыс!", wrong: "Қате", pts: (n) => `+${n} ұпай`, score: (n) => `${n} ұпай`,
    final: "Ойын аяқталды", rank: (r, n) => `${n} ойыншының ішінде ${r}-орын`, correct: (c, a) => `Дұрыс жауап: ${c}/${a}`,
    saved: "Нәтижелер тестке және сыныпқа сақталды.", top: "Көшбасшылар", notFound: "Ойын табылмады немесе аяқталды.",
    taken: "Бұл ат бос емес — басқасын жазыңыз.", over: "Ойын аяқталды.", noAccess: "Ойынды тек оны бастаған мұғалім басқарады.",
    close: "Жабу", streak: (n) => `${n} қатарынан дұрыс!`, timeUp: "Уақыт бітті", empty: "Әзірге ешкім қосылмады", full: "Толық экран",
  },
  ru: {
    join: "Войти в игру", code: "Код игры", name: "Твоё имя", go: "Войти", wait: "Ждём, пока учитель начнёт игру…",
    joinAt: (h) => `Откройте ${h}/g и введите код`, players: (n) => `Игроков: ${n}`, start: "Начать", next: "Дальше",
    show: "Показать ответ", finish: "Итоги", q: (n, t) => `Вопрос ${n} из ${t}`, answered: (n, t) => `Ответили: ${n}/${t}`,
    sent: "Ответ принят!", right: "Верно!", wrong: "Неверно", pts: (n) => `+${n} очков`, score: (n) => `${n} очков`,
    final: "Игра окончена", rank: (r, n) => `${r}-е место из ${n}`, correct: (c, a) => `Верных ответов: ${c}/${a}`,
    saved: "Результаты сохранены в тест и класс.", top: "Лидеры", notFound: "Игра не найдена или закончилась.",
    taken: "Это имя уже занято — напишите другое.", over: "Игра уже закончилась.", noAccess: "Управлять игрой может только учитель, который её начал.",
    close: "Закрыть", streak: (n) => `${n} подряд верно!`, timeUp: "Время вышло", empty: "Пока никто не вошёл", full: "На весь экран",
  },
}[L];
const LETTERS = ["A", "B", "C", "D", "E", "F"];

async function call(path, opts = {}) {
  const r = await fetch(`/api/library/game${path}`, {
    method: opts.method || "GET", credentials: "include",
    headers: opts.body ? { "Content-Type": "application/json" } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error("api"), { status: r.status, code: data?.detail });
  return data;
}

function usePoll(fn, ms = 1000) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    let alive = true;
    const tick = () => ref.current().then((d) => alive && (setData(d), setErr(null))).catch((e) => alive && setErr(e));
    tick();
    const id = setInterval(tick, ms);
    return () => { alive = false; clearInterval(id); };
  }, [ms]);
  return [data, err];
}

function qrSrc(text) {
  const q = qrcode(0, "M");
  q.addData(text);
  q.make();
  return q.createDataURL(6, 2);
}

// ---------- экран в классе
export function Host({ code }) {
  const [g, err] = usePoll(() => call(`/${code}/host`));
  const [busy, setBusy] = useState(false);
  const next = async () => { setBusy(true); try { await call(`/${code}/next`, { method: "POST" }); } finally { setBusy(false); } };
  useEffect(() => {
    const onKey = (e) => { if (e.key === " " || e.key === "ArrowRight") { e.preventDefault(); next(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  if (err && !g) return <div className="pub-center"><p className="pub-err">{err.status === 403 ? T.noAccess : T.notFound}</p></div>;
  if (!g) return <div className="pub-center"><p className="pub-muted">…</p></div>;
  const joinUrl = `${location.origin}/g/${code}`;
  const q = g.question;
  const full = () => document.documentElement.requestFullscreen?.().catch(() => {});

  return (
    <div className="gm">
      <header className="gm-top">
        <b>{g.title}</b>
        <span>{q && g.phase !== "final" ? T.q(q.n, q.total) : T.players(g.players.length)}</span>
        <button className="gm-ghost" onClick={full}>{T.full}</button>
      </header>

      {g.phase === "lobby" && (
        <div className="gm-lobby">
          <div className="gm-join">
            <p>{T.joinAt(location.host)}</p>
            <div className="gm-code">{code.slice(0, 3)} {code.slice(3)}</div>
            <img src={qrSrc(joinUrl)} alt="" width={220} height={220} />
          </div>
          <div className="gm-players">
            <h2>{T.players(g.players.length)}</h2>
            <div className="gm-chips">{g.players.length ? g.players.map((n) => <span key={n}>{n}</span>) : <em>{T.empty}</em>}</div>
            <button className="gm-btn" disabled={busy || !g.players.length} onClick={next}>{T.start}</button>
          </div>
        </div>
      )}

      {(g.phase === "question" || g.phase === "reveal") && q && (
        <div className="gm-q">
          <div className="gm-qhead">
            {q.photo && <img className="gm-photo" src={q.photo} alt="" />}
            <h1>{q.text}</h1>
            {g.phase === "question" ? <div className="gm-timer" style={{ "--p": g.left / g.seconds }}>{g.left}</div>
              : <div className="gm-timer done">✓</div>}
          </div>
          <div className="gm-opts">
            {q.options.map((o, i) => {
              const state = g.phase === "reveal" ? (i === q.right ? "right" : "dim") : "";
              const max = Math.max(1, ...(g.counts || [0]));
              return (
                <div key={i} className={`gm-opt c${i} ${state}`}>
                  <span className="gm-letter">{LETTERS[i]}</span><span className="gm-otext">{o}</span>
                  {g.counts && <span className="gm-count"><i style={{ width: `${(g.counts[i] / max) * 100}%` }} />{g.counts[i]}</span>}
                </div>
              );
            })}
          </div>
          <div className="gm-bar">
            <span>{T.answered(g.answered ?? 0, g.players.length)}</span>
            {g.phase === "reveal" && g.board.length > 0 && (
              <div className="gm-mini">{g.board.slice(0, 5).map((p, i) => <span key={p.name}><b>{i + 1}.</b> {p.name} · {p.score}</span>)}</div>
            )}
            <button className="gm-btn" disabled={busy} onClick={next}>
              {g.phase === "question" ? T.show : q.n === q.total ? T.finish : T.next}
            </button>
          </div>
        </div>
      )}

      {g.phase === "final" && (
        <div className="gm-final">
          <h1>{T.final}</h1>
          <div className="gm-podium">
            {[1, 0, 2].map((i) => g.board[i] && (
              <div key={i} className={`gm-place p${i + 1}`}>
                <b>{g.board[i].name}</b><span>{T.score(g.board[i].score)}</span><div>{i + 1}</div>
              </div>
            ))}
          </div>
          <ol className="gm-list" start={4}>{g.board.slice(3).map((p) => <li key={p.name}>{p.name} <span>{p.score}</span></li>)}</ol>
          <p className="pub-muted">{T.saved}</p>
          <button className="gm-ghost" onClick={() => window.close()}>{T.close}</button>
        </div>
      )}
    </div>
  );
}

// ---------- телефон ученика
export function Play({ code: initial }) {
  const [code, setCode] = useState((initial || "").replace(/\D/g, ""));
  const key = (c) => `dl_game_${c}`;
  const [me, setMe] = useState(() => { try { return JSON.parse(localStorage.getItem(key(initial)) || "null"); } catch { return null; } });
  const [err, setErr] = useState("");
  const tried = useRef(false);

  const join = async (c, name) => {
    setErr("");
    try {
      const d = await call(`/${c}/join`, { method: "POST", body: { name } });
      localStorage.setItem(key(c), JSON.stringify(d));
      setCode(c);
      setMe(d);
      window.history.replaceState(null, "", `/g/${c}`);
    } catch (e) {
      if (name) setErr(e.status === 404 ? T.notFound : e.code === "name_taken" ? T.taken : e.status === 410 ? T.over : T.notFound);
    }
  };
  // вошедший ученик класса — без ввода имени
  useEffect(() => { if (code && !me && !tried.current) { tried.current = true; join(code, ""); } }); // eslint-disable-line react-hooks/exhaustive-deps

  if (!me) {
    const submit = (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      join(String(f.code || "").replace(/\D/g, ""), String(f.name || "").trim());
    };
    return (
      <div className="pub-center">
        <form className="pub-card" onSubmit={submit}>
          <h1>{T.join}</h1>
          <label>{T.code}<input name="code" inputMode="numeric" defaultValue={code} required minLength={6} maxLength={7} placeholder="123 456" /></label>
          <label>{T.name}<input name="name" required minLength={2} maxLength={60} autoComplete="given-name" /></label>
          {err && <p className="pub-err">{err}</p>}
          <button className="pub-btn">{T.go}</button>
        </form>
      </div>
    );
  }
  return <PlayRoom code={code} me={me} onGone={() => { localStorage.removeItem(key(code)); setMe(null); setErr(T.notFound); }} />;
}

function PlayRoom({ code, me, onGone }) {
  const [s, err] = usePoll(() => call(`/${code}/play/${me.player}`));
  const [sent, setSent] = useState(null);
  useEffect(() => { if (err?.status === 404) onGone(); }, [err]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setSent(null); }, [s?.question?.n]);
  if (!s) return <div className="pub-center gm-phone"><p>…</p></div>;
  const answer = async (i) => {
    setSent(i);
    try { await call(`/${code}/play/${me.player}`, { method: "POST", body: { option: i } }); } catch { /* время вышло */ }
  };

  return (
    <div className={`gm-phone ${s.phase}`}>
      <header className="gm-ptop"><b>{s.name}</b><span>{T.score(s.score)}</span></header>
      {s.phase === "lobby" && <div className="gm-pmsg"><p>{T.wait}</p></div>}
      {s.phase === "question" && s.question && (
        s.answered || sent !== null ? <div className="gm-pmsg"><h2>{T.sent}</h2></div> : (
          <>
            <p className="gm-pq">{T.q(s.question.n, s.question.total)} · {s.left}s</p>
            {s.question.photo && <img className="gm-pphoto" src={s.question.photo} alt="" />}
            <div className={`gm-pbtns n${s.question.options}`}>
              {Array.from({ length: s.question.options }, (_, i) => (
                <button key={i} className={`gm-opt c${i}`} onClick={() => answer(i)}>{LETTERS[i]}</button>
              ))}
            </div>
          </>
        )
      )}
      {s.phase === "reveal" && s.result && (
        <div className={`gm-pmsg ${s.result.ok ? "ok" : "bad"}`}>
          <h2>{s.answered ? (s.result.ok ? T.right : T.wrong) : T.timeUp}</h2>
          {s.result.ok && <p>{T.pts(s.result.points)}</p>}
          {s.result.streak > 1 && <p>🔥 {T.streak(s.result.streak)}</p>}
        </div>
      )}
      {s.phase === "final" && (
        <div className="gm-pmsg">
          <h2>{T.final}</h2>
          <p className="gm-big">{T.rank(s.rank, s.players)}</p>
          <p>{T.correct(s.correct, s.asked)} · {T.score(s.score)}</p>
        </div>
      )}
    </div>
  );
}
