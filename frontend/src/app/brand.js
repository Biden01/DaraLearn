// DaraUstaz: на ustaz.daralearn.kz кабинет живёт рядом с библиотекой (бывший Ustaz) под общим брендом.
// На daralearn.kz (до редиректа на ustaz) — прежний DaraLearn, а библиотека открывается на поддомене
// (сессия там своя — войти придётся ещё раз).
const host = typeof location === "undefined" ? "" : location.hostname;
export const ON_DARAUSTAZ = host.startsWith("ustaz.");
export const LIB_ORIGIN = ON_DARAUSTAZ || host === "localhost" || host === "" ? "" : "https://ustaz.daralearn.kz";
export const BRAND = ON_DARAUSTAZ ? "DaraUstaz" : "DaraLearn";
