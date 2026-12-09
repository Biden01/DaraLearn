// Обёртка над fetch для /api: JSON, cookie-сессия, ошибки с кодом.
export class ApiError extends Error {
  constructor(status, code, data = null) {
    super(code || `HTTP ${status}`);
    this.status = status;
    this.code = code;
    this.data = data; // detail-объект, например 402 {code, need, balance}
  }
}

// 402 — нужна подписка или токены (библиотека DaraUstaz): кабинет открывает окно оплаты
function paywall(detail) {
  window.dispatchEvent(new CustomEvent("dl:paywall", { detail }));
}

// Файлы библиотеки (/media, /uploads) раздаёт nginx только на ustaz.daralearn.kz; на daralearn.kz ведём ссылки туда.
const HOST = typeof window !== "undefined" ? window.location.hostname : "";
const MEDIA = /(^|\.)daralearn\.kz$/.test(HOST) && !HOST.startsWith("ustaz.") ? "https://ustaz.daralearn.kz" : "";
const fixMedia = (_, v) => (typeof v === "string" && /^\/(media|uploads)\//.test(v) ? MEDIA + v : v);

// ИИ-генерация идёт прямо сейчас (запрос может длиться десятки секунд) — окошко пікір в это время не всплывает
const AI_GEN = /^\/library\/ai\/generate\//;
let aiPending = 0;
export const aiGenerating = () => aiPending > 0;

export async function api(path, opts = {}) {
  if (!AI_GEN.test(path)) return request(path, opts);
  aiPending += 1;
  try { return await request(path, opts); } finally { aiPending -= 1; }
}

async function request(path, { method = "GET", body } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    credentials: "same-origin",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  let data = null;
  try { data = MEDIA ? JSON.parse(await res.text(), fixMedia) : await res.json(); } catch { /* пустой ответ */ }
  if (!res.ok) {
    const obj = data?.detail && typeof data.detail === "object" && !Array.isArray(data.detail) ? data.detail : null;
    const code = typeof data?.detail === "string" ? data.detail : obj?.code || null;
    if (res.status === 402) paywall(obj || { code });
    if (res.status === 401) window.dispatchEvent(new Event("dl:unauthorized"));
    // «нет прав» — возможно, в другой вкладке вошли в другой аккаунт (cookie общая): App перепроверит, кто вошёл
    if (res.status === 403 && path !== "/auth/me") window.dispatchEvent(new Event("dl:forbidden"));
    throw new ApiError(res.status, code, obj);
  }
  if (method !== "GET" && path.startsWith("/library/")) window.dispatchEvent(new Event("dl:credits")); // баланс мог измениться
  used(method, path);
  return data;
}

// Учитель воспользовался функцией DaraUstaz (что-то создал/сохранил/сгенерировал или открыл материал) —
// по этому событию через пару секунд может всплыть окошко пікір (library/Feedback.jsx).
function used(method, path) {
  if (!path.startsWith("/library/") || /^\/library\/(feedback|admin)\b/.test(path)) return;
  // после ИИ-генерации учителя спрашивают прямо под материалом («Қалай шықты?») — общее окошко не дублирует
  // и не всплывает следом даже по таймеру (Feedback.jsx слушает «dl:ai»)
  if (/^\/library\/ai\/(generate\/|materials\/\d+\/(rate|publish))/.test(path)) {
    window.dispatchEvent(new Event("dl:ai"));
    return;
  }
  if (method === "GET" && !/^\/library\/cards\/\d+$/.test(path)) return;
  window.dispatchEvent(new CustomEvent("dl:used", { detail: { path } }));
}

// Форма с файлами и полями (multipart) — загрузка материалов, презентаций, документов.
export async function sendForm(path, fields, { method = "POST" } = {}) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) if (v != null && v !== "") fd.append(k, v);
  const res = await fetch(`/api${path}`, { method, body: fd, credentials: "same-origin" });
  let data = null;
  try { data = await res.json(); } catch { /* */ }
  if (!res.ok) {
    const obj = data?.detail && typeof data.detail === "object" && !Array.isArray(data.detail) ? data.detail : null;
    const code = typeof data?.detail === "string" ? data.detail : obj?.code || null;
    if (res.status === 402) paywall(obj || { code });
    throw new ApiError(res.status, code, obj);
  }
  window.dispatchEvent(new Event("dl:credits"));
  used(method, path);
  return data;
}

// Загрузка файла (multipart). blob=true — ответ файлом (например, Excel с логинами).
export async function upload(path, file, { blob = false } = {}) {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch(`/api${path}`, { method: "POST", body: fd, credentials: "same-origin" });
  if (!res.ok) {
    let code = null;
    try { code = (await res.json()).detail; } catch { /* */ }
    throw new ApiError(res.status, typeof code === "string" ? code : null);
  }
  if (blob) return res.blob();
  return MEDIA ? JSON.parse(await res.text(), fixMedia) : res.json(); // адреса /uploads → ustaz.daralearn.kz, как в api()
}

export function saveBlob(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function download(path, name) {
  const res = await fetch(`/api${path}`, { credentials: "same-origin" });
  if (!res.ok) throw new ApiError(res.status, null);
  saveBlob(await res.blob(), name);
}
