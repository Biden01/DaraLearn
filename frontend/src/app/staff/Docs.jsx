import { Crumb, useApp } from "../ui.jsx";
import { Markdown } from "../markdown.jsx";
// Документы из docs/ попадают в сборку как текст: правка .md в git → автодеплой → страница обновлена.
import PLAN from "../../../../docs/PLAN.md?raw";
import COMPETITORS from "../../../../docs/COMPETITORS.md?raw";
import ARCHITECTURE from "../../../../docs/ARCHITECTURE.md?raw";

const DOCS = { plan: PLAN, competitors: COMPETITORS, architecture: ARCHITECTURE };

// План продукта, конкуренты и архитектура для команды (только админ).
export default function Docs() {
  const { t, route, go } = useApp();
  const d = t.docs;
  const tab = DOCS[route.param] ? route.param : "plan";
  return (
    <>
      <Crumb items={[[d.title]]} />
      <div className="row between" style={{ flexWrap: "wrap", gap: 12, marginBottom: 16 }}>
        <div className="tabs">
          {Object.keys(DOCS).map((k) => (
            <button key={k} className={tab === k ? "on" : ""} onClick={() => go(`#/docs/${k}`)}>{d.tabs[k]}</button>
          ))}
        </div>
        <span className="muted small">{d.source}</span>
      </div>
      <article className="card md">
        <Markdown text={DOCS[tab]} />
      </article>
    </>
  );
}


