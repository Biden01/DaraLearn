// Генератор src/promo/land-dots.json (разово, вне сборки):
//   npm i --no-save world-atlas@2 topojson-client@3 && node scripts/land-dots.mjs src/promo/land-dots.json
// Точки суши для глобуса: сетка ~1.8° по поверхности сферы, проверка «точка на суше» по land-110m (Natural Earth, world-atlas).
import { readFileSync, writeFileSync } from "node:fs";
import { feature } from "topojson-client";
const topo = JSON.parse(readFileSync(new URL("../node_modules/world-atlas/land-110m.json", import.meta.url)));
const land = feature(topo, topo.objects.land);
const polys = land.features.flatMap((f) => f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates);
const inRing = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
const inPoly = (x, y, p) => inRing(x, y, p[0]) && !p.slice(1).some((h) => inRing(x, y, h));
const out = [];
const STEP = 1.8;
for (let lat = -84; lat <= 84; lat += STEP) {
  const n = Math.max(1, Math.round((360 * Math.cos(lat * Math.PI / 180)) / STEP));
  for (let k = 0; k < n; k++) {
    const lon = -180 + (k * 360) / n;
    if (polys.some((p) => inPoly(lon, lat, p))) out.push(Math.round(lat * 10), Math.round(lon * 10));
  }
}
writeFileSync(process.argv[2], JSON.stringify(out));
console.log(out.length / 2, "points");
