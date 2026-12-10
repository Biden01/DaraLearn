import { useEffect, useState } from "react";
import { api } from "../api.js";
import { Bar, Box, Icon, Ring, useApp } from "../ui.jsx";
import { monthName } from "./Plan.jsx";
import AttendanceCard from "../Attendance.jsx";
import { RankAvatar, RankCard } from "../Rank.jsx";
import { reasons } from "../staff/StudentsProgress.jsx";

const ACH_ICONS = { first_step: "star", diagnostic: "doc", perfect_test: "target", streak5: "fire", five_mastered: "book", all_mastered: "check" };

// Личный кабинет: кто я, мои успехи, цель месяца, классы и достижения. Настройки — отдельная страница.
// четверть казахстанского учебного года: сен–окт · ноя–дек · янв–мар · апр–май (летом — 1-я, к новому году)
const quarterNow = (m = new Date().getMonth()) => (m >= 8 && m <= 9 ? 1 : m >= 10 ? 2 : m <= 2 ? 3 : m <= 4 ? 4 : 1);

export default function Profile() {
  const { t, user, setUser, xp, route } = useApp();
  const student = user.role === "student";
  const staff = user.role === "teacher" || user.role === "curator";
  const [d, setD] = useState(null);
  const [goal, setGoal] = useState(null);
  const [classes, setClasses] = useState([]);
  const [att, setAtt] = useState(null);
  useEffect(() => {
    if (!student) return;
    api("/plan/attendance").then(setAtt).catch(() => {});
    api("/state/me").then(setD).catch(() => {});
    api("/plan/today").then((p) => setGoal(p.goal || null)).catch(() => {});
    api("/auth/me/classes").then(setClasses).catch(() => {});
  }, [student]);
  const pr = t.profile;
  const admin = user.role === "admin";
  async function logout() {
    if (!window.confirm(pr.logoutAsk)) return;
    await api("/auth/logout", { method: "POST" }).catch(() => {});
    setUser(null);
    window.location.hash = "";
  }
  const sub = student ? [t.grade(user.grade), ...classes.map((c) => c.name)].join(" · ") : t.roles[user.role];

  if (staff && route.page !== "profile") {
    // учителю — без баннера с логином: приветствие и три главных действия, ниже — сегодняшний день
    const h = t.ul.home;
    return (
      <>
        <div className="page-head home-head">
          <div><h1>{h.hello(user.name.split(" ")[0])}</h1><p className="subtitle">{h.sub}</p></div>
          <div className="row" style={{ flexWrap: "wrap" }}>
            <a className="btn ghost" href="#/pres"><Icon n="board" s={16} /> {h.show}</a>
            <a className="btn ghost" href="#/aitool/test"><Icon n="checkc" s={16} /> {h.test}</a>
            <a className="btn" href="#/aitool/lesson_plan"><Icon n="spark" s={16} /> {h.kmzh}</a>
          </div>
        </div>
        <TeacherPart />
      </>
    );
  }
  return (
    <>
      <div className="card" style={{ background: "linear-gradient(135deg, var(--accent) 0%, #4f8bff 100%)", color: "#fff", border: 0, marginBottom: 20, padding: 26 }}>
        <div className="row wrap" style={{ gap: 20 }}>
          {student
            ? <a href="#/settings" className="ava-edit" aria-label={t.avatar.change} title={t.avatar.change}>
              <RankAvatar name={user.name} avatar={user.avatar} rank={xp?.rank} size={76} style={{ background: "#fff", color: "var(--accent)", boxShadow: "none" }} />
            </a>
            : <RankAvatar name={user.name} size={76} style={{ background: "#fff", color: "var(--accent)", boxShadow: "none" }} />}
          <div className="grow" style={{ minWidth: 200 }}>
            <h1 style={{ margin: "0 0 4px", color: "#fff" }}>{user.name}</h1>
            <div style={{ opacity: 0.9 }}>{sub}</div>
            {(user.login || user.email || user.phone) && (
              <div className="small" style={{ opacity: 0.75, marginTop: 4 }}>{pr.login}: {user.login || user.email || user.phone}</div>
            )}
          </div>
          <a href="#/settings" className="btn ghost" style={{ background: "rgba(255,255,255,.16)", color: "#fff", borderColor: "rgba(255,255,255,.4)" }}>
            <Icon n="gear" s={16} /> {pr.settings}
          </a>
          <button className="btn ghost" onClick={logout} style={{ background: "rgba(255,255,255,.16)", color: "#fff", borderColor: "rgba(255,255,255,.4)" }}>
            <Icon n="left" s={16} /> {pr.logout}
          </button>
        </div>
      </div>
      {staff && <TeacherPart />}
      {admin && <AdminPart />}
      {!student && !staff && !admin && <p className="muted">{pr.staffSub}</p>}
      {student && d && <StudentPart d={d} goal={goal} classes={classes} att={att} xp={xp} />}
    </>
  );
}

// админу — не пустая страница: данные аккаунта и быстрые переходы в главные разделы
function AdminPart() {
  const { t, user } = useApp();
  const pr = t.profile;
  const nav = t.snav || {};
  const links = [["#/", "chart", nav.metrics], ["#/users", "user", nav.users], ["#/schools", "home", nav.schools],
    ["#/support", "help", nav.support], ["#/ladmin", "gear", t.lib.ladmin], ["#/lfeedback", "msg", t.lib.lfeedback],
    ["#/settings", "lock", pr.password]];
  const rows = [[pr.role, t.roles[user.role]], [pr.login, user.login], ["Email", user.email], [pr.phone, user.phone]].filter(([, v]) => v);
  return (
    <div className="grid g-main">
      <div className="card">
        <p className="card-title" style={{ marginBottom: 12 }}>{pr.quick}</p>
        <div className="grid g-2" style={{ gap: 10 }}>
          {links.filter(([, , l]) => l).map(([href, icon, label]) => (
            <a key={href} href={href} className="row" style={{ gap: 12, padding: "10px 12px", border: "1px solid var(--line, #e7eaf0)", borderRadius: 12, color: "inherit", textDecoration: "none" }}><Box icon={icon} size={36} /><span className="t-strong">{label}</span></a>
          ))}
        </div>
      </div>
      <div className="card">
        <p className="card-title" style={{ marginBottom: 12 }}>{pr.account}</p>
        {rows.map(([k, v]) => (
          <div key={k} className="row" style={{ justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--line, #eef0f4)" }}>
            <span className="muted small">{k}</span><span className="t-strong" style={{ textAlign: "right", wordBreak: "break-all" }}>{v}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function StudentPart({ d, goal, classes, att, xp }) {
  const { t, L, lang } = useApp();
  const pr = t.profile;
  const pp = t.progress;
  const stats = [["book", "", `${d.progress.mastered}/${d.progress.total}`, pr.stats.mastered],
    ["fire", "orange", d.activity.streak, pr.stats.streak], ["target", "", d.stats.tasks, pr.stats.tasks], ["doc", "", d.stats.tests, pr.stats.tests]];
  const got = Object.values(d.achievements).filter(Boolean).length;
  const pct = goal?.total ? Math.round((100 * goal.done) / goal.total) : 0;
  return (
    <>
      <div className="grid g-4 stats" style={{ marginBottom: 20 }}>
        {stats.map(([icon, c, v, l]) => (
          <div className="card row" key={l}><Box icon={icon} c={c} /><div><div style={{ fontSize: 22, fontWeight: 700 }}>{v}</div><div className="muted small">{l}</div></div></div>
        ))}
      </div>
      <div className="grid g-main">
        <div className="stack">
          {xp && <RankCard x={xp} />}
          <div className="card">
            <p className="card-title" style={{ marginBottom: 14 }}>{goal ? `${pr.goal}: ${monthName(goal.month, lang)}` : pr.goal}</p>
            {goal ? (
              <>
                <div className="row wrap" style={{ gap: 18, marginBottom: 14 }}>
                  <Ring p={pct} size={72} />
                  <div className="grow" style={{ minWidth: 160 }}>
                    <div className="t-strong" style={{ marginBottom: 8 }}>{t.plan.goalDone(goal.done, goal.total)}</div>
                    <Bar p={pct} />
                  </div>
                </div>
                <a href="#/plan" className="btn">{pr.toPlan} <Icon n="arrow" s={16} /></a>
              </>
            ) : <p className="muted small" style={{ margin: 0 }}>{pr.goalNone}</p>}
          </div>
          <AttendanceCard a={att} self />
          <div className="card">
            <p className="card-title" style={{ marginBottom: 8 }}>{t.me.classes}</p>
            {classes.length ? classes.map((c) => (
              <div key={c.id} className="list-item"><Box icon="home" size={36} /><div className="grow"><div className="t-strong">{c.name}</div>
                <div className="muted small">{t.me.teacher}: {c.teacher || "—"}</div></div></div>
            )) : (
              <><p className="muted small" style={{ margin: "0 0 12px" }}>{pr.noClasses}</p><a href="#/settings" className="btn sm ghost">{pr.toSettings}</a></>
            )}
          </div>
        </div>
        <div className="card" style={{ alignSelf: "start" }}>
          <div className="card-head"><p className="card-title">{pp.achievements}</p><span className="muted small">{t.of(got, 6)}</span></div>
          <div className="ach-grid">
            {Object.entries(pp.ach).map(([k, [h, desc]]) => (
              <div key={k} className="row" style={{ border: "1px solid var(--line)", borderRadius: 10, padding: 12, opacity: d.achievements[k] ? 1 : 0.45 }}>
                <Box icon={ACH_ICONS[k]} c={d.achievements[k] ? "orange" : ""} size={36} />
                <div><div className="t-strong small">{L(h)}</div><div className="muted small">{L(desc)}</div></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

// Кабинет учителя (и куратора): «что у меня сегодня» (уроки по расписанию), кому нужна помощь, сводка,
// мои классы с посещаемостью и прогрессом, время на проверку, быстрые действия.
const toMin = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
const fromMin = (x) => `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`;

function TeacherPart() {
  const { t, user } = useApp();
  const tp = t.profile.teacher;
  const isTeacher = user.role === "teacher";
  const [classes, setClasses] = useState(null);
  const [att, setAtt] = useState({});
  const [waiting, setWaiting] = useState(null);
  const [time, setTime] = useState(null);
  const [sched, setSched] = useState(null);
  const [prog, setProg] = useState(null);
  useEffect(() => {
    api("/school/classes").then(setClasses).catch(() => setClasses([]));
    api("/plan/attendance/overview").then((r) => setAtt(Object.fromEntries(r.map((x) => [x.class_id, x])))).catch(() => {});
    api("/decisions/feed").then((d) => setWaiting(d.counts?.new || 0)).catch(() => setWaiting(0));
    api("/state/progress").then(setProg).catch(() => setProg(false));
    if (isTeacher) {
      api("/analytics/time").then((r) => setTime(r.items[0] || false)).catch(() => setTime(false));
      api("/school/schedule").then(setSched).catch(() => setSched([]));
    }
  }, [isTeacher]);
  if (classes === null) return <div className="skeleton" style={{ height: 160 }} />;

  const students = classes.reduce((a, c) => a + c.students, 0);
  const ov = Object.values(att);
  const present = ov.reduce((a, x) => a + x.present, 0), total = ov.reduce((a, x) => a + x.total, 0);
  const weekMin = (sched || []).reduce((a, x) => a + x.minutes, 0);
  const hrs = Math.round((weekMin / 60) * 10) / 10;
  const stats = [["user", "purple", students, tp.stats.students], ["target", waiting ? "red" : "green", waiting ?? "…", tp.stats.waiting],
    ["checkc", "green", total ? `${present}/${total}` : "—", tp.stats.today],
    isTeacher ? ["clock", "orange", sched ? t.sched.hours(hrs) : "…", tp.stats.hours] : ["home", "", classes.length, tp.stats.classes]];

  // уроки сегодня: идёт сейчас / следующий / прошли
  const now = new Date(), today = (now.getDay() + 6) % 7, nowMin = now.getHours() * 60 + now.getMinutes();
  const todays = (sched || []).filter((x) => x.weekday === today).sort((a, b) => toMin(a.start) - toMin(b.start));
  const nextId = todays.find((x) => toMin(x.start) > nowMin)?.id; // ближайший ещё не начавшийся
  // кому нужна помощь: те же правила, что в «Анализе и прогрессе»
  const attention = prog ? prog.students.map((r) => ({ ...r, why: reasons(r, prog.today) })).filter((r) => r.why.length)
    .sort((a, b) => b.why.length - a.why.length || a.percent - b.percent) : [];
  const avgBy = {};
  (prog?.students || []).forEach((r) => { (avgBy[r.class_id] ||= []).push(r.percent); });
  const avg = (id) => (avgBy[id]?.length ? Math.round(avgBy[id].reduce((a, x) => a + x, 0) / avgBy[id].length) : null);
  const week = (iso) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`;
  const quick = [["#/feed", "target", "red", tp.feed, waiting ? tp.waitingN(waiting) : tp.feed[1]],
    ...(isTeacher ? [["#/import", "doc", "", tp.import, tp.import[1]]] : [["#/pilot", "chart", "purple", tp.pilot, tp.pilot[1]]])];

  return (
    <>
      <div className="grid g-4 stats" style={{ marginBottom: 20 }}>
        {stats.map(([icon, c, v, l]) => (
          <div className="card row" key={l}><Box icon={icon} c={c} /><div><div style={{ fontSize: 22, fontWeight: 700 }}>{v}</div><div className="muted small">{l}</div></div></div>
        ))}
      </div>
      <div className="grid g-main">
        <div className="stack">
          {isTeacher && (
            <div className="card">
              <div className="card-head"><p className="card-title">{tp.todayTitle}</p>
                <a href="#/schedule" className="tlink">{tp.toSchedule} <Icon n="chev" s={16} /></a></div>
              {sched === null ? <div className="skeleton" style={{ height: 60 }} /> : todays.length ? (
                <ol className="tc-today">
                  {todays.map((x) => {
                    const end = toMin(x.start) + x.minutes;
                    const st = toMin(x.start) <= nowMin && nowMin < end ? "live" : end <= nowMin ? "past" : x.id === nextId ? "soon" : "";
                    return (
                      <li key={x.id} className={st}>
                        <span className="tc-dot" aria-hidden="true" />
                        <span className="tc-time">{x.start}–{fromMin(end)}</span>
                        <span className="grow"><b>{x.class_name}</b>{x.room && <span className="muted small"> · {t.sched.roomShort(x.room)}</span>}</span>
                        {st === "live" && <span className="pill tc-live">{tp.now}</span>}
                        {st === "soon" && <span className="pill todo">{tp.next}</span>}
                        <span className="tc-mats">
                          <a className="tlink small" href={`#/kmzh?subject=${x.subject || "math"}&grade=${x.grade}&quarter=${quarterNow()}`}>{t.ul.ct.kmzh}</a>
                          <a className="tlink small" href={`#/library?subject=${x.subject || "math"}&grade=${x.grade}`}>{t.ul.ct.lib}</a>
                          <a className="tlink small" href="#/pres">{t.ul.ct.show}</a>
                        </span>
                        <a className="btn sm ghost" href={`#/class/${x.class_id}`}>{tp.open}</a>
                      </li>
                    );
                  })}
                </ol>
              ) : <p className="muted small" style={{ margin: 0 }}>{sched.length ? tp.todayNone : tp.schedEmpty}</p>}
            </div>
          )}
          <div className="card">
            <div className="card-head"><p className="card-title">{tp.classes}</p>{classes.length > 0 && <a href="#/classes" className="tlink">{tp.allClasses} <Icon n="chev" s={16} /></a>}</div>
            {classes.length ? classes.map((c) => {
              const a = att[c.id], p = avg(c.id);
              return (
                <div key={c.id} className="list-item tc-class">
                  <Box icon="home" size={40} />
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="t-strong">{c.name}</div>
                    <div className="muted small">{[c.grade ? tp.grade(c.grade) : null, c.subject, tp.students(c.students)].filter(Boolean).join(" · ")}</div>
                    {a && a.total > 0 && (
                      <div className="tc-att">
                        <span className="muted small">{tp.today(a.present, a.total)}</span>
                        <Bar p={(100 * a.present) / a.total} />
                        {a.rate != null && <span className="muted small">{tp.rate}: {Math.round(a.rate * 100)}%</span>}
                      </div>
                    )}
                    {p != null && <div className="muted small" style={{ marginTop: 4 }}>{tp.progressAvg}: <b className="tc-num">{p}%</b></div>}
                    {isTeacher && c.code && <div className="muted small" style={{ marginTop: 4 }}>{tp.code}: <b className="tc-code">{c.code}</b></div>}
                  </div>
                  <a className="btn sm ghost" href={`#/class/${c.id}`}>{tp.open}</a>
                </div>
              );
            }) : (
              <><p className="muted small" style={{ margin: "0 0 12px" }}>{tp.noClasses}</p>{isTeacher && <a href="#/settings" className="btn sm">{tp.toClasses}</a>}</>
            )}
          </div>
        </div>
        <div className="stack">
          <div className="card">
            <div className="card-head"><p className="card-title">{tp.attention}</p>
              {isTeacher && <a href="#/analytics" className="tlink">{tp.toAnalytics} <Icon n="chev" s={16} /></a>}</div>
            {prog === null ? <div className="skeleton" style={{ height: 60 }} /> : attention.length ? attention.slice(0, 5).map((r) => (
              <a key={`${r.id}-${r.class_id}`} href={`#/student/${r.id}`} className="list-item tc-quick tc-att-row">
                <div className="avatar tc-av" aria-hidden="true">{(r.name || "?")[0]}</div>
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="t-strong">{r.name} <span className="muted small">· {r.class_name}</span></div>
                  <div className="small tc-why">{r.why.map((k) => t.prog.why[k]).join(" · ")}</div>
                </div>
                <Icon n="chev" s={18} />
              </a>
            )) : <p className="muted small tc-ok"><Icon n="checkc" s={18} /> {tp.attentionNone}</p>}
            {attention.length > 5 && <p className="muted small" style={{ margin: "8px 0 0" }}>{tp.attentionMore(attention.length - 5)}</p>}
          </div>
          {isTeacher && (
            <div className="card">
              <p className="card-title" style={{ marginBottom: 10 }}>{tp.time}</p>
              {time === null ? <div className="skeleton" style={{ height: 20 }} />
                : <p className="muted small" style={{ margin: "0 0 14px" }}>{time ? tp.timeLast(time.total, week(time.week)) : tp.timeNone}</p>}
              <a href="#/time" className="btn sm ghost"><Icon n="clock" s={16} /> {tp.timeGo}</a>
            </div>
          )}
          <div className="card">
            <p className="card-title" style={{ marginBottom: 6 }}>{tp.quick}</p>
            {quick.map(([href, icon, c, [title], sub]) => (
              <a key={href} href={href} className="list-item tc-quick">
                <Box icon={icon} c={c} size={36} />
                <div className="grow"><div className="t-strong">{title}</div><div className="muted small">{sub}</div></div>
                <Icon n="chev" s={18} />
              </a>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
