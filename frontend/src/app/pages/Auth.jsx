// Вход строго по ИИН и регистрация учителя (ИИН, ФИО, телефон, пароль) — как было в Ustaz.
// Аккаунты без ИИН (сотрудники) входят в то же поле своим логином — бэкенд принимает его только у них.
import { BRAND, LIB_ORIGIN, LOGO, logoFallback } from "../brand.js";
import { useState } from "react";
import { api } from "../api.js";
import { Icon, fox, useApp } from "../ui.jsx";

export default function Auth() {
  const { t, lang, setLang, setUser } = useApp();
  const [mode, setMode] = useState(window.location.hash.includes("register") ? "register" : "login");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [showPw, setShowPw] = useState(false);
  const a = t.ul.auth;
  const reg = mode === "register";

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
      setUser(u);
      setLang(u.lang);
      window.location.hash = "#/";
    } catch (ex) {
      setErr(ex.status === 429 ? a.errors.too_many : a.errors[ex.code] || (ex.status === 422 ? a.errors.bad_iin : t.error));
    } finally {
      setBusy(false);
    }
  }

  const swap = () => { setMode(reg ? "login" : "register"); setErr(""); };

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
              <span>{a.terms} <a href={`${LIB_ORIGIN}/legal/terms`} target="_blank" rel="noopener noreferrer">{a.termsLink}</a></span>
            </label>
          ) : (
            <p className="small" style={{ textAlign: "right", margin: 0 }}><a href={`${LIB_ORIGIN}/reset-password`}>{a.forgot}</a></p>
          )}
          {err && <p className="form-error" role="alert">{err}</p>}
          <button className="btn block" disabled={busy}>{reg ? a.register : a.login}</button>
          <p className="muted" style={{ textAlign: "center" }}>
            {reg ? a.haveAccount : a.noAccount}{" "}
            <button type="button" className="link" onClick={swap}>{reg ? a.login : a.register}</button>
          </p>
        </form>
      </div>
    </div>
  );
}
