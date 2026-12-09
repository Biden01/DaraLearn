import { useState } from "react";
import { MathText, Rich, useApp } from "./ui.jsx";
import { api } from "./api.js";
import "./learning-content.css";

export function ContentBlocks({ value, zoomable = true }) {
  const { lang } = useApp();
  const blocks = Array.isArray(value) ? value : value?.[lang] || value?.kk || [];
  return <div className="learning-content">{blocks.map((b, i) => {
    if (b.type === "heading") return <h3 key={i}>{b.text}</h3>;
    if (b.type === "code") return <pre key={i} tabIndex={0} aria-label={b.language}><code>{b.text}</code></pre>;
    if (b.type === "formula") return <p key={i} className="learning-formula">{b.text}</p>;
    if (b.type === "list") return <ul key={i}>{b.items.map((s, j) => <li key={j}>{s}</li>)}</ul>;
    if (b.type === "table") return <div className="learning-table" key={i} tabIndex={0}>
      <table><thead><tr>{b.headers.map((h, j) => <th key={j}>{h}</th>)}</tr></thead>
        <tbody>{b.rows.map((r, j) => <tr key={j}>{r.map((v, k) => <td key={k}>{v}</td>)}</tr>)}</tbody></table>
    </div>;
    if (b.type === "image" || b.type === "slide") {
      const src = `/api/content/assets/${b.asset_id}`;
      const img = <img src={src} alt={b.alt} loading="lazy" />;
      return <figure key={i}>{zoomable ? <a href={src} target="_blank" rel="noreferrer" aria-label={b.alt}>{img}</a> : img}
        {(b.caption || zoomable) && <figcaption>{b.caption}{zoomable && <span> · {lang === "ru" ? "Нажмите, чтобы увеличить" : "Үлкейту үшін суретті басыңыз"}</span>}</figcaption>}
      </figure>;
    }
    return <p key={i}>{b.text}</p>;
  })}</div>;
}

export function Question({ task }) {
  const { L } = useApp();
  return task.content ? <ContentBlocks value={task.content.question} /> : <MathText>{L(task.question)}</MathText>;
}

export function TutorReply({ text }) {
  return <>{String(text || "").split(/(```[\s\S]*?```)/g).map((part, i) => {
    const code = part.match(/^```([^\n]*)\n([\s\S]*?)```$/);
    return code ? <ContentBlocks key={i} value={[{ type: "code", language: code[1], text: code[2].replace(/\n$/, "") }]} />
      : <Rich key={i} text={part} />;
  })}</>;
}

export function toggleAnswer(task, value, index) {
  if (!task.content) return index;
  const id = task.content.options[index].id;
  const ids = value?.option_ids || [];
  return { option_ids: task.content.kind === "multiple_choice"
    ? (ids.includes(id) ? ids.filter((v) => v !== id) : [...ids, id]) : [id] };
}

export function AnswerInput({ task, value, onChange, disabled = false }) {
  const { L, lang } = useApp();
  if (task.content?.kind === "short_answer") return <label className="field learning-short">
    {lang === "ru" ? "Введите ответ" : "Жауабыңызды енгізіңіз"}
    <textarea rows={3} value={value?.text || ""} onChange={(e) => onChange({ text: e.target.value })}
      disabled={disabled} maxLength={20000} spellCheck={false} autoCapitalize="off" />
    <small className="muted">{task.content.normalization === "exact"
      ? (lang === "ru" ? "Пробелы и переносы строк учитываются." : "Бос орындар мен жол үзілімдері есепке алынады.")
      : (lang === "ru" ? "Пробелы в начале и конце не учитываются." : "Жауаптың басы мен соңындағы бос орындар есепке алынбайды.")}</small>
  </label>;
  const options = task.content?.options || task.options;
  return <div className="learning-options">
    {task.content?.kind === "multiple_choice" && <p className="muted small">{lang === "ru" ? "Выберите все правильные ответы." : "Барлық дұрыс жауаптарды таңдаңыз."}</p>}
    {options.map((o, j) => {
      const selected = task.content ? (value?.option_ids || []).includes(o.id) : value === j;
      return <button type="button" key={o.id || j} className={`option ${selected ? "sel" : ""}`} disabled={disabled}
        onClick={() => onChange(toggleAnswer(task, value, j))} aria-pressed={selected}>
        <span className="l">{String.fromCharCode(65 + j)}</span>
        <div className="learning-option-body">{task.content ? <ContentBlocks value={o.blocks} zoomable={false} /> : <MathText>{L(o)}</MathText>}</div>
      </button>;
    })}
  </div>;
}

export function AnswerValue({ task, answer }) {
  const { L } = useApp();
  if (!task.content) return <MathText>{L(task.options[answer])}</MathText>;
  if (task.content.kind === "short_answer") return <pre className="learning-answer">{answer?.text ?? answer?.accepted?.join(" / ") ?? "—"}</pre>;
  return <>{task.content.options.filter((o) => (answer?.option_ids || []).includes(o.id))
    .map((o) => <ContentBlocks key={o.id} value={o.blocks} />)}</>;
}

export function RichPractice({ task, i }) {
  const { t, toast } = useApp();
  const [answer, setAnswer] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  async function check() {
    setBusy(true);
    try { setResult(await api("/events/practice", { method: "POST", body: { task_id: task.id, answer } })); }
    catch { toast(t.error); }
    finally { setBusy(false); }
  }
  return <div className="task"><span className="muted">{i + 1}.</span><Question task={task} />
    <AnswerInput task={task} value={answer} onChange={setAnswer} disabled={!!result || busy} />
    {!result && <button className="btn" disabled={!answer || busy} onClick={check}>{t.lesson.check}</button>}
    {result && <div className="feedback" role="status">
      <b className={result.correct ? "st-mastered" : "st-gap"}>{result.correct ? t.lesson.right : t.lesson.wrong}</b>
      {!result.correct && <><p>{t.lesson.correctIs}</p><AnswerValue task={task} answer={result.answer} /></>}
      <ContentBlocks value={result.explanation_blocks} />
      <button className="link" onClick={() => { setResult(null); setAnswer(null); }}>{t.quiz.again}</button>
    </div>}
  </div>;
}
