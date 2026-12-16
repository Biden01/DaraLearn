// Точка входа лендинга DaraIELTS (ielts.daralearn.kz).
import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/onest";
import "@fontsource-variable/geologica";
import "@fontsource-variable/literata/opsz.css";
import { WG } from "./text_ielts_wg.js";
import "./promo.css";
import IeltsPage from "./IeltsPage.jsx";
import { TEXT } from "./text_ielts.js";
import { PAGE } from "./text_ielts_page.js";

// Старые тексты (форма, функции, калькулятор, вопросы) + новые блоки; nav сливаем, чтобы осталась кнопка «Записаться».
const ALL = Object.fromEntries(Object.entries(TEXT).map(([k, v]) => [k, { ...v, ...PAGE[k], ...WG[k], nav: { ...v.nav, ...PAGE[k].nav } }]));

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <IeltsPage text={ALL} fields={[{ name: "target" }, { name: "date" }]} />
  </React.StrictMode>
);
