// Точка входа лендинга DaraIELTS (ielts.daralearn.kz).
import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/onest";
import "@fontsource-variable/geologica";
import "./promo.css";
import Promo from "./Promo.jsx";
import { IeltsHero, BandCalc } from "./widgets.jsx";
import { TEXT } from "./text_ielts.js";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Promo text={TEXT} product="ielts" name="DaraIELTS" logo="/ielts-logo.svg?v=2" Hero={IeltsHero} Try={BandCalc}
      fields={[{ name: "target" }, { name: "date" }]} />
  </React.StrictMode>
);
