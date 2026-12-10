// DaraUstaz (ustaz.daralearn.kz): вход строго по ИИН и регистрация учителя (ИИН, ФИО, телефон, пароль) — как было в Ustaz.
// Аккаунты без ИИН (сотрудники) входят в то же поле своим логином — бэкенд принимает его только у них.
// DaraLearn (daralearn.kz): ученики и родители входят и регистрируются по email (или логину из выгрузки школы).
import { BRAND, LIB_ORIGIN, LOGO, ON_DARAUSTAZ, logoFallback } from "../brand.js";
import { useEffect, useState } from "react";
import { api, sendForm } from "../api.js";
import { Icon, fox, useApp } from "../ui.jsx";

// Восстановление пароля: ИИН + PDF удостоверения → модератор проверяет → здесь же новый пароль.
// Номер заявки хранится в браузере, чтобы можно было закрыть страницу и вернуться.
const RESET_KEY = "dl_reset_token";
function Reset({ onBack, onLogin }) {
  const { t } = useApp();
  const r = t.ul.reset;
  const [byDoc, setByDoc] = useState(false);
  const [token, setToken] = useState(() => { try { return localStorage.getItem(RESET_KEY); } catch { return null; } });
  const [status, setStatus] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const keep = (v) => { try { v ? localStorage.setItem(RESET_KEY, v) : localStorage.removeItem(RESET_KEY); } catch { /* */ } setToken(v); };
  useEffect(() => {
    if (!token) return undefined;
    const load = () => api(`/auth/reset-password/${token}`).then((d) => setStatus(d.status)).catch(() => keep(null));
    load();
    const id = setInterval(load, 15000);
    return () => clearInterval(id);
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  const request = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    setBusy(true); setErr("");
    try { const d = await sendForm("/auth/reset-password/request", { iin: String(f.get("iin")).trim(), document: f.get("document") }); setStatus(d.status); keep(d.token); }
    catch (ex) { setErr(r.err[ex.code] || (ex.status === 429 ? t.ul.auth.errors.too_many : t.error)); }
    finally { setBusy(false); }
  };
  const confirm = async (e) => {
    e.preventDefault();
    setBusy(true); setErr("");
    try { await api(`/auth/reset-password/${token}`, { method: "POST", body: { password: new FormData(e.target).get("password") } }); setStatus("completed"); keep(null); }
    catch (ex) { setErr(r.err[ex.code] || t.error); }
    finally { setBusy(false); }
  };

  if (!token && !byDoc) return <PhoneReset onBack={onBack} onLogin={onLogin} onDoc={() => setByDoc(true)} />;
  return (
    <>
      <h1 style={{ margin: 0 }}>{r.title}</h1>
      {!token && <button type="button" className="link small" style={{ alignSelf: "flex-start" }} onClick={() => setByDoc(false)}>{r.byPhone}</button>}
      {status === "completed" ? <p className="muted">{r.done}</p>
        : token && status === "approved" ? (
          <form className="stack" onSubmit={confirm} style={{ gap: 14 }}>
            <p className="muted" style={{ margin: 0 }}>{r.approved}</p>
            <label className="field">{r.newPw}<input name="password" type="password" required minLength={8} autoComplete="new-password" />
              <span className="small">{t.ul.auth.pwRule}</span></label>
            {err && <p className="form-error" role="alert">{err}</p>}
            <button className="btn block" disabled={busy}>{r.save}</button>
          </form>
        ) : token && status && status !== "rejected" ? (
          <p className="muted">{r.pending}</p>
        ) : (
          <form className="stack" onSubmit={request} style={{ gap: 14 }}>
            {status === "rejected" && <p className="form-error">{r.rejected}</p>}
            <p className="muted small" style={{ margin: 0 }}>{r.text}</p>
            <label className="field">{t.ul.auth.iin}<input name="iin" required pattern="[0-9]{12}" maxLength={12} inputMode="numeric" placeholder={t.ul.auth.iinHint} /></label>
            <label className="field">{r.doc}<input name="document" type="file" accept="application/pdf,.pdf" required /></label>
            {err && <p className="form-error" role="alert">{err}</p>}
            <button className="btn block" disabled={busy}>{r.send}</button>
          </form>
        )}
      {token && status !== "approved" && status !== "completed" && (
        <button type="button" className="link small" onClick={() => { keep(null); setStatus(null); }}>{r.again}</button>
      )}
      <button type="button" className="link" onClick={onBack} style={{ alignSelf: "center" }}>{r.back}</button>
    </>
  );
}

// Старые учителя Ustaz: ИИН + телефон из базы → новый пароль и сразу вход в свой же аккаунт.
function PhoneReset({ onBack, onLogin, onDoc }) {
  const { t } = useApp();
  const r = t.ul.reset;
  const [err, setErr] = useState("");
  const [miss, setMiss] = useState(false);
  const [busy, setBusy] = useState(false);
  const [iin, setIin] = useState("");
  const [wa, setWa] = useState("");
  useEffect(() => { api("/library/billing/plans").then((p) => setWa(p.whatsapp || "")).catch(() => {}); }, []);
  const submit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    setBusy(true); setErr(""); setMiss(false);
    try { onLogin(await api("/auth/reset-by-phone", { method: "POST", body: { iin: f.iin.trim(), phone: f.phone, password: f.password } })); }
    catch (ex) {
      if (ex.status === 404) { setErr(r.noMatch); setMiss(true); }
      else setErr(ex.status === 429 ? t.ul.auth.errors.too_many : r.err[ex.code] || t.error);
    } finally { setBusy(false); }
  };
  return (
    <>
      <h1 style={{ margin: 0 }}>{r.title}</h1>
      <form className="stack" onSubmit={submit} style={{ gap: 14 }}>
        <p className="muted small" style={{ margin: 0 }}>{r.quick}</p>
        <label className="field">{t.ul.auth.iin}<input name="iin" required pattern="[0-9]{12}" maxLength={12} inputMode="numeric"
          placeholder={t.ul.auth.iinHint} value={iin} onChange={(e) => setIin(e.target.value.replace(/\D/g, ""))} autoFocus /></label>
        <label className="field">{r.phone}<input name="phone" type="tel" required placeholder="+7 7__ ___ __ __" autoComplete="tel" /></label>
        <label className="field">{r.newPw}<input name="password" type="password" required minLength={8} autoComplete="new-password" />
          <span className="small">{t.ul.auth.pwRule}</span></label>
        {err && <p className="form-error" role="alert">{err}</p>}
        <button className="btn block" disabled={busy}>{r.change}</button>
      </form>
      <div className={`reset-other ${miss ? "hl" : ""}`}>
        <span className="muted small">{r.other}</span>
        <button type="button" className="btn ghost block" onClick={onDoc}>{r.byDoc}</button>
        {wa && <a className="btn ghost block wa-btn-o" target="_blank" rel="noopener"
          href={`https://wa.me/${wa.replace(/\D/g, "")}?text=${encodeURIComponent(r.waText(iin))}`}><Icon n="wa" s={16} /> {r.wa}</a>}
      </div>
      <button type="button" className="link" onClick={onBack} style={{ alignSelf: "center" }}>{r.back}</button>
    </>
  );
}

function IinAuth() {
  const { t, lang, setLang, setUser } = useApp();
  const [mode, setMode] = useState(window.location.hash.includes("register") ? "register" : window.location.hash.includes("reset") ? "reset" : "login");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [showPw, setShowPw] = useState(false);
  const a = t.ul.auth;
  const reg = mode === "register";
  const enter = (u) => {
    setUser(u);
    setLang(u.lang);
    // гость пришёл из каталога — вернуть к тому же материалу
    let back = null;
    try { back = sessionStorage.getItem("dl_back"); sessionStorage.removeItem("dl_back"); } catch { /* */ }
    window.location.hash = back && /^#\/(library|material)\b/.test(back) ? back : "#/";
  };
  const [taken, setTaken] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const f = Object.fromEntries(new FormData(e.target));
    const iin = (f.iin || "").trim();
    try {
      const u = reg
        ? await api("/auth/register-teacher", { method: "POST", body: { iin, name: f.name, phone: f.phone, password: f.password, accept_terms: !!f.terms, lang } })
        : await api("/auth/login", { method: "POST", body: { login: iin, password: f.password } });
      enter(u);
    } catch (ex) {
      setTaken(ex.code === "iin_taken");
      setErr(ex.status === 429 ? a.errors.too_many : a.errors[ex.code] || (ex.status === 422 ? a.errors.bad_iin : t.error));
    } finally {
      setBusy(false);
    }
  }

  const swap = () => { setMode(reg ? "login" : "register"); setErr(""); setTaken(false); };

  return (
    <div className="auth">
      <div className="auth-side">
        <a href="/" className="brand"><img src={LOGO} onError={logoFallback} alt="" style={{ width: 34, filter: "brightness(0) invert(1)" }} /> {BRAND}</a>
        <div>
          <h2>{a.side}</h2>
          <p>{fox(a.sideText)}</p>
        </div>
        <a href="/" className="small" style={{ color: "#d5e3ff" }}>{a.toSite}</a>
      </div>
      <div className="auth-form">
        {mode === "reset" ? <div className="auth-reset stack"><Reset onBack={() => setMode("login")} onLogin={enter} /></div> : (
        <form onSubmit={submit} key={mode}>
          <div className="row between">
            <h1 style={{ margin: 0 }}>{reg ? a.register : a.login}</h1>
            <div className="lang" role="group" style={{ display: "inline-flex", border: "1px solid var(--line)", borderRadius: 9, padding: 3 }}>
              {["kk", "ru"].map((l) => <button type="button" key={l} aria-pressed={lang === l} onClick={() => setLang(l)}>{l === "kk" ? "ҚАЗ" : "РУС"}</button>)}
            </div>
          </div>
          <label className="field">{a.iin}
            <input name="iin" required maxLength={reg ? 12 : 64} autoComplete="username" inputMode={reg ? "numeric" : undefined}
              pattern={reg ? "\\d{12}" : undefined} placeholder={a.iinHint} autoFocus /></label>
          {reg && <>
            <label className="field">{a.name}<input name="name" required minLength={2} maxLength={200} autoComplete="name" /></label>
            <label className="field">{a.phone}<input name="phone" type="tel" required placeholder="+7 7__ ___ __ __" autoComplete="tel" /></label>
          </>}
          <label className="field">{a.password}
            <span className="pw-wrap">
              <input name="password" type={showPw ? "text" : "password"} required minLength={reg ? 8 : undefined}
                autoComplete={reg ? "new-password" : "current-password"} />
              <button type="button" className="pw-eye" onClick={() => setShowPw((v) => !v)} aria-pressed={showPw}
                aria-label={showPw ? t.auth.hidePw : t.auth.showPw} title={showPw ? t.auth.hidePw : t.auth.showPw}><Icon n={showPw ? "eyeoff" : "eye"} s={18} /></button>
            </span>
            {reg && <span className="small">{a.pwRule}</span>}
          </label>
          {reg ? (
            <label className="row small" style={{ gap: 8, alignItems: "flex-start" }}>
              <input type="checkbox" name="terms" required style={{ marginTop: 3 }} />
              <span>{a.terms} <a href="#/legal/terms" target="_blank" rel="noopener noreferrer">{a.termsLink}</a></span>
            </label>
          ) : (
            <p className="small" style={{ textAlign: "right", margin: 0 }}><button type="button" className="link" onClick={() => setMode("reset")}>{a.forgot}</button></p>
          )}
          {err && <p className="form-error" role="alert">{err}</p>}
          {taken && reg && <button type="button" className="btn ghost block" onClick={() => { setMode("reset"); setErr(""); setTaken(false); }}>{a.restore}</button>}
          <button className="btn block" disabled={busy}>{reg ? a.register : a.login}</button>
          <p className="muted" style={{ textAlign: "center" }}>
            {reg ? a.haveAccount : a.noAccount}{" "}
            <button type="button" className="link" onClick={swap}>{reg ? a.login : a.register}</button>
          </p>
        </form>
        )}
      </div>
    </div>
  );
}

// Вход и регистрация DaraLearn по email — форма до перехода DaraUstaz на ИИН (bf8f822).
function EmailAuth() {
  const { t, lang, setLang, setUser } = useApp();
  const [mode, setMode] = useState(window.location.hash.includes("register") ? "register" : "login");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [showPw, setShowPw] = useState(false);
  const a = t.auth;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const f = Object.fromEntries(new FormData(e.target));
    const body = mode === "login" ? { login: f.email, password: f.password }
      : mode === "parent" ? { email: f.email, password: f.password, name: f.name, lang, family_code: f.family_code }
      : { email: f.email, password: f.password, name: f.name, grade: Number(f.grade), lang, code: f.code || "" };
    const endpoint = mode === "parent" ? "register-parent" : mode;
    try {
      const u = await api(`/auth/${endpoint}`, { method: "POST", body });
      setUser(u);
      setLang(u.lang);
      window.location.hash = mode === "register" && u.role === "student" ? "#/diagnostics" : "#/";
    } catch (ex) {
      setErr(ex.code === "invalid_code" ? t.me.badCode : a.errors[ex.code] || (ex.status === 422 ? a.errors.invalid : t.error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <div className="auth-side">
        <a href="/" className="brand"><img src={LOGO} onError={logoFallback} alt="" style={{ width: 34, filter: "brightness(0) invert(1)" }} /> {BRAND}</a>
        <div>
          <h2>{a.side}</h2>
          <p>{fox(a.sideText)}</p>
        </div>
        <a href="/" className="small" style={{ color: "#d5e3ff" }}>{a.toSite}</a>
      </div>
      <div className="auth-form">
        <form onSubmit={submit}>
          <div className="row between">
            <h1 style={{ margin: 0 }}>{mode === "login" ? a.login : mode === "parent" ? a.parentTitle : a.register}</h1>
            <div className="lang" role="group" style={{ display: "inline-flex", border: "1px solid var(--line)", borderRadius: 9, padding: 3 }}>
              {["kk", "ru"].map((l) => <button type="button" key={l} aria-pressed={lang === l} onClick={() => setLang(l)}>{l === "kk" ? "ҚАЗ" : "РУС"}</button>)}
            </div>
          </div>
          {mode === "register" && (
            <div className="row" style={{ alignItems: "flex-end" }}>
              <label className="field grow">{a.name}<input name="name" required maxLength={200} autoComplete="given-name" /></label>
              <label className="field" style={{ width: 110 }}>{a.gradeL}
                <select name="grade" defaultValue="8">{[5, 6, 7, 8, 9, 10, 11].map((g) => <option key={g} value={g}>{g}</option>)}</select>
              </label>
            </div>
          )}
          {mode === "parent" && (
            <label className="field">{a.name}<input name="name" required maxLength={200} autoComplete="given-name" /></label>
          )}
          <label className="field">{mode === "login" ? a.emailOrLogin : a.email}
            <input name="email" type={mode === "login" ? "text" : "email"} required autoComplete={mode === "login" ? "username" : "email"} /></label>
          <label className="field">{a.password}
            <span className="pw-wrap">
              <input name="password" type={showPw ? "text" : "password"} required minLength={mode === "login" ? undefined : 8}
                autoComplete={mode === "login" ? "current-password" : "new-password"} />
              <button type="button" className="pw-eye" onClick={() => setShowPw((v) => !v)} aria-pressed={showPw}
                aria-label={showPw ? a.hidePw : a.showPw} title={showPw ? a.hidePw : a.showPw}><Icon n={showPw ? "eyeoff" : "eye"} s={18} /></button>
            </span>
            {mode !== "login" && <span className="small">{a.min8}</span>}
          </label>
          {mode === "login" && (
            <details className="forgot">
              <summary className="link">{a.forgot}</summary>
              <p className="small">{a.forgotStudent}</p>
              <p className="small">{a.forgotTeacher}{" "}<a href={`${LIB_ORIGIN}/app/#reset`}>{a.forgotTeacherLink}</a></p>
            </details>
          )}
          {mode === "register" && (
            <label className="field">{t.me.codeOpt}
              <input name="code" maxLength={12} defaultValue={new URLSearchParams(window.location.hash.split("?")[1] || "").get("code") || ""}
                style={{ textTransform: "uppercase", letterSpacing: 2 }} /></label>
          )}
          {mode === "parent" && (
            <label className="field">{a.familyCode}
              <input name="family_code" required minLength={4} maxLength={8}
                style={{ textTransform: "uppercase", letterSpacing: 2 }} />
              <span className="small">{a.familyCodeHelp}</span></label>
          )}
          {err && <p className="form-error" role="alert">{err}</p>}
          <button className="btn block" disabled={busy}>{mode === "login" ? a.login : mode === "parent" ? a.parentTitle : a.register}</button>
          <p className="muted" style={{ textAlign: "center" }}>
            {mode === "login" ? a.noAccount : a.haveAccount}{" "}
            <button type="button" className="link" onClick={() => { setMode(mode === "login" ? "register" : "login"); setErr(""); }}>
              {mode === "login" ? a.register : a.login}
            </button>
          </p>
          {mode !== "parent" && (
            <p className="muted small" style={{ textAlign: "center" }}>
              <button type="button" className="link" onClick={() => { setMode("parent"); setErr(""); }}>{a.parentRegister}</button>
            </p>
          )}
          {mode === "parent" && (
            <p className="muted small" style={{ textAlign: "center" }}>
              <button type="button" className="link" onClick={() => { setMode("login"); setErr(""); }}>{a.toParentLogin}</button>
            </p>
          )}
        </form>
      </div>
    </div>
  );
}

export default function Auth() {
  return ON_DARAUSTAZ ? <IinAuth /> : <EmailAuth />;
}
