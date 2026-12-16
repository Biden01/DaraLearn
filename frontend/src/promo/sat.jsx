// Точка входа лендинга DaraSAT (sat.daralearn.kz).
import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/onest";
import "@fontsource-variable/unbounded";
import "./promo.css";
import Promo from "./Promo.jsx";
import { SatHero, SatQuestion } from "./widgets.jsx";
import { TEXT } from "./text_sat.js";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Promo text={TEXT} product="sat" name="DaraSAT" logo="/sat-logo.svg?v=2" Hero={SatHero} Try={SatQuestion}
      fields={[{ name: "target" }, { name: "date" }]} />
  </React.StrictMode>
);
