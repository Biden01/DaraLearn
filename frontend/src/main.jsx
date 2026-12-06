import React, { Suspense, lazy } from "react";
import ReactDOM from "react-dom/client";

// /dev — короткая ссылка на Scrum-доску в кабинете.
if (/^\/dev\/?$/.test(window.location.pathname)) window.location.replace("/app#/dev");

// PWA: браузер предлагает установку один раз и рано — сохраняем событие, кнопку покажет кабинет.
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  window.__dlInstall = e;
  window.dispatchEvent(new Event("dl:installable"));
});
window.addEventListener("appinstalled", () => { window.__dlInstall = null; window.dispatchEvent(new Event("dl:installable")); });

// Лендинг, кабинет и публичные страницы (показ на уроке, тест по ссылке) — отдельные чанки со своими стилями.
const path = window.location.pathname;
const seg = path.split("/").filter(Boolean).map(decodeURIComponent);
let Root;
let props = {};
if (/^\/app(\/|$)/.test(path)) Root = lazy(() => import("./app/App.jsx"));
else if (seg[0] === "present") {
  const page = { join: "Join", show: "Screen", control: "Remote" }[seg[1]] || "Join";
  Root = lazy(() => import("./public/Show.jsx").then((m) => ({ default: m[page] })));
  props = { code: seg[2] || "", token: seg[3] || "" };
} else if (seg[0] === "game" && seg[1]) {
  Root = lazy(() => import("./public/Game.jsx").then((m) => ({ default: m.Host })));
  props = { code: seg[1] };
} else if (seg[0] === "g") {
  Root = lazy(() => import("./public/Game.jsx").then((m) => ({ default: m.Play })));
  props = { code: seg[1] || "" };
} else if (seg[0] === "t" && seg[1]) {
  Root = lazy(() => import("./public/TakeTest.jsx"));
  props = { code: seg[1] };
} else if (seg[0] === "s" && seg[1]) {
  Root = lazy(() => import("./public/TakeSor.jsx"));
  props = { code: seg[1] };
} else Root = lazy(() => import("./landing/Landing.jsx"));

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Suspense fallback={null}><Root {...props} /></Suspense>
  </React.StrictMode>
);
