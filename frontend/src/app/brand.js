// DaraUstaz: на ustaz.daralearn.kz кабинет живёт рядом с библиотекой (бывший Ustaz) под общим брендом.
// На daralearn.kz (до редиректа на ustaz) — прежний DaraLearn, а библиотека открывается на поддомене
// (сессия там своя — войти придётся ещё раз).
const host = typeof location === "undefined" ? "" : location.hostname;
export const ON_DARAUSTAZ = host.startsWith("ustaz.");
export const LIB_ORIGIN = ON_DARAUSTAZ || host === "localhost" || host === "" ? "" : "https://ustaz.daralearn.kz";
export const BRAND = ON_DARAUSTAZ ? "DaraUstaz" : "DaraLearn";
export const LOGO = ON_DARAUSTAZ ? "/du-logo.png" : "/logo.png"; // знак DU — в корне библиотеки на ustaz-домене
// если знак DU не отдался (библиотека ещё не обновлена) — показываем DL, а не битую картинку
export const logoFallback = (e) => { if (e.currentTarget.src.indexOf("/logo.png") === -1) e.currentTarget.src = "/logo.png"; };

// На ustaz-домене вкладка кабинета тоже DaraUstaz: иконка и название (index.html общий с daralearn.kz)
if (ON_DARAUSTAZ && typeof document !== "undefined") {
  document.title = "DaraUstaz — кабинет";
  for (const rel of ["icon", "apple-touch-icon"]) {
    const link = document.querySelector(`link[rel="${rel}"]`);
    if (link) link.href = "/images/icon-favicon.png";
  }
  const theme = document.querySelector('meta[name="theme-color"]');
  if (theme) theme.content = "#2563eb";
}
