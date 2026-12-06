// Тесты библиотеки на странице класса и в карточке ученика (ссылка, выданная классу; вошедший ученик — по аккаунту).
import { useEffect, useState } from "react";
import { api } from "../api.js";
import { useApp } from "../ui.jsx";

const pctClass = (p) => (p == null ? "gray" : p >= 80 ? "green" : p >= 50 ? "orange" : "red");

export function ClassLibTests({ classId }) {
  const { t, user } = useApp();
  const c = t.ul.ct;
  const [d, setD] = useState(null);
  const [open, setOpen] = useState(null);
  useEffect(() => { api(`/library/tests/classes/${classId}`).then(setD).catch(() => setD(false)); }, [classId]);
  if (!d) return null;
  return (
    <div className="card ct-card">
      <div className="row between wrap" style={{ gap: 8 }}>
        <div><p className="card-title" style={{ margin: 0 }}>{c.title}</p><p className="muted small" style={{ margin: "4px 0 0" }}>{c.help}</p></div>
        {user.role !== "curator" && <a className="btn ghost sm" href="#/ltests">{c.give}</a>}
      </div>
      {!d.links.length ? <p className="muted small" style={{ marginBottom: 0 }}>{c.none}</p> : (
        <div className="stack" style={{ gap: 8, marginTop: 12 }}>
          {d.links.map((k) => (
            <div key={k.id} className="ct-row">
              <button type="button" className="ct-head" onClick={() => setOpen(open === k.id ? null : k.id)} aria-expanded={open === k.id}>
                <span className="grow"><b>{k.test.title}</b>
                  <span className="muted small"> · {c.done(k.done, k.students)}{k.results > k.done ? ` · ${c.guests(k.results - k.done)}` : ""}</span></span>
                {k.avg != null && <span className={`badge ${pctClass(k.avg)}`}>{c.avg(k.avg)}</span>}
              </button>
              {open === k.id && (
                <div className="ct-kids">
                  {k.by_student.map((s) => (
                    <a key={s.id} href={`#/student/${s.id}`} className="ct-kid">
                      <span>{s.name}</span>
                      <span className={`badge ${pctClass(s.percent)}`}>{s.percent == null ? "—" : `${s.percent}%`}</span>
                    </a>
                  ))}
                  <a className="link small" href={`#/ltest/${k.test.id}`}>{c.open} →</a>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function StudentLibTests({ studentId }) {
  const { t, lang } = useApp();
  const c = t.ul.ct;
  const [rows, setRows] = useState(null);
  useEffect(() => { api(`/library/tests/students/${studentId}`).then(setRows).catch(() => setRows(false)); }, [studentId]);
  if (!rows) return null;
  return (
    <div className="card">
      <p className="card-title" style={{ marginBottom: 8 }}>{c.student}</p>
      {!rows.length ? <p className="muted small" style={{ margin: 0 }}>{c.noStudent}</p> : rows.map((r, i) => (
        <div key={i} className="row between ct-kid">
          <span>{r.test.title} <span className="muted small">· {new Date(r.at).toLocaleDateString(lang === "kk" ? "kk-KZ" : "ru-RU")}</span></span>
          <span className={`badge ${pctClass(r.percent)}`}>{r.correct}/{r.total} · {r.percent}%</span>
        </div>
      ))}
    </div>
  );
}
