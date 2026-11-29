import { useEffect } from "react";
import { api } from "./api.js";

// Время ученика на сайте: раз в минуту «я здесь», пока вкладка видна и ученик что-то делал за последние 3 минуты.
// Сервер засчитывает время с прошлого сигнала (backend: events/router.py /events/ping) — для таблицы учителя.
const EVERY = 60_000, IDLE = 180_000;

export function useActivityPing(on) {
  useEffect(() => {
    if (!on) return;
    let last = Date.now();
    const mark = () => { last = Date.now(); };
    const evs = ["pointerdown", "pointermove", "keydown", "scroll", "touchstart"];
    evs.forEach((e) => window.addEventListener(e, mark, { passive: true }));
    const tick = () => {
      if (!document.hidden && Date.now() - last < IDLE) api("/events/ping", { method: "POST" }).catch(() => {});
    };
    const onVis = () => { if (!document.hidden) { mark(); tick(); } };
    document.addEventListener("visibilitychange", onVis);
    tick();
    const id = setInterval(tick, EVERY);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
      evs.forEach((e) => window.removeEventListener(e, mark));
    };
  }, [on]);
}
