import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { Crumb, Icon, Loading, useApp } from "../ui.jsx";
import { DevCharts, DevRetro, DevStandup } from "./DevScrum.jsx";
import DevWeek, { CheckBox } from "./DevWeek.jsx";

const LABELS = ["", "feature", "bug", "design", "content", "infra"];
const POINTS = [0, 1, 2, 3, 5, 8, 13];
const byPos = (a, b) => a.position - b.position || a.id - b.id;
const DRAG_THRESHOLD = 6; // px до начала переноса — отличает перенос от тапа/клика
const LIVE_MS = 2000; // как часто спрашивать сервер, не поменялась ли доска
const TABS = ["board", "week", "charts", "standup", "retro"];
const TAB_KEY = "dl:dev-tab";
const savedTab = () => { try { const v = localStorage.getItem(TAB_KEY); return TABS.includes(v) ? v : "board"; } catch { return "board"; } };

// onCheck — если задан, квадратик кликабельный (своя карточка, ещё не засчитана)
const CardBody = ({ x, d, onCheck }) => (
  <>
    {x.label && <span className={`dev-label l-${x.label}`}>{d.labels[x.label]}</span>}
    <div className="row" style={{ gap: 8, alignItems: "flex-start" }}>
      {onCheck ? (
        <button className="dev-check-btn" aria-label={d.check.claim} title={d.check.states[x.check_state || "empty"]}
          onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onCheck(x); }}>
          <CheckBox state={x.check_state} d={d} />
        </button>
      ) : <CheckBox state={x.check_state} d={d} />}
      <div className="dev-card-title" style={{ flex: 1, minWidth: 0 }}>{x.title}</div>
    </div>
    {x.check_state === "failed" && x.check_note && <div className="dev-card-note">{x.check_note}</div>}
    <div className="row between" style={{ marginTop: 8 }}>
      <span className="muted small">#{x.id}{x.description ? " · ≡" : ""}</span>
      <span className="row" style={{ gap: 6 }}>
        {x.points > 0 && <span className="badge gray">{x.points}</span>}
        {x.assignee && <span className={`dev-ava m-${x.assignee}`} title={x.assignee}>{x.assignee[0].toUpperCase()}</span>}
      </span>
    </div>
  </>
);

// Галочка с карточки: исполнитель пишет, что сделал, — сервер проверяет и ставит ✓ или ✗
function ClaimDialog({ task, onClose, onDone }) {
  const { t, toast } = useApp();
  const c = t.dev.check;
  const [evidence, setEvidence] = useState(task.check_evidence || "");
  const [busy, setBusy] = useState(false);
  const manual = task.label === "design" || task.label === "content";
  const send = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { onDone(await api(`/dev/tasks/${task.id}/claim`, { method: "POST", body: { evidence } })); toast(c.sent); onClose(); }
    catch { toast(t.error); } finally { setBusy(false); }
  };
  const uncheck = async () => {
    setBusy(true);
    try { onDone(await api(`/dev/tasks/${task.id}/uncheck`, { method: "POST" })); onClose(); }
    catch { toast(t.error); } finally { setBusy(false); }
  };
  return (
    <div className="dev-modal" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="card dev-dialog stack" role="dialog" aria-label={c.claim} onSubmit={send}>
        <div className="row between">
          <b>#{task.id} {task.title}</b>
          <button type="button" className="btn sm ghost" onClick={onClose} aria-label={t.dev.cancel}><Icon n="x" s={14} /></button>
        </div>
        {task.check_note && <p className="muted small" style={{ margin: 0 }}><CheckBox state={task.check_state} d={t.dev} /> {task.check_note}</p>}
        <span className="muted small">{manual ? c.hintManual : c.hintCode(task.id)}</span>
        <textarea autoFocus rows={4} maxLength={2000} value={evidence} placeholder={c.evidencePh} onChange={(e) => setEvidence(e.target.value)} />
        <div className="row" style={{ gap: 6 }}>
          <button className="btn sm" disabled={busy}>{c.send}</button>
          {task.check_state === "failed" && <button type="button" className="btn sm ghost" disabled={busy} onClick={uncheck}>{c.uncheck}</button>}
        </div>
      </form>
    </div>
  );
}

// Scrum-доска команды как в Trello: колонки, перетаскивание карточек, исполнители, story points.
export default function DevBoard() {
  const { t, toast } = useApp();
  const d = t.dev;
  const [board, setBoard] = useState(null);
  const [who, setWho] = useState("");
  const [drag, setDrag] = useState(null);
  const [over, setOver] = useState(null); // {column, before} — куда упадёт карточка
  // «призрак» карточки под курсором/пальцем: с Pointer Events браузер сам его не рисует
  const [ghost, setGhost] = useState(null); // {task, x, y, offX, offY, w}
  const [edit, setEdit] = useState(null);
  const [claimFor, setClaimFor] = useState(null);
  const [adding, setAdding] = useState(null);
  const [sprints, setSprints] = useState([]);
  const [tab, setTabState] = useState(savedTab);
  const [retroFor, setRetroFor] = useState(null); // после закрытия спринта сразу открываем его ретро
  const setTab = (v) => { setTabState(v); try { localStorage.setItem(TAB_KEY, v); } catch { /* приватный режим */ } };
  // перенос через Pointer Events — одна логика для мыши, тача и пера
  const pointerRef = useRef(null); // {id, column, pointerId, startX, startY, dragging}
  const justDraggedRef = useRef(false); // гасит click сразу после переноса
  const stampRef = useRef(null); // версия доски, которую мы сейчас показываем
  const pendingRef = useRef(0); // свои запросы в полёте — пока они идут, чужие обновления не применяем
  const seqRef = useRef(0); // счётчик своих действий — отбрасывает ответ, устаревший из-за них

  const load = () => {
    api("/dev/board").then((b) => { stampRef.current = b.stamp; setBoard(b); }).catch(() => toast(t.error));
    api("/dev/sprints").then(setSprints).catch(() => {});
  };
  // свой запрос: оптимистичное обновление уже на экране, обновления с сервера ждут его окончания
  const mutate = async (fn) => {
    pendingRef.current += 1; seqRef.current += 1;
    try { return await fn(); } finally { pendingRef.current -= 1; }
  };
  useEffect(load, []);

  // Реальное время: раз в LIVE_MS спрашиваем stamp и перезагружаем доску, только если её кто-то поменял.
  // Не трогаем доску во время переноса и своих запросов; в фоновой вкладке не опрашиваем.
  useEffect(() => {
    let busy = false;
    const tick = async () => {
      if (busy || document.hidden || pointerRef.current?.dragging || pendingRef.current) return;
      busy = true;
      const seq = seqRef.current;
      try {
        const { stamp } = await api("/dev/board/stamp");
        if (stamp === stampRef.current) return;
        const [b, sp] = await Promise.all([api("/dev/board"), api("/dev/sprints")]);
        // пока грузили, начали перенос или своё действие — ответ мог устареть, возьмём на следующем тике
        if (pointerRef.current?.dragging || pendingRef.current || seq !== seqRef.current) return;
        stampRef.current = b.stamp;
        setBoard(b);
        setSprints(sp);
      } catch { /* сеть моргнула — попробуем на следующем тике */ } finally { busy = false; }
    };
    const id = setInterval(tick, LIVE_MS);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, []);
  if (!board) return <Loading />;

  const tasks = board.tasks;
  const setTasks = (fn) => setBoard((b) => ({ ...b, tasks: fn(b.tasks) }));
  const inCol = (c) => tasks.filter((x) => x.column === c).sort(byPos);

  const save = async (id, patch) => {
    setTasks((ts) => ts.map((x) => (x.id === id ? { ...x, ...patch } : x)));
    try { await mutate(() => api(`/dev/tasks/${id}`, { method: "PATCH", body: patch })); } catch { toast(t.error); load(); }
  };

  // новая позиция — середина между соседями, остальные карточки не трогаем
  const drop = (column, beforeId) => {
    const task = tasks.find((x) => x.id === drag);
    setDrag(null); setOver(null); setGhost(null);
    if (!task || (task.column === column && task.id === beforeId)) return;
    const col = inCol(column).filter((x) => x.id !== task.id);
    const i = beforeId == null ? col.length : col.findIndex((x) => x.id === beforeId);
    const prev = col[i - 1]?.position, next = col[i]?.position;
    const position = prev == null && next == null ? 1 : prev == null ? next - 1 : next == null ? prev + 1 : (prev + next) / 2;
    save(task.id, { column, position });
  };

  // Pointer Events вместо HTML5 drag-and-drop: на тач-экранах draggable/dragstart не работают,
  // а pointerdown/move/up одинаково приходят от мыши, тача и пера.
  const onCardPointerDown = (e, task, column) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    justDraggedRef.current = false; // новый жест — старый флаг подавления клика больше не действует
    pointerRef.current = { id: task.id, column, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, dragging: false };
  };

  const onCardPointerMove = (e) => {
    const p = pointerRef.current;
    if (!p || p.pointerId !== e.pointerId) return;
    if (!p.dragging) {
      if (Math.hypot(e.clientX - p.startX, e.clientY - p.startY) < DRAG_THRESHOLD) return;
      p.dragging = true;
      setDrag(p.id);
      const r = e.currentTarget.getBoundingClientRect();
      p.ghost = { task: tasks.find((x) => x.id === p.id), offX: p.startX - r.left, offY: p.startY - r.top, w: r.width };
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* перенос продолжится и без захвата */ }
    }
    e.preventDefault();
    setGhost({ ...p.ghost, x: e.clientX, y: e.clientY });
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const cardEl = el?.closest("[data-task-id]");
    const colEl = el?.closest("[data-column]");
    if (cardEl && Number(cardEl.dataset.taskId) !== p.id) {
      setOver({ column: cardEl.dataset.column, before: Number(cardEl.dataset.taskId) });
    } else if (colEl) {
      setOver({ column: colEl.dataset.column, before: null });
    }
  };

  const onCardPointerUp = (e) => {
    const p = pointerRef.current;
    if (!p || p.pointerId !== e.pointerId) return;
    pointerRef.current = null;
    if (p.dragging) {
      justDraggedRef.current = true;
      drop(over?.column ?? p.column, over?.column ? over.before : null);
    }
  };

  const onCardPointerCancel = (e) => {
    const p = pointerRef.current;
    if (!p || p.pointerId !== e.pointerId) return;
    pointerRef.current = null;
    if (p.dragging) { justDraggedRef.current = true; setDrag(null); setOver(null); setGhost(null); }
  };

  const onCardClick = (task) => {
    if (justDraggedRef.current) { justDraggedRef.current = false; return; }
    setEdit(task);
  };

  const create = async (column, title) => {
    try {
      const x = await mutate(() => api("/dev/tasks", { method: "POST", body: { title, column, assignee: who } }));
      setTasks((ts) => [...ts, x]);
    } catch { toast(t.error); }
  };

  const remove = async (id) => {
    if (!window.confirm(d.confirmDelete)) return;
    setEdit(null);
    setTasks((ts) => ts.filter((x) => x.id !== id));
    try { await mutate(() => api(`/dev/tasks/${id}`, { method: "DELETE" })); } catch { toast(t.error); load(); }
  };

  const closeSprint = async () => {
    if (!window.confirm(d.confirmClose(inCol("done").length))) return;
    try {
      const r = await mutate(() => api("/dev/sprint/close", { method: "POST" }));
      toast(d.closed(r.sprint, r.closed, r.points));
      load();
      if (r.closed) { setRetroFor(r.sprint); setTab("retro"); }
    } catch { toast(t.error); }
  };

  const sprintTasks = tasks.filter((x) => x.column !== "backlog");
  const pts = (list) => list.reduce((s, x) => s + x.points, 0);
  const donePts = pts(inCol("done"));
  const allPts = pts(sprintTasks);

  return (
    <>
      <Crumb items={[[d.title]]} />
      <div className="row between" style={{ flexWrap: "wrap", gap: 12, marginBottom: 14 }}>
        <div>
          <h1 style={{ margin: 0 }}>{d.title} · {d.sprint(board.sprint)}</h1>
          <div className="muted small">{d.progress(donePts, allPts)}</div>
        </div>
        <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
          <button className={`chip ${who === "" ? "on" : ""}`} onClick={() => setWho("")}>{d.all}</button>
          {board.team.map((m) => (
            <button key={m} className={`chip ${who === m ? "on" : ""}`} onClick={() => setWho(who === m ? "" : m)}>
              <span className={`dev-ava m-${m}`}>{m[0].toUpperCase()}</span> {m}
              <span className="muted"> {sprintTasks.filter((x) => x.assignee === m && x.column !== "done").length}</span>
            </button>
          ))}
          <button className="btn sm" onClick={closeSprint} disabled={!inCol("done").length}>{d.closeSprint}</button>
        </div>
      </div>
      {allPts > 0 && <div className="bar" style={{ marginBottom: 16 }}><span style={{ width: `${(donePts / allPts) * 100}%` }} /></div>}

      <div className="tabs dev-tabs" role="tablist" aria-label={d.title}>
        {TABS.map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{d.tabs[k]}</button>
        ))}
      </div>

      {tab === "week" && <DevWeek tasks={tasks} team={board.team} me={board.me} thisWeek={board.this_week}
        onTask={(x) => setTasks((ts) => ts.map((y) => (y.id === x.id ? x : y)))} />}
      {tab === "charts" && <DevCharts sprints={sprints} />}
      {tab === "standup" && <DevStandup />}
      {tab === "retro" && <DevRetro sprints={sprints} initial={retroFor} onSaved={() => api("/dev/sprints").then(setSprints).catch(() => {})} />}

      {tab === "board" && <>
      <div className="dev-board">
        {board.columns.map((c) => {
          const list = inCol(c);
          const shown = list.filter((x) => !who || x.assignee === who);
          return (
            <section key={c} data-column={c} className={`dev-col ${c === "backlog" ? "backlog" : ""} ${over?.column === c ? "over" : ""}`}>
              <header className="dev-col-head">
                <b>{d.cols[c]}</b>
                <span className="muted small">{list.length} · {pts(list)} {d.pt}</span>
              </header>
              <div className="dev-cards">
                {shown.map((x) => (
                  <article key={x.id} data-task-id={x.id} data-column={c}
                    className={`dev-card ${drag === x.id ? "dragging" : ""} ${over?.before === x.id ? "drop-before" : ""}`}
                    onPointerDown={(e) => onCardPointerDown(e, x, c)} onPointerMove={onCardPointerMove}
                    onPointerUp={onCardPointerUp} onPointerCancel={onCardPointerCancel}
                    onClick={() => onCardClick(x)} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && setEdit(x)}>
                    <CardBody x={x} d={d} onCheck={board.me && x.assignee === board.me && ["", "failed"].includes(x.check_state) ? setClaimFor : null} />
                  </article>
                ))}
                {over?.column === c && over.before == null && drag && <div className="dev-drop" />}
              </div>
              {adding === c ? (
                <AddCard onAdd={(title) => create(c, title)} onClose={() => setAdding(null)} />
              ) : (
                <button className="dev-add" onClick={() => setAdding(c)}><Icon n="plus" s={16} /> {d.add}</button>
              )}
            </section>
          );
        })}
      </div>

      {ghost && (
        <article className="dev-card dev-ghost" aria-hidden="true"
          style={{ left: ghost.x - ghost.offX, top: ghost.y - ghost.offY, width: ghost.w }}>
          <CardBody x={ghost.task} d={d} />
        </article>
      )}

      {sprints.length > 0 && (
        <div className="card" style={{ marginTop: 18 }}>
          <div className="card-title" style={{ marginBottom: 10 }}>{d.history}</div>
          <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
            {sprints.map((s) => <span key={s.sprint} className="badge gray">{d.sprint(s.sprint)}: {s.tasks} · {s.points} {d.pt}</span>)}
          </div>
        </div>
      )}
      </>}

      {claimFor && <ClaimDialog task={claimFor} onClose={() => setClaimFor(null)}
        onDone={(x) => setTasks((ts) => ts.map((y) => (y.id === x.id ? x : y)))} />}
      {edit && <EditCard task={edit} team={board.team} canReassign={!edit.assignee || board.me === board.lead} columns={board.columns} onClose={() => setEdit(null)}
        onSave={(patch) => { save(edit.id, patch); setEdit(null); }} onDelete={() => remove(edit.id)} />}
    </>
  );
}

function AddCard({ onAdd, onClose }) {
  const { t } = useApp();
  const [title, setTitle] = useState("");
  const submit = (e) => {
    e.preventDefault();
    if (title.trim()) onAdd(title.trim());
    setTitle("");
  };
  return (
    <form onSubmit={submit} className="dev-new">
      <textarea autoFocus rows={2} value={title} placeholder={t.dev.newTitle} onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) submit(e);
          if (e.key === "Escape") onClose();
        }} />
      <div className="row" style={{ gap: 6 }}>
        <button className="btn sm" type="submit">{t.dev.add}</button>
        <button className="btn sm ghost" type="button" onClick={onClose} aria-label={t.dev.cancel}><Icon n="x" s={14} /></button>
      </div>
    </form>
  );
}

function EditCard({ task, team, canReassign, columns, onClose, onSave, onDelete }) {
  const { t } = useApp();
  const d = t.dev;
  const [f, setF] = useState(task);
  const set = (k) => (e) => setF({ ...f, [k]: k === "points" ? Number(e.target.value) : e.target.value });
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  const submit = (e) => {
    e.preventDefault();
    if (!f.title.trim()) return;
    const { title, description, column, assignee, points, label, week } = f;
    onSave({ title: title.trim(), description, column, assignee, points, label, week: week || null });
  };
  return (
    <div className="dev-modal" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="card dev-dialog stack" role="dialog" aria-label={task.title} onSubmit={submit}>
        <div className="row between">
          <span className="muted small">#{task.id}</span>
          <button type="button" className="btn sm ghost" onClick={onClose} aria-label={d.cancel}><Icon n="x" s={14} /></button>
        </div>
        <label className="field">{d.name}<input value={f.title} onChange={set("title")} maxLength={300} required /></label>
        <label className="field">{d.description}<textarea rows={5} value={f.description} onChange={set("description")} maxLength={5000} /></label>
        <div className="dev-grid">
          <label className="field">{d.column}<select value={f.column} onChange={set("column")}>
            {columns.map((c) => <option key={c} value={c}>{d.cols[c]}</option>)}</select></label>
          <label className="field">{d.assignee}<select value={f.assignee} onChange={set("assignee")} disabled={!canReassign} title={canReassign ? undefined : d.check.assigneeLocked}>
            <option value="">—</option>{team.map((m) => <option key={m} value={m}>{m}</option>)}</select></label>
          <label className="field">{d.points}<select value={f.points} onChange={set("points")}>
            {POINTS.map((p) => <option key={p} value={p}>{p || "—"}</option>)}</select></label>
          <label className="field">{d.label}<select value={f.label} onChange={set("label")}>
            {LABELS.map((l) => <option key={l} value={l}>{l ? d.labels[l] : "—"}</option>)}</select></label>
          <label className="field">{d.check.week}<input type="date" value={f.week || ""} onChange={set("week")} /></label>
        </div>
        {task.check_note && <p className="muted small" style={{ margin: 0 }}><CheckBox state={task.check_state} d={d} /> {task.check_note}</p>}
        <div className="row between">
          <button type="button" className="btn sm ghost" onClick={onDelete}><Icon n="trash" s={14} /> {d.delete}</button>
          <button className="btn sm" type="submit">{d.save}</button>
        </div>
      </form>
    </div>
  );
}
