// Точка входа лендинга DaraLabs (labs.daralearn.kz).
import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/onest";
import "@fontsource-variable/geologica";
import "./promo.css";
import Promo from "./Promo.jsx";
import { LabFloaters, LabTry } from "./widgets.jsx";
import { TEXT } from "./text_labs.js";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Promo text={TEXT} product="labs" name="DaraLabs" logo="/labs-logo.svg?v=2" Hero={LabFloaters} Try={LabTry} heroBg
      fields={[{ name: "city" }, { name: "subjects", multi: true }]} />
  </React.StrictMode>
);
