// Показ на уроке без входа в кабинет:
//   /present/join                         — компьютер в классе вводит код показа
//   /present/show/<код>                    — экран: слайд на весь экран, QR для телефона, лазерная указка
//   /present/control/<код>[/<токен QR>]    — пульт на телефоне учителя
// WebSocket идёт через /api/v1/present/ws/dl/<код> (nginx библиотеки → бэкенд платформы /api/library/present/ws/).
import { useEffect, useRef, useState } from "react";
import qrcode from "qrcode-generator";
import "./public.css";

const L = (() => { try { return localStorage.getItem("dl_lang") === "ru" ? "ru" : "kk"; } catch { return "kk"; } })();
const T = {
  kk: { join: "Сабақта көрсету", code: "Көрсету кодын енгізіңіз", ph: "мысалы aq-borik-27", open: "Экранды ашу", notFound: "Көрсету табылмады немесе аяқталды.",
    many: "Тым көп әрекет. Бірнеше минуттан кейін қайталаңыз.", scan: "Слайдтарды басқару үшін телефон камерасын QR-кодқа бағыттаңыз",
    ended: "Көрсету аяқталды", connecting: "Қосылуда…", lost: "Байланыс үзілді — қайта қосылуда…", prev: "Артқа", next: "Келесі",
    laser: "Көрсеткіш: слайдты саусақпен басып тұрыңыз", denied: "Бұл QR-код ескірген. Экрандағы жаңа QR-ды сканерлеңіз.", full: "Толық экран" },
  ru: { join: "Показ на уроке", code: "Введите код показа", ph: "например aq-borik-27", open: "Открыть экран", notFound: "Показ не найден или закончился.",
    many: "Слишком много попыток. Повторите через несколько минут.", scan: "Наведите камеру телефона на QR-код, чтобы управлять слайдами",
    ended: "Показ завершён", connecting: "Подключение…", lost: "Связь прервалась — переподключаемся…", prev: "Назад", next: "Дальше",
    laser: "Указка: зажмите слайд пальцем", denied: "Этот QR-код устарел. Отсканируйте новый QR на экране.", full: "На весь экран" },
}[L];

const wsUrl = (code) => `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/v1/present/ws/dl/${encodeURIComponent(code)}`;

// Подключение с повтором; onMsg получает кадры, возвращает send()
function useShow(code, hello, onMsg) {
  const [state, setState] = useState("connecting"); // connecting | open | lost | ended | error:<code>
  const ws = useRef(null);
  const handler = useRef(onMsg);
  handler.current = onMsg;
  useEffect(() => {
    let stop = false;
    let timer;
    let ping;
    const connect = () => {
      const s = new WebSocket(wsUrl(code));
      ws.current = s;
      s.onopen = () => { s.send(JSON.stringify(hello())); setState("open"); ping = setInterval(() => s.readyState === 1 && s.send('{"type":"ping"}'), 25000); };
      s.onmessage = (e) => {
        let m;
        try { m = JSON.parse(e.data); } catch { return; }
        if (m.type === "ended") { stop = true; setState("ended"); }
        else if (m.type === "error") { stop = true; setState(`error:${m.code}`); }
        handler.current(m);
      };
      s.onclose = (e) => {
        clearInterval(ping);
        if (e.code === 4410) { stop = true; setState("ended"); }
        if ([4403, 4404, 4400].includes(e.code)) stop = true;
        if (!stop) { setState("lost"); timer = setTimeout(connect, 2000); }
      };
    };
    connect();
    return () => { stop = true; clearTimeout(timer); clearInterval(ping); ws.current?.close(); };
  }, [code]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = (m) => ws.current?.readyState === 1 && ws.current.send(JSON.stringify(m));
  return [state, send];
}

function Notice({ text }) {
  return <div className="pub-center"><div className="pub-card"><b>{text}</b><p><a href="/present/join">{T.join}</a></p></div></div>;
}

export function Join() {
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const go = async (e) => {
    e.preventDefault();
    setErr("");
    const r = await fetch(`/api/library/present/sessions/${encodeURIComponent(code.trim().toLowerCase())}`).catch(() => null);
    if (r?.ok) { const d = await r.json(); location.href = `/present/show/${d.show_code}`; }
    else setErr(r?.status === 429 ? T.many : T.notFound);
  };
  return (
    <div className="pub-center">
      <form className="pub-card" onSubmit={go}>
        <img src="/du-logo.png" alt="" width="44" height="44" onError={(e) => { e.currentTarget.style.display = "none"; }} />
        <h1>{T.join}</h1>
        <label>{T.code}<input value={code} onChange={(e) => setCode(e.target.value)} placeholder={T.ph} autoFocus required autoCapitalize="none" /></label>
        {err && <p className="pub-err">{err}</p>}
        <button className="pub-btn">{T.open}</button>
      </form>
    </div>
  );
}

function qrSrc(text) {
  const q = qrcode(0, "M");
  q.addData(text);
  q.make();
  return q.createDataURL(8, 2);
}

export function Screen({ code }) {
  const [deck, setDeck] = useState(null); // {slide_urls, slide, controllers, title}
  const [pairing, setPairing] = useState(null);
  const [laser, setLaser] = useState(null);
  const [state, send] = useShow(code, () => ({ type: "hello", role: "screen" }), (m) => {
    if (m.type === "init") { setDeck({ urls: m.slide_urls, slide: m.slide, controllers: m.controllers, title: m.title }); setLaser(m.laser?.on ? m.laser : null); }
    if (m.type === "state") setDeck((d) => d && { ...d, slide: m.slide, controllers: m.controllers });
    if (m.type === "pairing") setPairing(m.pairing_token);
    if (m.type === "paired") setPairing(null);
    if (m.type === "laser") setLaser(m.on ? m : null);
  });
  useEffect(() => {
    const onKey = (e) => {
      if (["ArrowRight", "PageDown", " "].includes(e.key)) send({ type: "next" });
      if (["ArrowLeft", "PageUp"].includes(e.key)) send({ type: "prev" });
      if (e.key === "f") document.documentElement.requestFullscreen?.();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });
  // все пульты отключились — экран снова показывает QR
  useEffect(() => { if (deck && deck.controllers === 0 && !pairing && state === "open") send({ type: "request_pairing" }); }, [deck?.controllers, state]); // eslint-disable-line react-hooks/exhaustive-deps

  if (state === "ended") return <Notice text={T.ended} />;
  if (state.startsWith("error:")) return <Notice text={T.notFound} />;
  if (!deck) return <div className="pub-center pub-dark"><p>{T.connecting}</p></div>;
  const showQr = pairing && deck.controllers === 0;
  return (
    <div className="show" onDoubleClick={() => document.documentElement.requestFullscreen?.()}>
      <div className="show-slide">
        <img src={deck.urls[deck.slide]} alt={`${deck.slide + 1}`} />
        {laser && <i className="laser" style={{ left: `${laser.x * 100}%`, top: `${laser.y * 100}%` }} />}
      </div>
      {deck.urls[deck.slide + 1] && <link rel="prefetch" href={deck.urls[deck.slide + 1]} />}
      {showQr && (
        <div className="show-qr">
          <img src={qrSrc(`${location.origin}/present/control/${code}/${pairing}`)} alt="QR" width="220" height="220" />
          <p>{T.scan}</p>
          <b>{code}</b>
        </div>
      )}
      <div className="show-bar">{state === "lost" ? T.lost : `${deck.slide + 1} / ${deck.urls.length}`}
        <button onClick={() => document.documentElement.requestFullscreen?.()}>{T.full}</button></div>
    </div>
  );
}

export function Remote({ code, token }) {
  const keyName = `dl_ck_${code}`;
  const [deck, setDeck] = useState(null);
  const [state, send] = useShow(code, () => {
    let key = null;
    try { key = localStorage.getItem(keyName); } catch { /* */ }
    return key ? { type: "hello", role: "controller", controller_key: key }
      : token ? { type: "hello", role: "controller", pairing_token: token } : { type: "hello", role: "controller" };
  }, (m) => {
    if (m.type === "welcome" && m.controller_key) {
      try { localStorage.setItem(keyName, m.controller_key); } catch { /* */ }
      if (token) history.replaceState(null, "", `/present/control/${code}`); // одноразовый токен не оставляем в адресе
    }
    if (m.type === "init") setDeck({ urls: m.slide_urls, slide: m.slide, title: m.title });
    if (m.type === "state") setDeck((d) => d && { ...d, slide: m.slide });
  });
  const img = useRef(null);
  const point = (e, on) => {
    const r = img.current.getBoundingClientRect();
    const p = e.touches?.[0] || e;
    send({ type: "laser", on, x: (p.clientX - r.left) / r.width, y: (p.clientY - r.top) / r.height });
  };
  if (state === "ended") return <Notice text={T.ended} />;
  if (state === "error:pairing_invalid") return <Notice text={T.denied} />;
  if (state.startsWith("error:")) return <Notice text={T.notFound} />;
  if (!deck) return <div className="pub-center pub-dark"><p>{T.connecting}</p></div>;
  return (
    <div className="remote">
      <div className="remote-top"><b>{deck.title}</b><span>{state === "lost" ? T.lost : `${deck.slide + 1} / ${deck.urls.length}`}</span></div>
      <div className="remote-slide">
        <img ref={img} src={deck.urls[deck.slide]} alt="" draggable={false}
          onTouchStart={(e) => point(e, true)} onTouchMove={(e) => { e.preventDefault(); point(e, true); }} onTouchEnd={(e) => send({ type: "laser", on: false, x: 0, y: 0 }) || e.preventDefault()}
          onMouseDown={(e) => point(e, true)} onMouseMove={(e) => e.buttons && point(e, true)} onMouseUp={() => send({ type: "laser", on: false, x: 0, y: 0 })} />
      </div>
      <p className="remote-hint">{T.laser}</p>
      <div className="remote-btns">
        <button onClick={() => send({ type: "prev" })} disabled={deck.slide === 0}>‹ {T.prev}</button>
        <button className="main" onClick={() => send({ type: "next" })} disabled={deck.slide >= deck.urls.length - 1}>{T.next} ›</button>
      </div>
    </div>
  );
}
