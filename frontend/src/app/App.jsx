import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "./api.js";
import { STRINGS } from "./i18n.js";
import { BRAND, LOGO, logoFallback } from "./brand.js";
import { Ctx, Icon, fox, pick, useApp } from "./ui.jsx";
import { dateKk } from "./kk.js";
import { actionHref } from "./pages/actions.js";
import Auth from "./pages/Auth.jsx";
import Legal from "./pages/Legal.jsx";
import Home from "./pages/Home.jsx";
import Achievements from "./pages/Achievements.jsx";
import { RankAvatar, RankUp } from "./Rank.jsx";
import { AvatarAsk } from "./Avatars.jsx";
import Plan from "./pages/Plan.jsx";
import Subjects from "./pages/Subjects.jsx";
import Courses from "./pages/Courses.jsx";
import Lesson from "./pages/Lesson.jsx";
import Profile from "./pages/Profile.jsx";
import Diagnostics from "./pages/Diagnostics.jsx";
import Gaps from "./pages/Gaps.jsx";
import Tutor from "./pages/Tutor.jsx";
import Quiz from "./pages/Quiz.jsx";
import TestRun from "./pages/TestRun.jsx";
import Result from "./pages/Result.jsx";
import Progress from "./pages/Progress.jsx";
import Calendar from "./pages/Calendar.jsx";
import Settings from "./pages/Settings.jsx";
import Help from "./pages/Help.jsx";
import Classes from "./staff/Classes.jsx";
import ClassMap from "./staff/ClassMap.jsx";
import StudentCard from "./staff/StudentCard.jsx";
import Feed from "./staff/Feed.jsx";
import ImportResults from "./staff/ImportResults.jsx";
import Cases from "./staff/Cases.jsx";
import Metrics from "./staff/Metrics.jsx";
import Pilot from "./staff/Pilot.jsx";
import Schools from "./staff/Schools.jsx";
import Users from "./staff/Users.jsx";
import Content from "./staff/Content.jsx";
import LessonEdit from "./staff/LessonEdit.jsx";
import { Leads, Support, Audit } from "./staff/Lists.jsx";
import DevBoard from "./staff/DevBoard.jsx";
import Docs from "./staff/Docs.jsx";
import HowItWorks from "./staff/HowItWorks.jsx";
import TeacherTime from "./staff/TeacherTime.jsx";
import ClassAssist from "./staff/ClassAssist.jsx";
import ClassLive from "./staff/ClassLive.jsx";
import Schedule from "./staff/Schedule.jsx";
import StudentsProgress from "./staff/StudentsProgress.jsx";
import StudentsTable from "./staff/StudentsTable.jsx";
import { useActivityPing } from "./activity.js";
import ForcePassword from "./pages/ForcePassword.jsx";
import ParentHome from "./parent/ParentHome.jsx";
import ParentChild from "./parent/ParentChild.jsx";
import Library from "./library/Library.jsx";
import Material from "./library/Material.jsx";
import Billing, { CreditsChip, PaywallModal } from "./library/Billing.jsx";
import AiHub, { AiChat, AiMaterial, AiTool, TOOL_HOME } from "./library/Ai.jsx";
import Presentations, { SlideEditor, Slides } from "./library/Present.jsx";
import Kmzh, { KmzhPlan } from "./library/Kmzh.jsx";
import LibAdmin from "./library/Admin.jsx";
import Benefits from "./library/Benefits.jsx";
import News, { useNewsUnread } from "./News.jsx";
import Guide from "./Guide.jsx";
import FeedbackPrompt, { FeedbackAdmin, FeedbackLink, useFeedbackNew } from "./library/Feedback.jsx";
import LibTests, { LibTest, LibTestEdit } from "./library/LibTests.jsx";
import "@fontsource-variable/onest";
import "@fontsource-variable/inter";
import "./app.css";

// «Жаңалықтар» — самый верхний пункт меню у всех ролей (новости и новые функции, бейдж непрочитанных)
const NEWS_NAV = ["news", "news", "news"];
// под ним у учителя/куратора/админа — видеоуроки «Как пользоваться DaraUstaz»
const GUIDE_NAV = ["guide", "guide", "play"];
const NAV_BOTTOM = [["profile", "profile", "user"], ["settings", "settings", "gear"], ["help", "help", "help"]];
const COMMON = { news: News, profile: Profile, settings: Settings, help: Help, lesson: Lesson, legal: Legal };
// без входа открыты каталог DaraUstaz (превью материалов) и правовые документы — остальное ведёт на вход
const GUEST = { library: Library, material: Material, legal: Legal };
const STAFF_VIEW = { class: ClassMap, student: StudentCard, assist: ClassAssist, live: ClassLive };
// библиотека DaraUstaz внутри кабинета (учитель, куратор, админ)
const LIB_PAGES = { library: Library, material: Material, billing: Billing, u: OldSection,
  ai: AiHub, aitool: AiTool, aimat: AiMaterial, aichat: AiChat, pres: Presentations, slides: Slides, slidedit: SlideEditor,
  kmzh: Kmzh, kmzhp: KmzhPlan, ltests: LibTests, ltest: LibTest, ltestedit: LibTestEdit, ladmin: LibAdmin, lfeedback: FeedbackAdmin, daraustaz: Benefits, guide: Guide };
// меню и страницы по ролям
const ROLES = {
  student: {
    nav: [["", "home", "home"], ["plan", "plan", "plan"], ["calendar", "calendar", "cal"],
      ["subjects", "subjects", "book"], ["courses", "courses", "case"], ["tutor", "tutor", "dara"],
      ["diagnostics", "diagnostics", "docchk"], ["quiz", "quiz", "checkc"], ["gaps", "gaps", "gaps"],
      ["progress", "progress", "trend"], ["results", "results", "trophy"]],
    // меню группами (заголовок группы — t.navGroups) и нижний таб-бар на телефоне
    groups: [[null, ["", "plan", "calendar"]], ["learn", ["subjects", "courses", "quiz", "tutor"]],
      ["check", ["diagnostics", "gaps"]], ["analyze", ["progress", "results"]]],
    tabs: ["", "plan", "subjects", "tutor"],
    pages: { "": Home, plan: Plan, subjects: Subjects, courses: Courses, diagnostics: Diagnostics, gaps: Gaps, tutor: Tutor,
      quiz: Quiz, result: Result, progress: Progress, results: Achievements, calendar: Calendar },
  },
  teacher: {
    // главная учителя — кабинет («что у меня сегодня»), классы — отдельным пунктом
    nav: [["", "home", "home"], ["classes", "classes", "board"], ["feed", "feed", "target"], ["schedule", "schedule", "sched"], ["import", "import", "doc"],
      ["time", "time", "clock"], ["calendar", "calendar", "cal"], ["analytics", "analytics", "trend"], ["table", "table", "chart"]],
    // меню по задачам учителя: сегодня → подготовка к уроку → классы и успеваемость → данные
    groups: [[null, ["", "schedule", "calendar"]], ["prep", ["daraustaz", "ai", "library", "kmzh", "ltests", "pres"]],
      ["classes", ["classes", "feed", "analytics", "table"]], ["data", ["import", "time"]]],
    pages: { "": Profile, classes: Classes, feed: Feed, schedule: Schedule, import: ImportResults, time: TeacherTime, calendar: Calendar,
      analytics: StudentsProgress, table: StudentsTable, ...STAFF_VIEW, ...LIB_PAGES },
  },
  curator: {
    nav: [["", "cases", "target"], ["classes", "classes", "home"], ["table", "table", "board"], ["feed", "feed", "clip"], ["pilot", "pilot", "chart"]],
    groups: [[null, ["", "classes", "table"]], ["monitor", ["feed", "pilot"]], ["prep", ["daraustaz", "ai", "library", "kmzh", "ltests", "pres"]]],
    pages: { "": Cases, classes: Classes, table: StudentsTable, feed: Feed, pilot: Pilot, ...STAFF_VIEW, ...LIB_PAGES },
  },
  admin: {
    nav: [["", "metrics", "chart"], ["how", "how", "spark"], ["schools", "schools", "home"], ["users", "users", "user"], ["classes", "classes", "case"],
      ["content", "content", "book"], ["leads", "leads", "doc"], ["support", "support", "help"],
      ["audit", "audit", "clip"], ["dev", "dev", "board"], ["docs", "docs", "bulb"]],
    groups: [[null, ["", "how"]], ["manage", ["schools", "users", "classes"]], ["learn", ["content"]], ["contact", ["leads", "support"]],
      ["system", ["audit", "dev", "docs"]], ["ustaz", ["ladmin", "lfeedback", "library", "ai", "pres"]]],
    pages: { "": Metrics, how: HowItWorks, schools: Schools, users: Users, classes: Classes, content: Content, edit: LessonEdit, leads: Leads,
      support: Support, audit: Audit, dev: DevBoard, docs: Docs, feed: Feed, import: ImportResults, ...STAFF_VIEW, ...LIB_PAGES },
  },
  parent: {
    nav: [["", "children", "home"]],
    pages: { "": ParentHome, child: ParentChild },
  },
};
// пункты DaraUstaz в меню: [страница, подпись (t.lib), иконка] — встраиваются в группы ролей
const LIB_NAV = [["library", "catalog", "book"], ["kmzh", "plans", "doc"], ["ltests", "tests", "checkc"],
  ["ai", "ai", "spark"], ["pres", "show", "board"], ["ladmin", "ladmin", "gear"], ["lfeedback", "lfeedback", "msg"], ["daraustaz", "benefits", "bulb"]];
// подписка — внизу, рядом с профилем (как у Google Classroom/SchoolAI: оплата не среди рабочих разделов)
const LIB_BOTTOM = ["billing", "billing", "star"];

// старые закладки #/u/<раздел> (раздел прежней библиотеки во фрейме) → новые страницы
const OLD = { plans: "#/kmzh", tests: "#/ltests", ai: "#/ai", show: "#/pres" };
function OldSection() {
  const { route } = useApp();
  useEffect(() => { window.location.replace(OLD[route.param] || "#/ai"); }, [route.param]);
  return null;
}
const LIBRARY_ROLES = ["teacher", "curator", "admin"];
const ACTIVE = { lesson: "courses", result: "quiz", class: "classes", student: "classes", assist: "classes", live: "classes", edit: "content", child: "", material: "library",
  aitool: "ai", aimat: "ai", aichat: "ai", slides: "pres", slidedit: "pres", kmzhp: "kmzh", ltest: "ltests", ltestedit: "ltests" };

const VIEW_ROLES = ["student", "teacher", "curator", "parent"];

// Выбор роли для просмотра (у админа в шапке и на плашке режима просмотра)
function ViewAsPick({ label }) {
  const { t, viewAs, user } = useApp();
  return (
    <select className="viewas-pick" aria-label={t.viewAs.label} value=""
      onChange={(e) => e.target.value && viewAs({ role: e.target.value })}>
      <option value="">{label || t.viewAs.pick}</option>
      {VIEW_ROLES.filter((r) => r !== user.role || !user.impersonator).map((r) => <option key={r} value={r}>{t.roles[r]}</option>)}
    </select>
  );
}

// Плашка режима просмотра: кого видит админ, смена роли и возврат
function ViewAsBar() {
  const { t, user, viewAs } = useApp();
  return (
    <div className="viewas-bar" role="status">
      <Icon n="user" s={18} />
      <span className="grow"><b>{t.viewAs.banner(user.name, t.roles[user.role])}</b>
        <span className="viewas-hint"> · {t.viewAs.hint}</span></span>
      <ViewAsPick label={t.viewAs.switchRole} />
      <button className="btn sm" onClick={() => viewAs(null)}>{t.viewAs.back}</button>
    </div>
  );
}

// «Установить приложение» (PWA): видна, только когда браузер разрешил установку (Chrome/Edge/Android).
function InstallLink({ collapsed, label }) {
  const [ready, setReady] = useState(() => !!window.__dlInstall);
  useEffect(() => {
    const on = () => setReady(!!window.__dlInstall);
    window.addEventListener("dl:installable", on);
    return () => window.removeEventListener("dl:installable", on);
  }, []);
  if (!ready) return null;
  const install = async (e) => {
    e.preventDefault();
    const p = window.__dlInstall;
    if (!p) return;
    p.prompt();
    try { await p.userChoice; } catch { /* */ }
    window.__dlInstall = null; // событие одноразовое
    setReady(false);
  };
  return (
    <a href="#" onClick={install} title={collapsed ? label : undefined}>
      <i className="nav-ico"><Icon n="download" /></i><span>{label}</span>
    </a>
  );
}

function parseHash() {
  const h = window.location.hash.replace(/^#\/?/, "");
  const [path, query = ""] = h.split("?");
  const [page = "", ...rest] = path.split("/");
  return { page, param: rest.join("/"), query: new URLSearchParams(query) };
}

function storedCollapsed() {
  try { return localStorage.getItem("dl_nav") === "min"; } catch { return false; }
}

function storedLang() {
  try { const l = localStorage.getItem("dl_lang"); if (l === "kk" || l === "ru") return l; } catch { /* */ }
  return "kk"; // по умолчанию казахский; русский — только если пользователь сам выбрал РУС
}

// Гость: каталог и документы в простой оболочке без меню; «Войти» возвращает на ту же страницу после входа.
function GuestShell({ Page }) {
  const { t, lang, setLang, route } = useApp();
  const g = t.ul.guest;
  const back = () => { try { sessionStorage.setItem("dl_back", window.location.hash); } catch { /* */ } };
  return (
    <div className="guest">
      <header className="guest-top">
        <a href="/" className="brand"><img src={LOGO} onError={logoFallback} alt="" /> <span>{BRAND}</span></a>
        <nav className="guest-links">
          <a href="#/library" className={route.page !== "legal" ? "on" : ""}>{t.lib.catalog}</a>
        </nav>
        <div className="row guest-actions">
          <div className="lang" role="group">
            {["kk", "ru"].map((l) => <button type="button" key={l} aria-pressed={lang === l} onClick={() => setLang(l)}>{l === "kk" ? "ҚАЗ" : "РУС"}</button>)}
          </div>
          <a className="btn ghost sm" href="#login" onClick={back}>{g.login}</a>
          <a className="btn sm" href="#register" onClick={back}>{g.register}</a>
        </div>
      </header>
      <main className="main guest-main" id="app" onClickCapture={(e) => { if (e.target.closest?.("a[href='#login'],a[href='#register']")) back(); }}>
        <Page key={route.page + route.param} />
      </main>
      <footer className="guest-foot small muted">
        <span>© {BRAND}</span>
        {["terms", "offer", "privacy", "consent"].map((k) => <a key={k} href={`#/legal/${k}`}>{t.ul.legal.docs[k]}</a>)}
      </footer>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(undefined); // undefined — загрузка, null — не вошёл
  const [lang, setLangState] = useState(storedLang);
  const [route, setRoute] = useState(parseHash);
  const [toastMsg, setToastMsg] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(storedCollapsed);
  const [alerts, setAlerts] = useState([]);
  const [xp, setXp] = useState(null);
  const [planLeft, setPlanLeft] = useState(0); // сколько минут плана на сегодня осталось — бейдж в меню
  const [moreOpen, setMoreOpen] = useState(false);
  const toastTimer = useRef();
  const t = STRINGS[lang];

  const toast = useCallback((msg) => {
    setToastMsg(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(""), typeof msg === "string" && msg.length > 80 ? 8000 : 2600);
  }, []);

  const setLang = useCallback((l) => {
    setLangState(l);
    try { localStorage.setItem("dl_lang", l); } catch { /* */ }
    setUser((u) => {
      if (u) api("/auth/me", { method: "PATCH", body: { lang: l } }).catch(() => {});
      return u ? { ...u, lang: l } : u;
    });
  }, []);

  useEffect(() => {
    api("/auth/me").then((u) => { setUser(u); setLangState(u.lang); }).catch(() => setUser(null));
    const onHash = () => { setRoute(parseHash()); setMenuOpen(false); setMoreOpen(false); window.scrollTo(0, 0); };
    const onUnauth = () => setUser(null);
    // 403: если сессия сменилась (вход в другой аккаунт в соседней вкладке) — переключаемся на него и объясняем
    const onForbidden = () => api("/auth/me").then((u) => setUser((prev) => {
      if (!prev || (prev.id === u.id && prev.role === u.role)) return prev;
      const tt = STRINGS[u.lang] || STRINGS.ru;
      setTimeout(() => toast(tt.sessionSwitched(u.name, tt.roles[u.role] || u.role)), 0);
      window.location.hash = "#/";
      return u;
    })).catch(() => {});
    window.addEventListener("hashchange", onHash);
    window.addEventListener("dl:unauthorized", onUnauth);
    window.addEventListener("dl:forbidden", onForbidden);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("dl:unauthorized", onUnauth);
      window.removeEventListener("dl:forbidden", onForbidden);
    };
  }, []);

  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  // оформление кабинета (шрифт, фон, меню группами, таб-бар) — общее для всех ролей; класс «stu» исторический
  const inApp = !!user && !user.must_change_password;
  useEffect(() => {
    document.body.classList.toggle("stu", inApp);
    return () => document.body.classList.remove("stu");
  }, [inApp]);

  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e) => { if (e.key === "Escape") setMoreOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [moreOpen]);

  // важные рекомендации — уведомления колокольчика и счётчик «Олқылықтарым»; остаток плана — бейдж «Бүгінгі жоспар»
  useEffect(() => {
    if (user?.role !== "student") return;
    api("/decisions/me").then((d) => setAlerts(d.recommendations.filter((r) => r.priority >= 2))).catch(() => {});
    api("/plan/today").then((p) => setPlanLeft(p.items.length ? Math.max(0, p.total_minutes - p.done_minutes) : 0)).catch(() => {});
    api("/xp/me").then(setXp).catch(() => {}); // опыт и ранг: рамка аватарки и поздравление с новым рангом
  }, [user, route.page]);

  // отметить уведомления прочитанными: сразу в интерфейсе, затем на сервере
  const markSeen = useCallback((ids) => {
    if (!ids.length) return;
    setAlerts((a) => a.map((r) => (ids.includes(r.id) ? { ...r, seen: true } : r)));
    api("/decisions/me/seen", { method: "POST", body: { ids } }).catch(() => {});
  }, []);

  // «Смотреть как»: админ открывает кабинет роли или конкретного человека; stop — обратно в админку
  const viewAs = useCallback(async (body) => {
    try {
      const u = await api(body ? "/auth/view-as" : "/auth/view-as/stop", { method: "POST", body: body || {} });
      setAlerts([]); setXp(null); setPlanLeft(0);
      setUser(u);
      window.location.hash = "#/";
    } catch (e) {
      toast(e.code === "no_user_with_role" ? t.viewAs.noUser : t.error);
    }
  }, [t, toast]);

  const ctx = useMemo(() => ({
    t, lang, setLang, user, setUser, toast, route, alerts, xp, viewAs,
    L: (v) => pick(v, lang),
    go: (hash) => { window.location.hash = hash; },
    startTest: async (body) => {
      try {
        const a = await api("/verification/attempts", { method: "POST", body });
        window.location.hash = `#/test/${a.id}`;
      } catch (e) {
        if (e.status === 429 && e.code?.startsWith("retake_cooldown:")) {
          const at = new Date(e.code.slice("retake_cooldown:".length));
          const when = `${at.toLocaleDateString(lang === "kk" ? "kk-KZ" : "ru-RU", { day: "2-digit", month: "2-digit" })} ${at.toLocaleTimeString(lang === "kk" ? "kk-KZ" : "ru-RU", { hour: "2-digit", minute: "2-digit" })}`;
          toast(t.trust.cooldown(when));
        } else if (["insufficient_questions", "insufficient_fresh_questions"].includes(e.code)) {
          const n = e.data?.available || 0;
          toast(lang === "kk" ? `Қазір ${n} сұрақ қолжетімді. Басқа тақырып қосыңыз немесе жаттығуды таңдаңыз.`
            : `Сейчас доступно ${n} вопросов. Добавьте тему или выберите практику.`);
        } else if (e.code === "independent_check_in_progress") {
          toast(lang === "kk" ? "Алдымен басталған тексеруді аяқтаңыз." : "Сначала завершите начатую проверку.");
        } else toast(t.error);
      }
    },
  }), [t, lang, setLang, user, toast, route, alerts, xp, viewAs]);

  // на телефоне бургер открывает выезжающее меню, на компьютере сворачивает его до иконок
  const onMenu = () => {
    if (window.matchMedia("(max-width: 900px)").matches) return setMenuOpen(true);
    setCollapsed((c) => {
      try { localStorage.setItem("dl_nav", c ? "full" : "min"); } catch { /* */ }
      return !c;
    });
  };

  // новые пікірлер — бейдж у пункта «Пікірлер» (админ и модераторы библиотеки)
  const newsNew = useNewsUnread(!!user && !user.must_change_password, route.page);
  const fbNew = useFeedbackNew(!!user && !user.must_change_password && (user.role === "admin" || !!user.library_admin), route.page);

  useActivityPing(!!user && user.role === "student" && !user.must_change_password && !user.impersonator); // просмотр админом — не время ученика

  if (user === undefined) return <div className="loading">…</div>;

  let body;
  if (!user && GUEST[route.page]) body = <GuestShell Page={GUEST[route.page]} />;
  else if (!user) body = <Auth />;
  else if (user.must_change_password) body = <ForcePassword />;
  else if (route.page === "test") body = <TestRun key={route.param} id={route.param} />;
  else {
    const role = ROLES[user.role] || ROLES.student;
    const pages = { ...COMMON, ...role.pages };
    const Page = pages[route.page] || pages[""];
    // вложенные страницы подсвечивают родительский пункт; если его нет в меню роли — главный
    const mapped = (route.page === "aitool" && TOOL_HOME[route.param]) || (ACTIVE[route.page] ?? route.page);
    // страницы библиотеки подсвечивают свой пункт в разделе «Кітапхана», а не «Главную»
    const active = [NEWS_NAV, ...role.nav, ...NAV_BOTTOM].some(([k]) => k === mapped) || LIB_PAGES[mapped] ? mapped : "";
    const NAV = role.nav;
    const libAdmin = user.role === "admin" || user.library_admin;
    const byKey = Object.fromEntries([NEWS_NAV, ...NAV, ...LIB_NAV, LIB_BOTTOM].map((x) => [x[0], x]));
    const bottom = LIBRARY_ROLES.includes(user.role) ? [NAV_BOTTOM[0], LIB_BOTTOM, ...NAV_BOTTOM.slice(1)] : NAV_BOTTOM;
    const badges = { plan: planLeft > 0 ? t.min(planLeft) : null, gaps: alerts.length || null, lfeedback: fbNew || null, news: newsNew || null };
    const name = (label) => t.nav[label] ?? t.snav[label] ?? t.lib[label] ?? t[label]?.nav;
    const link = ([k, label, icon]) => (
      <a key={k} href={`#/${k}`} className={active === k ? "active" : ""} aria-current={active === k ? "page" : undefined}
        title={collapsed ? name(label) : undefined}>
        <i className={icon === "dara" ? "nav-ico plain" : "nav-ico"}><Icon n={icon} /></i><span>{name(label)}</span>
        {badges[k] && <em className="nav-badge">{badges[k]}</em>}
      </a>
    );
    // меню группами (у всех ролей); роль без groups — списком
    const newsTop = (
      <div className="nav-group nav-news" key="news" role="group">
        {link(NEWS_NAV)}{LIBRARY_ROLES.includes(user.role) && link(GUIDE_NAV)}
      </div>
    );
    const navMain = role.groups
      ? role.groups.map(([g, keys]) => (
        <div className="nav-group" key={g || "top"} role="group" aria-label={g ? t.navGroups[g] : undefined}>
          {g && <div className="nav-group-title" aria-hidden="true">{t.navGroups[g]}</div>}
          {keys.filter((k) => byKey[k] && (!["ladmin", "lfeedback"].includes(k) || libAdmin)).map((k) => link(byKey[k]))}
        </div>
      ))
      : NAV.map(link);
    // модератор DaraUstaz без роли админа — пункт админки отдельной группой
    const library = libAdmin && user.role !== "admin" && (
      <div className="nav-group" key="ustaz" role="group">{link(byKey.ladmin)}{link(byKey.lfeedback)}</div>
    );
    const tabs = role.tabs;
    const canFeedback = ["teacher", "curator"].includes(user.role);
    const moreActive = tabs && !tabs.includes(active);
    body = (
      <div className={`${menuOpen ? "menu-open" : ""} ${collapsed ? "nav-min" : ""} ${user.impersonator ? "viewing-as" : ""}`}>
        {user.impersonator && <ViewAsBar />}
        <aside className="sidebar" style={menuOpen ? { transform: "none" } : undefined}>
          <a href="#/" className="brand"><img src={LOGO} onError={logoFallback} alt="" /> <span>{BRAND}</span></a>
          <nav className="nav" aria-label={t.menu}>{newsTop}{navMain}{library}</nav>
          <nav className="nav nav-bottom">
            {user.role === "admin" && (
              <label className="viewas-side"><span>{t.viewAs.label}</span><ViewAsPick /></label>
            )}
            {bottom.map(link)}
            {canFeedback && <FeedbackLink collapsed={collapsed} />}
            <InstallLink collapsed={collapsed} label={t.install} />
          </nav>
        </aside>
        {menuOpen && <div className="overlay" style={{ display: "block", position: "fixed", inset: 0, background: "rgba(17,19,41,.3)", zIndex: 25 }} onClick={() => setMenuOpen(false)} />}
        <Header alerts={alerts} onSeen={markSeen} onMenu={onMenu} collapsed={collapsed} />
        <main className="main" id="app"><Page key={route.page + route.param} /></main>
        {user.role === "student" && <RankUp x={xp} />}
        <AvatarAsk />
        {LIBRARY_ROLES.includes(user.role) && <PaywallModal />}
        {LIBRARY_ROLES.includes(user.role) && <FeedbackPrompt />}
        {tabs && (
          <nav className="tabbar" aria-label={t.menu}>
            {tabs.map((k) => (
              <a key={k} href={`#/${k}`} className={active === k ? "active" : ""} aria-current={active === k ? "page" : undefined}>
                <Icon n={byKey[k][2]} s={22} /><span>{t.tabs[k]}</span>
              </a>
            ))}
            <button className={moreActive || moreOpen ? "active" : ""} aria-expanded={moreOpen} aria-haspopup="dialog"
              onClick={() => setMoreOpen((o) => !o)}>
              <Icon n="menu" s={22} /><span>{t.tabs.more}</span>
            </button>
          </nav>
        )}
        {tabs && moreOpen && (
          <div className="sheet-wrap" onClick={() => setMoreOpen(false)}>
            <div className="sheet nav" role="dialog" aria-label={t.tabs.more} onClick={(e) => e.stopPropagation()}>
              {newsTop}
              {role.groups.map(([g, keys]) => {
                const rest = keys.filter((k) => !tabs.includes(k));
                return rest.length ? (
                  <div className="nav-group" key={g || "top"}>
                    {g && <div className="nav-group-title">{t.navGroups[g]}</div>}
                    {rest.map((k) => link(byKey[k]))}
                  </div>
                ) : null;
              })}
              <div className="nav-group sheet-bottom">
                {bottom.map(link)}
                {canFeedback && <FeedbackLink />}
                <InstallLink label={t.install} />
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <Ctx.Provider value={ctx}>
      {body}
      <div className={`toast ${toastMsg ? "show" : ""}`} role="status">{fox(toastMsg)}</div>
    </Ctx.Provider>
  );
}

// Колокольчик: счётчик непрочитанных и панель уведомлений (вкладки, группы по дням, «прочитать все»).
const NOTIF_ICON = { diagnostic: "clip", prereq: "gaps", lesson: "book", tutor: "bot", practice: "target",
  teacher: "user", verify: "checkc", group: "user", done: "checkc" };

function relTime(iso, lang) {
  const d = Date.parse(iso);
  if (!d) return "";
  const loc = "ru-RU";
  const min = Math.round((Date.now() - d) / 60000);
  if (lang === "kk") { // браузеры часто не знают казахского — свои строки
    if (min < 1) return "қазір";
    if (min < 60) return `${min} мин бұрын`;
    if (min < 1440) return `${Math.round(min / 60)} сағ бұрын`;
    if (min < 2880) return "кеше";
    if (min < 7 * 1440) return `${Math.round(min / 1440)} күн бұрын`;
    return dateKk(new Date(d), { day: "numeric", month: "short" });
  }
  try {
    const rtf = new Intl.RelativeTimeFormat(loc, { numeric: "auto", style: "short" });
    if (min < 1) return rtf.format(0, "minute");
    if (min < 60) return rtf.format(-min, "minute");
    if (min < 24 * 60) return rtf.format(-Math.round(min / 60), "hour");
    if (min < 7 * 24 * 60) return rtf.format(-Math.round(min / 1440), "day");
  } catch { /* старый браузер — покажем дату */ }
  return new Date(d).toLocaleDateString(loc, { day: "numeric", month: "short" });
}

function dayGroup(iso) {
  const d = new Date(Date.parse(iso) || 0), now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (d.getTime() >= start) return "today";
  if (d.getTime() >= start - 86400000) return "yesterday";
  return "earlier";
}

function Bell({ alerts, onSeen }) {
  const { t, L, lang } = useApp();
  const nt = t.notif;
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("unread");
  const [openId, setOpenId] = useState(null);
  const [kept, setKept] = useState([]); // непрочитанные на момент открытия: не исчезают из вкладки, пока панель открыта
  const box = useRef();
  const unread = alerts.filter((r) => !r.seen);
  const n = unread.length;
  useEffect(() => {
    if (!open) { setOpenId(null); return; }
    setKept(unread.map((r) => r.id));
    setTab(n > 0 ? "unread" : "all"); // открываем на непрочитанных, если они есть
    const onDown = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    const onHash = () => setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("hashchange", onHash);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("hashchange", onHash);
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // свежие сверху; внутри одного времени — важные первыми
  const list = useMemo(() => (tab === "unread" ? alerts.filter((r) => !r.seen || kept.includes(r.id)) : alerts).slice().sort((a, b) =>
    ((Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0)) || (b.priority - a.priority)), [alerts, tab, kept]);
  const groups = ["today", "yesterday", "earlier"]
    .map((g) => [g, list.filter((r) => dayGroup(r.created_at) === g)]).filter(([, rs]) => rs.length);

  const toggle = (r) => {
    const id = r.id;
    setOpenId(openId === id ? null : id);
    if (!r.seen && id != null) onSeen([id]);
  };
  const badge = n > 9 ? "9+" : String(n);

  return (
    <div className="bell-wrap" ref={box}>
      <button className="bell" aria-label={n ? nt.unreadLabel(n) : nt.title} aria-expanded={open} aria-haspopup="dialog"
        onClick={() => setOpen((o) => !o)}>
        <Icon n="bell" s={22} />{n > 0 && <span className="bell-count" aria-hidden="true">{badge}</span>}
      </button>
      {open && (
        <div className="bell-pop" role="dialog" aria-label={nt.title}>
          <div className="bell-head">
            <h2>{nt.title}</h2>
            {n > 0 && (
              <button className="bell-readall" onClick={() => onSeen(unread.map((r) => r.id).filter((x) => x != null))}>
                <Icon n="checks" s={16} />{nt.markAll}
              </button>
            )}
          </div>
          <div className="bell-tabs" role="tablist">
            {[["unread", nt.tabUnread, n], ["all", nt.tabAll, alerts.length]].map(([k, label, c]) => (
              <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""}
                onClick={() => { setTab(k); setOpenId(null); }}>{label}{c > 0 && <span className="bell-tab-n">{c}</span>}</button>
            ))}
          </div>
          <div className="bell-list" role="tabpanel">
            {groups.length ? groups.map(([g, rs]) => (
              <section key={g} aria-label={nt.groups[g]}>
                <div className="bell-group">{nt.groups[g]}</div>
                {rs.map((r) => {
                  const id = r.id ?? `${r.lesson}:${r.action}`, isOpen = openId === r.id;
                  const action = t.actions[r.action]?.[0] || r.action;
                  const teacher = ["accepted", "changed"].includes(r.status);
                  return (
                    <div className={`bell-item ${r.seen ? "" : "unread"} ${isOpen ? "open" : ""}`} key={id}>
                      <button className="bell-row" aria-expanded={isOpen} onClick={() => toggle(r)}>
                        <span className={`bell-ico p${r.priority}`} aria-hidden="true"><Icon n={NOTIF_ICON[r.action] || "bell"} s={18} /></span>
                        <span className="bell-main">
                          <span className="bell-title">{fox(action)}</span>
                          <span className="bell-text">{L(r.title)}{r.action === "prereq" && r.target_title ? ` → ${L(r.target_title)}` : ""}
                            {t.causes[r.cause] ? ` · ${t.causes[r.cause]}` : ""}</span>
                          <span className="bell-meta">
                            {r.priority >= 3 && <span className="bell-tag">{nt.important}</span>}
                            {teacher && <span className="bell-tag teacher">{nt.fromTeacher}</span>}
                            <time dateTime={r.created_at || undefined}>{r.created_at ? relTime(r.created_at, lang) : ""}</time>
                          </span>
                        </span>
                        {!r.seen && <span className="bell-unread" role="img" aria-label={nt.unread} />}
                      </button>
                      {isOpen && (
                        <div className="bell-more">
                          {t.causeHelp[r.cause] && <p>{t.causeHelp[r.cause]}</p>}
                          {teacher && r.comment && <p className="bell-quote">{t.rec.byTeacher}: {r.comment}</p>}
                          <a href={actionHref(r)} className="btn sm">{fox(action)}<Icon n="arrow" s={14} /></a>
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>
            )) : (
              <div className="bell-empty">
                <span className="bell-empty-ico"><Icon n={tab === "unread" ? "checkc" : "bell"} s={24} /></span>
                <b>{tab === "unread" ? nt.caughtUp : nt.empty}</b>
                <span>{nt.emptySub}</span>
              </div>
            )}
          </div>
          <a href="#/gaps" className="bell-foot">{nt.all}<Icon n="arrow" s={14} /></a>
        </div>
      )}
    </div>
  );
}

function Header({ alerts, onSeen, onMenu, collapsed }) {
  const { t, lang, setLang, user, L, xp } = useApp();
  const [q, setQ] = useState("");
  const [index, setIndex] = useState([]);
  const [sel, setSel] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false); // телефон: поиск открывается по иконке
  const [focused, setFocused] = useState(false);
  const input = useRef();
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

  useEffect(() => {
    api("/content/subjects").then((subjects) => Promise.all(subjects.map((s) =>
      api(`/content/courses?subject=${encodeURIComponent(s.slug)}`)))).then((groups) => {
      const items = [];
      groups.flat().forEach((c) => {
        if (user.role !== "teacher") items.push({ title: c.title, href: `#/courses/${encodeURIComponent(c.subject)}`, hint: t.nav.courses });
        c.lessons.forEach((l) => items.push({ title: l.title, href: `#/lesson/${l.slug}`, hint: c.title }));
      });
      setIndex(items);
    }).catch(() => {});
    const onKey = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); input.current?.focus(); } };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const navItems = [...(ROLES[user.role] || ROLES.student).nav, ...NAV_BOTTOM]
    .map(([k, label]) => ({ title: t.nav[label] ?? t.snav[label], href: `#/${k}`, hint: "" }));
  // Пустое поле: 4 подсказки — уроки из разных курсов по очереди (если уроков нет — разделы меню)
  const suggest = useMemo(() => {
    const byCourse = {};
    index.filter((x) => x.href.startsWith("#/lesson/")).forEach((x) => (byCourse[x.hint] ||= []).push(x));
    const groups = Object.values(byCourse), out = [];
    for (let i = 0; out.length < 4 && groups.some((g) => g[i]); i++)
      groups.forEach((g) => { if (g[i] && out.length < 4) out.push(g[i]); });
    return out.length ? out.map((x) => ({ ...x, title: L(x.title), hint: L(x.hint) })) : navItems.slice(1, 5);
  }, [index, lang]);
  const hits = q.trim()
    ? [...navItems, ...index.map((x) => ({ ...x, title: L(x.title), hint: L(x.hint) }))]
      .filter((x) => x.title.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 7)
    : focused ? suggest : [];

  const goTo = (h) => { window.location.hash = h.href; setQ(""); setSearchOpen(false); input.current?.blur(); };
  const openSearch = () => { setSearchOpen(true); setTimeout(() => input.current?.focus(), 0); };
  return (
    <header className={`header ${searchOpen ? "search-open" : ""}`}>
      <button className="burger" aria-label={t.menu} aria-expanded={!collapsed} onClick={onMenu}><Icon n="menu" s={22} /></button>
      <a href="#/" className="m-brand" aria-label={BRAND}><img src={LOGO} onError={logoFallback} alt="" /></a>
      <label className="search">
        <Icon n="search" s={18} />
        <input ref={input} value={q} placeholder={t.search} aria-label={t.search}
          onChange={(e) => { setQ(e.target.value); setSel(0); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(s + 1, hits.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
            if (e.key === "Enter" && hits[sel]) goTo(hits[sel]);
            if (e.key === "Escape") { setQ(""); setSearchOpen(false); input.current?.blur(); }
          }}
          onFocus={() => { setFocused(true); setSel(0); }}
          onBlur={() => { setFocused(false); if (!q.trim()) setSearchOpen(false); }} />
        <span className="kbd" aria-hidden="true">{isMac ? "⌘K" : "Ctrl K"}</span>
        {(q.trim() || (focused && hits.length > 0)) && (
          <div className="search-pop" role="listbox">
            {!q.trim() && <div className="search-pop-head">{t.searchTry}</div>}
            {hits.length ? hits.map((h, i) => (
              <a key={h.href + h.title} href={h.href} className={i === sel ? "on" : ""} onMouseDown={(e) => e.preventDefault()}
                onClick={() => { setQ(""); setSearchOpen(false); }}>
                <span>{h.title}</span><span className="muted small">{h.hint}</span>
              </a>
            )) : <div className="muted small" style={{ padding: 10 }}>{t.nothing}</div>}
          </div>
        )}
      </label>
      <div className="header-right">
        <button className="search-btn" aria-label={t.search} onClick={openSearch}><Icon n="search" s={22} /></button>
        <div className="lang" role="group" aria-label="Тіл / Язык">
          {["kk", "ru"].map((l) => (
            <button key={l} aria-pressed={lang === l} onClick={() => setLang(l)}>{l === "kk" ? "ҚАЗ" : "РУС"}</button>
          ))}
        </div>
        {user.role === "student" && (
          <Bell alerts={alerts} onSeen={onSeen} />
        )}
        {LIBRARY_ROLES.includes(user.role) && <CreditsChip />}
        {user.role === "admin" && <ViewAsPick />}
        <a href="#/profile" className="user">
          <RankAvatar name={user.name} avatar={user.avatar} rank={user.role === "student" ? xp?.rank : null} size={40} />
          <div className="user-info"><div className="user-name">{user.name}</div>
            <div className="user-sub">{user.role === "student" ? t.grade(user.grade) : t.roles[user.role]}</div></div>
        </a>
      </div>
    </header>
  );
}

