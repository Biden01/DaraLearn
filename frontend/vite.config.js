import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Своя папка для бандлов: на ustaz.daralearn.kz кабинет DaraLearn (/app) живёт рядом
  // с библиотекой DaraUstaz, у которой свои /assets — имена не должны пересекаться.
  build: { assetsDir: "dl-assets", rollupOptions: { input: { main: "index.html", ustaz: "ustaz.html", ielts: "ielts.html", sat: "sat.html", labs: "labs.html" } } },
  server: {
    proxy: { "/api": process.env.DARALEARN_PREVIEW_API || "http://localhost:8000" },
    // страница #/docs импортирует ../docs/*.md — разрешаем dev-серверу читать корень репозитория
    fs: { allow: [".."] },
  },
});
