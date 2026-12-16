// 3D-сцены первых экранов (three.js, отдельный чанк): глобус с перелётами (IELTS),
// поверхность функции (SAT), маятник на штативе (Labs), «наклейки» IELTS с книгой, шапкой, флагами и яблоком.
// Каждая mount-функция возвращает { update(params), dispose() }.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import LAND from "./land-dots.json"; // точки суши [lat*10, lon*10, …], генерирует scripts/land-dots.mjs

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Общая обвязка: рендерер, размер по контейнеру, пауза вне экрана, вращение мышью/пальцем.
function stage(el, { fov = 35, camPos = [0, 0, 6], onFrame, drag = true }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 100);
  camera.position.set(...camPos);
  camera.lookAt(0, 0, 0);

  const rig = new THREE.Group(); // всё, что крутит пользователь
  scene.add(rig);
  const spin = { x: 0, y: 0, vx: 0, vy: 0, dragging: false, px: 0, py: 0 };
  const canvas = renderer.domElement;
  if (drag) {
    canvas.style.touchAction = "pan-y";
    canvas.style.cursor = "grab";
    canvas.addEventListener("pointerdown", (e) => {
      spin.dragging = true; spin.px = e.clientX; spin.py = e.clientY;
      canvas.setPointerCapture(e.pointerId); canvas.style.cursor = "grabbing";
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!spin.dragging) return;
      spin.vy = (e.clientX - spin.px) * 0.006; spin.vx = (e.clientY - spin.py) * 0.004;
      spin.y += spin.vy; spin.x = Math.max(-0.7, Math.min(0.7, spin.x + spin.vx));
      spin.px = e.clientX; spin.py = e.clientY;
    });
    const up = () => { spin.dragging = false; canvas.style.cursor = "grab"; };
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
  }

  const resize = () => {
    const w = el.clientWidth || 1, h = el.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(el);
  resize();

  // Прокрутка: 0 — сцена в центре экрана, >0 — уже уезжает вверх. Сцены привязывают к ней вращение и парение.
  let scrollP = 0;
  const readScroll = () => {
    const r = el.getBoundingClientRect();
    const target = (window.innerHeight / 2 - (r.top + r.height / 2)) / window.innerHeight;
    scrollP += (target - scrollP) * 0.12;
    return scrollP;
  };
  let visible = true, raf = 0, last = performance.now(), time = 0;
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; });
  io.observe(el);
  const loop = (now) => {
    raf = requestAnimationFrame(loop);
    // отметка кадра бывает раньше last (тормозящий кадр) — без нижней границы время шло бы назад
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;
    if (!visible || document.hidden) return;
    time += dt;
    if (!spin.dragging) { spin.vy *= 0.94; spin.vx *= 0.9; spin.y += spin.vy; }
    rig.rotation.x = spin.x;
    rig.rotation.y = spin.y;
    onFrame(time, dt, spin, readScroll());
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(loop);

  const dispose = () => {
    cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
    scene.traverse((o) => {
      o.geometry?.dispose();
      [].concat(o.material || []).forEach((m) => m.dispose());
    });
    renderer.dispose();
    canvas.remove();
  };
  return { scene, camera, rig, renderer, spin, dispose };
}

// Глянцевый «пластилин» и стекло: карта окружения для бликов (как у игрушечных 3D-объектов)
function glossy(scene, renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const clay = (color) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.15 });
  return { clay, dispose() { env.dispose(); pmrem.dispose(); } };
}

// Круглая мягкая точка для THREE.Points
function dotTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.55, "rgba(255,255,255,0.95)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- IELTS: глобус «авиапочты» с перелётами из Казахстана ----------
const ORIGIN = [51.17, 71.45]; // Астана
const DESTS = [
  ["London", 51.51, -0.13], ["Toronto", 43.65, -79.38], ["Sydney", -33.87, 151.21], ["Seoul", 37.57, 126.98],
  ["Berlin", 52.52, 13.4], ["Boston", 42.36, -71.06], ["Kuala Lumpur", 3.14, 101.69], ["Hong Kong", 22.32, 114.17],
];

function latLon(lat, lon, r = 1) {
  const phi = (90 - lat) * Math.PI / 180, th = (lon + 180) * Math.PI / 180;
  return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(th), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(th));
}

export function globe(el, { colors, onCity }) {
  const st = stage(el, { camPos: [0, 0.6, 5.2], onFrame: frame });
  const { scene, rig } = st;
  rig.rotation.order = "XYZ";
  const earth = new THREE.Group();
  rig.add(earth);

  scene.add(new THREE.AmbientLight(0xffffff, 0.9));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(3, 2, 4);
  scene.add(sun);

  // Шар и мягкое свечение края (френель)
  earth.add(new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48),
    new THREE.MeshStandardMaterial({ color: colors.sea, roughness: 0.85, metalness: 0.05 })));
  const glow = new THREE.Mesh(new THREE.SphereGeometry(1.08, 64, 48), new THREE.ShaderMaterial({
    transparent: true, side: THREE.BackSide, depthWrite: false,
    uniforms: { c: { value: new THREE.Color(colors.glow) } },
    vertexShader: "varying vec3 n; void main(){ n = normalize(normalMatrix*normal); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    fragmentShader: "uniform vec3 c; varying vec3 n; void main(){ float i = pow(0.7 - dot(n, vec3(0,0,1.0)), 3.0); gl_FragColor = vec4(c, i * 0.55); }",
  }));
  rig.add(glow);

  // Сетка параллелей и меридианов
  const gridMat = new THREE.LineBasicMaterial({ color: colors.grid, transparent: true, opacity: 0.12 });

  // Материки из точек
  const landPos = new Float32Array(LAND.length / 2 * 3);
  for (let i = 0; i < LAND.length; i += 2) {
    const v = latLon(LAND[i] / 10, LAND[i + 1] / 10, 1.004);
    landPos.set([v.x, v.y, v.z], (i / 2) * 3);
  }
  const landGeo = new THREE.BufferGeometry();
  landGeo.setAttribute("position", new THREE.BufferAttribute(landPos, 3));
  const dotTex = dotTexture();
  earth.add(new THREE.Points(landGeo, new THREE.PointsMaterial({
    color: colors.land, size: 0.032, map: dotTex, transparent: true, alphaTest: 0.3, depthWrite: false,
  })));
  for (let lat = -60; lat <= 60; lat += 30) {
    const pts = [];
    for (let lon = -180; lon <= 180; lon += 4) pts.push(latLon(lat, lon, 1.002));
    earth.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), gridMat));
  }
  for (let lon = -180; lon < 180; lon += 30) {
    const pts = [];
    for (let lat = -90; lat <= 90; lat += 4) pts.push(latLon(lat, lon, 1.002));
    earth.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), gridMat));
  }

  const dot = (lat, lon, color, size) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(size, 16, 12), new THREE.MeshBasicMaterial({ color }));
    m.position.copy(latLon(lat, lon, 1.01));
    earth.add(m);
    return m;
  };
  dot(ORIGIN[0], ORIGIN[1], colors.home, 0.035);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.065, 32),
    new THREE.MeshBasicMaterial({ color: colors.home, transparent: true, side: THREE.DoubleSide }));
  ring.position.copy(latLon(ORIGIN[0], ORIGIN[1], 1.012));
  ring.lookAt(new THREE.Vector3(0, 0, 0));
  earth.add(ring);

  // Дуги-перелёты: рисуются по очереди, по каждой летит «письмо»
  const from = latLon(ORIGIN[0], ORIGIN[1], 1.01);
  const SEG = 80;
  const arcs = DESTS.map(([name, lat, lon], i) => {
    const to = latLon(lat, lon, 1.01);
    const mid = from.clone().add(to).multiplyScalar(0.5);
    mid.setLength(1 + from.distanceTo(to) * 0.38);
    const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
    const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(SEG));
    geo.setDrawRange(0, 0);
    const color = i % 2 ? colors.blue : colors.red;
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true }));
    earth.add(line);
    dot(lat, lon, color, 0.022);
    const plane = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), new THREE.MeshBasicMaterial({ color }));
    plane.visible = false;
    earth.add(plane);
    return { name, curve, geo, line, plane };
  });

  // Повернуть так, чтобы Казахстан смотрел на зрителя
  st.spin.y = -(ORIGIN[1] + 90) * Math.PI / 180 + 0.35;
  st.spin.x = 0.32;
  const still = reducedMotion();
  if (still) arcs.forEach((a) => { a.geo.setDrawRange(0, SEG + 1); a.line.material.opacity = 0.8; });

  const FLIGHT = 2.6; // секунд на перелёт
  let current = -1;
  function frame(t, dt, spin, sp) {
    earth.rotation.y = sp * 1.4; // прокрутка страницы поворачивает Землю
    earth.position.y = -sp * 0.4;
    ring.scale.setScalar(1 + 0.35 * Math.sin(t * 3));
    ring.material.opacity = 0.6 - 0.3 * Math.sin(t * 3);
    if (still) return;
    if (!st.spin.dragging) st.spin.y += 0.0012;
    const idx = Math.floor(t / FLIGHT) % arcs.length;
    const p = (t % FLIGHT) / FLIGHT;
    if (idx !== current) { current = idx; onCity?.(arcs[idx].name); }
    arcs.forEach((a, i) => {
      if (i === idx) {
        const k = Math.min(1, p * 1.4);
        a.geo.setDrawRange(0, Math.floor(k * SEG) + 1);
        a.line.material.opacity = 1;
        a.plane.visible = k < 1;
        a.plane.position.copy(a.curve.getPoint(k));
      } else {
        a.plane.visible = false;
        // уже пролетевшие дуги остаются бледным следом
        a.line.material.opacity = Math.max(0.18, a.line.material.opacity - 0.01);
        if (a.geo.drawRange.count === 0 && t > FLIGHT * arcs.length) a.geo.setDrawRange(0, SEG + 1);
      }
    });
  }
  return { update() {}, dispose() { dotTex.dispose(); st.dispose(); } };
}

// ---------- SAT: живая поверхность z = f(x, y) с координатными осями ----------
export function surface(el, { colors }) {
  const st = stage(el, { fov: 32, camPos: [0, 3.4, 6.4], onFrame: frame });
  const { scene, rig } = st;
  st.spin.y = -0.6;
  scene.add(new THREE.AmbientLight(0xffffff, 1.1));
  const l = new THREE.DirectionalLight(0xffffff, 1.4);
  l.position.set(2, 5, 3);
  scene.add(l);

  const N = 30, S = 3.2;
  const geo = new THREE.PlaneGeometry(S, S, N, N);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const base = Float32Array.from(pos.array);
  geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3));
  const low = new THREE.Color(colors.low), high = new THREE.Color(colors.high), tmp = new THREE.Color();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    vertexColors: true, side: THREE.DoubleSide, roughness: 0.6, flatShading: false,
  }));
  rig.add(mesh);
  const wire = new THREE.LineSegments(new THREE.WireframeGeometry(geo),
    new THREE.LineBasicMaterial({ color: colors.ink, transparent: true, opacity: 0.12 }));
  rig.add(wire);

  // Оси со стрелками
  const axis = (dir, color) => {
    const a = new THREE.ArrowHelper(dir, new THREE.Vector3(0, 0, 0), 2.1, color, 0.14, 0.08);
    rig.add(a);
  };
  axis(new THREE.Vector3(1, 0, 0), colors.ink);
  axis(new THREE.Vector3(0, 1, 0), colors.ink);
  axis(new THREE.Vector3(0, 0, 1), colors.ink);

  // Глянцевые фигуры вокруг графика: карандаш №2, икосаэдр, тор, октаэдр
  const gl = glossy(scene, st.renderer);
  st.renderer.toneMapping = THREE.NoToneMapping; // цвета поверхности без «киношного» приглушения
  const solids = new THREE.Group();
  scene.add(solids);
  const pencil = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.3, 6), gl.clay(colors.high));
  pencil.add(body);
  const wood = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 6), gl.clay("#f3d6a4"));
  wood.position.y = 0.78;
  pencil.add(wood);
  const lead = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.08, 12), gl.clay(colors.ink));
  lead.position.y = 0.9;
  pencil.add(lead);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.1, 24), gl.clay("#c8ccd6"));
  band.position.y = -0.7;
  pencil.add(band);
  const eraser = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.16, 24), gl.clay(colors.low));
  eraser.position.y = -0.83;
  pencil.add(eraser);
  const shapes = [
    [pencil, [-1.3, 1.2, 0.8], [0.3, 0, -0.9], 1],
    [new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 0), gl.clay(colors.accent)), [1.4, 1.3, 0.3], [0.3, 0.4, 0], 1],
    [new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.1, 24, 64), gl.clay(colors.low)), [1.25, -0.7, 1.7], [0.8, 0.2, 0], 1],
    [new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), gl.clay(colors.high)), [-1.25, -0.6, 1.9], [0.2, 0.6, 0], 1],
  ];
  shapes.forEach(([m, p, r]) => {
    m.position.set(...p); m.rotation.set(...r);
    m.userData = { base: new THREE.Vector3(...p), rot: new THREE.Euler(...r), seed: Math.random() * 6 };
    solids.add(m);
  });
  const fitSolids = () => {
    const k = el.clientWidth < 520 ? 0.72 : 1;
    shapes.forEach(([m]) => { m.userData.k = k; m.scale.setScalar(k); });
  };
  fitSolids();
  const solidRO = new ResizeObserver(fitSolids);
  solidRO.observe(el);

  // Точка, которая катится по поверхности (как ответ, найденный на графике)
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.07, 20, 16),
    new THREE.MeshStandardMaterial({ color: colors.accent, roughness: 0.3 }));
  rig.add(ball);

  const f = (x, z, t) => 0.55 * Math.sin(x * 1.6 + t) * Math.cos(z * 1.3 - t * 0.6);
  const still = reducedMotion();
  const wirePos = wire.geometry.attributes.position;
  function shape(t) {
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3], z = base[i * 3 + 2];
      const y = f(x, z, t);
      pos.setY(i, y);
      tmp.copy(low).lerp(high, (y + 0.55) / 1.1);
      geo.attributes.color.setXYZ(i, tmp.r, tmp.g, tmp.b);
    }
    pos.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
    geo.computeVertexNormals();
    for (let i = 0; i < wirePos.count; i++) {
      wirePos.setY(i, f(wirePos.getX(i), wirePos.getZ(i), t) + 0.004);
    }
    wirePos.needsUpdate = true;
    const bx = Math.cos(t * 0.5) * 1.1, bz = Math.sin(t * 0.7) * 1.1;
    ball.position.set(bx, f(bx, bz, t) + 0.07, bz);
  }
  shape(0.8);
  function frame(t, dt, spin, sp) {
    shapes.forEach(([m]) => {
      const { base: b, rot, seed, k } = m.userData;
      const bob = still ? 0 : Math.sin(t * 0.9 + seed) * 0.12;
      m.position.set(b.x * k, b.y + bob + sp * (1.2 + b.z * 0.4), b.z);
      m.rotation.set(rot.x + (still ? 0 : t * 0.3), rot.y + (still ? 0 : t * 0.45), rot.z);
    });
    rig.position.y = sp * 0.5;
    if (still) return;
    if (!st.spin.dragging) st.spin.y += 0.0015;
    shape(0.8 + t * 0.6);
  }
  return { update() {}, dispose() { solidRO.disconnect(); gl.dispose(); st.dispose(); } };
}

// ---------- Labs: маятник на штативе, честная физика θ(t) = θ0·cos(√(g/L)·t) ----------
export function pendulum(el, { colors, length, g, playing }) {
  const st = stage(el, { fov: 30, camPos: [2.6, 1.2, 6.6], onFrame: frame });
  const { scene, rig, renderer } = st;
  st.spin.y = -0.25;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene.add(new THREE.HemisphereLight(0xffffff, new THREE.Color(colors.floor), 1.2));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(2.5, 5, 3);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 });
  scene.add(key);

  const TOP = 1.35; // точка подвеса (м над столом = длина + запас)
  const metal = new THREE.MeshStandardMaterial({ color: colors.metal, metalness: 0.8, roughness: 0.3 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: 0.18 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.25;
  floor.receiveShadow = true;
  rig.add(floor);

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.7),
    new THREE.MeshStandardMaterial({ color: colors.stand, roughness: 0.5 }));
  base.position.set(-0.75, -1.21, 0);
  base.castShadow = base.receiveShadow = true;
  rig.add(base);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.75, 20), metal);
  rod.position.set(-1.1, -1.17 + 2.75 / 2, 0);
  rod.castShadow = true;
  rig.add(rod);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.2, 16), metal);
  arm.rotation.z = Math.PI / 2;
  arm.position.set(-0.5, TOP, 0);
  arm.castShadow = true;
  rig.add(arm);
  const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), metal);
  clamp.position.set(-1.1, TOP, 0);
  rig.add(clamp);

  const pivot = new THREE.Group();
  pivot.position.set(0, TOP, 0);
  rig.add(pivot);
  const stringGeo = new THREE.CylinderGeometry(0.006, 0.006, 1, 8);
  stringGeo.translate(0, -0.5, 0);
  const string = new THREE.Mesh(stringGeo, new THREE.MeshStandardMaterial({ color: colors.ink }));
  pivot.add(string);
  const bob = new THREE.Mesh(new THREE.SphereGeometry(0.11, 32, 24),
    new THREE.MeshStandardMaterial({ color: colors.bob, metalness: 0.35, roughness: 0.25 }));
  bob.castShadow = true;
  pivot.add(bob);

  // Шкала длины — тонкая линейка рядом с нитью
  const ruler = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1, 0.01),
    new THREE.MeshBasicMaterial({ color: colors.accent, transparent: true, opacity: 0.5 }));
  rig.add(ruler);

  const SCALE = 2.4 / 2; // 2 м нити = 2.4 условных единицы сцены
  const st8 = { length, g, playing: playing && !reducedMotion(), phase: 0 };
  const theta0 = 0.32;
  function place() {
    const Ls = st8.length * SCALE;
    string.scale.y = Ls;
    bob.position.y = -Ls;
    ruler.scale.y = Ls;
    ruler.position.set(0.32, TOP - Ls / 2, 0);
  }
  place();
  pivot.rotation.z = theta0;

  function frame(t, dt) {
    if (!st8.playing) return;
    st8.phase += dt * Math.sqrt(st8.g / st8.length);
    pivot.rotation.z = theta0 * Math.cos(st8.phase);
  }
  return {
    update(p) {
      if (p.length !== st8.length) { st8.length = p.length; place(); }
      st8.g = p.g;
      st8.playing = p.playing;
    },
    dispose: st.dispose,
  };
}

// ---------- Labs: глянцевые лабораторные предметы парят вокруг заголовка ----------
// Колба с жидкостью, пробирка, атом с электронами, магнит, молекула. Следуют за курсором (параллакс).

export function floaters(el, { colors }) {
  const st = stage(el, { fov: 32, camPos: [0, 0, 12], onFrame: frame, drag: false });
  const { scene, rig, renderer } = st;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const key = new THREE.DirectionalLight(0xffffff, 1.2);
  key.position.set(3, 5, 6);
  scene.add(key);

  const clay = (color) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.15 });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.05, transmission: 1, thickness: 0.4, ior: 1.45, clearcoat: 1, transparent: true,
  });

  // Колба Эрленмейера: тело вращения по профилю
  const flask = new THREE.Group();
  const prof = [[0, -1], [0.85, -1], [0.95, -0.9], [0.3, 0.45], [0.28, 0.95], [0.34, 1.02], [0.34, 1.08]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  flask.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 48), glass));
  const liq = [[0, -0.97], [0.82, -0.97], [0.9, -0.88], [0.62, -0.25], [0, -0.25]].map(([x, y]) => new THREE.Vector2(x, y));
  flask.add(new THREE.Mesh(new THREE.LatheGeometry(liq, 48), clay(colors.liquid)));

  // Пробирка с жидкостью
  const tube = new THREE.Group();
  tube.add(new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.8, 8, 24), glass));
  const tl = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.7, 8, 24), clay(colors.liquid2));
  tl.position.y = -0.55;
  tube.add(tl);

  // Атом: ядро и три орбиты с электронами
  const atom = new THREE.Group();
  atom.add(new THREE.Mesh(new THREE.SphereGeometry(0.32, 32, 24), clay(colors.nucleus)));
  const electrons = [];
  for (let i = 0; i < 3; i++) {
    const orbit = new THREE.Group();
    orbit.rotation.set(Math.PI / 2 + i * 0.9, i * 1.1, 0);
    orbit.add(new THREE.Mesh(new THREE.TorusGeometry(1, 0.03, 12, 96), clay(colors.orbit)));
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 16), clay(colors.electron));
    orbit.add(e);
    electrons.push([e, i * 2.1]);
    atom.add(orbit);
  }

  // Подковообразный магнит
  const magnet = new THREE.Group();
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.22, 24, 64, Math.PI), clay(colors.magnet));
  magnet.add(arc);
  [-0.6, 0.6].forEach((x, i) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.7, 32), clay(colors.magnet));
    leg.position.set(x, -0.35, 0);
    magnet.add(leg);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.3, 32), clay(i ? colors.tipN : colors.tipS));
    tip.position.set(x, -0.85, 0);
    magnet.add(tip);
  });

  // Молекула воды: шары и палочки
  const mol = new THREE.Group();
  const o = new THREE.Mesh(new THREE.SphereGeometry(0.42, 32, 24), clay(colors.oxygen));
  mol.add(o);
  [-1, 1].forEach((s) => {
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.26, 32, 24), clay(colors.hydrogen));
    const dir = new THREE.Vector3(s * Math.sin(0.91), -Math.cos(0.91), 0);
    h.position.copy(dir.clone().multiplyScalar(0.8));
    mol.add(h);
    const bond = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.8, 16), clay(colors.bond));
    bond.position.copy(dir.clone().multiplyScalar(0.4));
    bond.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    mol.add(bond);
  });

  // Спираль ДНК: две нити шариков и перекладины
  const dna = new THREE.Group();
  const strandA = clay(colors.dnaA), strandB = clay(colors.dnaB), rung = clay(colors.bond);
  for (let i = 0; i < 16; i++) {
    const a = i * 0.45, y = (i - 7.5) * 0.17;
    const pa = new THREE.Vector3(Math.cos(a) * 0.42, y, Math.sin(a) * 0.42);
    const pb = pa.clone().multiply(new THREE.Vector3(-1, 1, -1));
    [[pa, strandA], [pb, strandB]].forEach(([p, m]) => {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), m);
      b.position.copy(p);
      dna.add(b);
    });
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.84, 8), rung);
    r.position.set(0, y, 0);
    r.rotation.z = Math.PI / 2;
    r.rotation.y = -a;
    dna.add(r);
  }

  // Пузырьки в колбе
  const bubbles = [];
  const bubbleMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0, transmission: 0.9, thickness: 0.1, clearcoat: 1, transparent: true, opacity: 0.85 });
  for (let i = 0; i < 9; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.05 + (i % 3) * 0.025, 12, 10), bubbleMat);
    b.userData = { x: (Math.random() - 0.5) * 0.9, z: (Math.random() - 0.5) * 0.5, off: i / 9 };
    flask.add(b);
    bubbles.push(b);
  }

  // Расстановка: по краям, чтобы центр с текстом оставался свободным
  const items = [
    [flask, [-3.9, 1.3, 0], 0.9, [0.2, 0, -0.25]],
    [atom, [3.9, 1.6, -1], 0.95, [0.4, 0.3, 0]],
    [tube, [-3.5, -2.1, 0.5], 0.8, [0, 0, 0.6]],
    [magnet, [3.6, -2.0, 0], 0.85, [0.3, -0.4, 0.4]],
    [mol, [1.6, -3.3, -2.5], 0.75, [0, 0.4, 0]],
    [dna, [-1.7, -3.2, -2], 0.85, [0.3, 0, 0.5]],
  ];
  items.forEach(([obj, p, s, r], i) => {
    obj.position.set(...p);
    obj.scale.setScalar(s);
    obj.rotation.set(...r);
    obj.userData = { base: new THREE.Vector3(...p), rot: new THREE.Euler(...r), seed: i * 1.7 };
    rig.add(obj);
  });

  // На узких экранах текст занимает середину: предметы уходят в углы сверху и снизу и становятся мельче
  const NARROW = [[-1.35, 2.9], [1.4, 2.75], [-1.45, -2.95], [1.45, -2.85], [0.1, -3.35], [-0.2, 3.4]];
  const fit = () => {
    const narrow = el.clientWidth < 720;
    items.forEach(([obj, , s], i) => {
      const b = obj.userData.base;
      obj.userData.cur = narrow ? new THREE.Vector3(NARROW[i][0], NARROW[i][1], b.z) : b.clone();
      obj.scale.setScalar(s * (narrow ? 0.5 : 1));
    });
  };
  fit();
  const ro = new ResizeObserver(fit);
  ro.observe(el);

  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  const onMove = (e) => { mouse.tx = e.clientX / window.innerWidth - 0.5; mouse.ty = e.clientY / window.innerHeight - 0.5; };
  window.addEventListener("pointermove", onMove, { passive: true });
  const still = reducedMotion();

  function frame(t, dt, spin, sp) {
    mouse.x += (mouse.tx - mouse.x) * 0.05;
    mouse.y += (mouse.ty - mouse.y) * 0.05;
    const k = still ? 0 : 1;
    items.forEach(([obj]) => {
      const { cur, rot, seed } = obj.userData;
      obj.position.set(
        cur.x + mouse.x * 0.8 * (1 + cur.z * 0.2),
        cur.y + k * Math.sin(t * 0.9 + seed) * 0.18 - mouse.y * 0.6 + sp * (3 + cur.z * 0.8),
        cur.z,
      );
      obj.rotation.set(rot.x + k * Math.sin(t * 0.5 + seed) * 0.15, rot.y + k * t * 0.25, rot.z);
    });
    bubbles.forEach((b) => {
      const p = ((t * 0.35 * (k || 0.0001)) + b.userData.off) % 1; // от поверхности жидкости до горлышка
      b.position.set(b.userData.x * (1 - p * 0.75), -0.3 + p * 1.35, b.userData.z * (1 - p));
      b.visible = k > 0;
    });
    electrons.forEach(([e, off]) => {
      const a = t * 2.2 * k + off;
      e.position.set(Math.cos(a), Math.sin(a), 0);
    });
  }
  return {
    update() {},
    dispose() { window.removeEventListener("pointermove", onMove); ro.disconnect(); env.dispose(); pmrem.dispose(); st.dispose(); },
  };
}

// ---------- IELTS v3: объёмный знак DI и флаги стран, куда едут учиться с IELTS ----------
// Контур книги и буквы — те же кривые, что в public/ielts-logo.svg (viewBox 512).
const DI_BOOK = "M39 63H150C204 63 244 98 256 155C268 98 308 63 362 63H473Q483 63 483 73V383Q483 393 473 393H370L327 446Q320 454 313 446L254 393H39Q29 393 29 383V73Q29 63 39 63Z";
const DI_LETTERS = "M 195.4 344.0 L 114.4 344.0 L 114.4 157.0 L 195.4 157.0 Q 227.5 157.0 249.2 167.1 Q 271.0 177.1 282.2 197.8 Q 293.5 218.4 293.5 250.5 L 293.5 250.5 Q 293.5 282.3 282.2 303.1 Q 271.0 323.9 249.2 333.9 Q 227.5 344.0 195.4 344.0 L 195.4 344.0 Z M 174.5 201.8 L 174.5 299.2 L 194.3 299.2 Q 204.1 299.2 211.3 296.4 Q 218.5 293.7 223.1 288.6 Q 227.7 283.4 229.9 275.8 Q 232.1 268.2 232.1 258.7 L 232.1 258.7 L 232.1 242.3 Q 232.1 232.8 229.9 225.2 Q 227.7 217.6 223.1 212.4 Q 218.5 207.3 211.3 204.6 Q 204.1 201.8 194.3 201.8 L 194.3 201.8 L 174.5 201.8 Z M 397.6 344.0 L 337.5 344.0 L 337.5 157.0 L 397.6 157.0 L 397.6 344.0 Z";

// Флаги рисуются на холсте: круглая монета, текстура на лицевой грани.
function flagTexture(kind) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  const union = (x, y, w, h) => {
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.fillStyle = "#012169"; g.fillRect(x, y, w, h);
    const diag = (col, lw) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y + h); g.moveTo(x + w, y); g.lineTo(x, y + h); g.stroke(); };
    diag("#fff", h * 0.2); diag("#C8102E", h * 0.07);
    g.fillStyle = "#fff"; g.fillRect(x + w / 2 - h * 0.17, y, h * 0.34, h); g.fillRect(x, y + h * 0.33, w, h * 0.34);
    g.fillStyle = "#C8102E"; g.fillRect(x + w / 2 - h * 0.1, y, h * 0.2, h); g.fillRect(x, y + h * 0.4, w, h * 0.2);
    g.restore();
  };
  const star = (cx, cy, r, n = 5) => {
    g.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / n, rr = i % 2 ? r * 0.45 : r;
      g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    g.closePath(); g.fill();
  };
  if (kind === "uk") union(-64, 0, 384, 256);
  if (kind === "us") {
    for (let i = 0; i < 13; i++) { g.fillStyle = i % 2 ? "#fff" : "#B22234"; g.fillRect(0, (i * 256) / 13, 256, 256 / 13 + 1); }
    g.fillStyle = "#3C3B6E"; g.fillRect(0, 0, 124, 138);
    g.fillStyle = "#fff";
    for (let r = 0; r < 5; r++) for (let k = 0; k < 5; k++) star(14 + k * 24 + (r % 2) * 10, 16 + r * 26, 6);
  }
  if (kind === "ca") {
    g.fillStyle = "#fff"; g.fillRect(0, 0, 256, 256);
    g.fillStyle = "#D80621"; g.fillRect(0, 0, 64, 256); g.fillRect(192, 0, 64, 256);
    const leaf = [[0, -70], [12, -46], [30, -54], [24, -14], [52, -40], [58, -26], [82, -32], [72, -4], [84, 2], [44, 32], [50, 50], [6, 44], [6, 78], [-6, 78], [-6, 44], [-50, 50], [-44, 32], [-84, 2], [-72, -4], [-82, -32], [-58, -26], [-52, -40], [-24, -14], [-30, -54], [-12, -46]];
    g.beginPath(); leaf.forEach(([x, y]) => g.lineTo(128 + x * 0.78, 124 + y * 0.78)); g.closePath(); g.fill();
  }
  if (kind === "au") {
    g.fillStyle = "#012169"; g.fillRect(0, 0, 256, 256);
    union(34, 52, 112, 76);
    g.fillStyle = "#fff";
    star(90, 196, 22, 7); star(196, 70, 11, 7); star(222, 132, 11, 7); star(196, 206, 12, 7); star(166, 120, 10, 7); star(206, 156, 6);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function ieltsFlags(el, { colors }) {
  const st = stage(el, { fov: 30, camPos: [0, 0, 11], onFrame: frame, drag: false });
  const { scene, rig, renderer } = st;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  scene.environmentIntensity = 0.6;
  renderer.toneMapping = THREE.NeutralToneMapping;
  const key = new THREE.DirectionalLight(0xfff6ea, 1.6);
  key.position.set(-3, 5, 6);
  scene.add(key);
  const mat = (color, rough = 0.5, cc = 0.3) => new THREE.MeshPhysicalMaterial({ color, roughness: rough, clearcoat: cc, clearcoatRoughness: 0.35 });

  // Знак: книга-реплика с выпуклыми буквами DI
  const loader = new SVGLoader();
  const shapes = (d) => loader.parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${d}"/></svg>`).paths.flatMap((p) => SVGLoader.createShapes(p));
  const logo = new THREE.Group();
  const art = new THREE.Group();
  art.scale.set(1, -1, 1);
  art.add(new THREE.Mesh(new THREE.ExtrudeGeometry(shapes(DI_BOOK), { depth: 44, bevelEnabled: true, bevelThickness: 10, bevelSize: 8, bevelSegments: 8, curveSegments: 40 }), mat(colors.brand, 0.55, 0.25)));
  const letters = new THREE.Mesh(new THREE.ExtrudeGeometry(shapes(DI_LETTERS), { depth: 14, bevelEnabled: true, bevelThickness: 4, bevelSize: 3, bevelSegments: 6, curveSegments: 24 }), mat(colors.paper, 0.45, 0.4));
  letters.position.z = 56;
  art.add(letters);
  art.position.set(-256, 262, -30);
  logo.add(art);
  logo.scale.setScalar(2.6 / 512);
  rig.add(logo);

  // Флаги-монеты вокруг знака
  const FLAGS = [
    ["uk", [-2.05, 1.5, 0.5], 0.6],
    ["us", [2.05, 1.7, -0.3], 0.52],
    ["ca", [2.15, -1.3, 0.6], 0.56],
    ["au", [-2.0, -1.6, -0.1], 0.5],
  ];
  const edge = mat(colors.paper, 0.6, 0.1);
  const coins = FLAGS.map(([kind, pos, r], i) => {
    const face = new THREE.MeshStandardMaterial({ map: flagTexture(kind), roughness: 0.55, envMapIntensity: 0.35 });
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.16, 64), [edge, face, face]);
    coin.rotation.x = Math.PI / 2;
    const holder = new THREE.Group();
    holder.position.set(...pos);
    holder.add(coin);
    holder.scale.setScalar(0.001);
    rig.add(holder);
    return { holder, coin, base: pos, phase: i * 1.7, delay: 0.25 + i * 0.12 };
  });

  // Наклон за курсором (мягко), без перехвата прокрутки
  const tilt = { x: 0, y: 0, tx: 0, ty: 0 };
  const onMove = (e) => {
    const r = el.getBoundingClientRect();
    tilt.ty = ((e.clientX - r.left) / r.width - 0.5) * 0.5;
    tilt.tx = ((e.clientY - r.top) / r.height - 0.5) * 0.35;
  };
  window.addEventListener("pointermove", onMove, { passive: true });
  const still = reducedMotion();
  const ease = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
  const back = (x) => { const c1 = 1.7, c3 = c1 + 1; const k = Math.min(1, Math.max(0, x)); return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); };

  function frame(t, dt, spin, sp) {
    tilt.x += (tilt.tx - tilt.x) * 0.06;
    tilt.y += (tilt.ty - tilt.y) * 0.06;
    const m = still ? 0 : 1;
    logo.rotation.set(-0.12 + tilt.x, -0.35 + tilt.y + Math.sin(t * 0.6) * 0.12 * m, Math.sin(t * 0.5) * 0.03 * m);
    logo.position.y = Math.sin(t * 1.1) * 0.08 * m - sp * 0.6;
    logo.scale.setScalar((2.6 / 512) * (still ? 1 : ease(t / 0.9)));
    coins.forEach((c) => {
      const k = still ? 1 : back((t - c.delay) / 0.7);
      c.holder.scale.setScalar(Math.max(0.001, k));
      const spread = 1 + Math.max(0, sp) * 0.35;
      c.holder.position.set(c.base[0] * spread, c.base[1] * spread + Math.sin(t * 1.3 + c.phase) * 0.14 * m, c.base[2]);
      c.coin.rotation.z = Math.sin(t * 0.8 + c.phase) * 0.35 * m + tilt.y;
      c.coin.rotation.x = Math.PI / 2 + Math.sin(t * 0.7 + c.phase) * 0.18 * m - tilt.x;
    });
  }
  return {
    update() {},
    dispose() {
      window.removeEventListener("pointermove", onMove);
      coins.forEach((c) => c.coin.material[1].map.dispose());
      env.dispose(); pmrem.dispose(); st.dispose();
    },
  };
}

// ---------- SAT v3: доска с параболой мелом, объёмный знак DS и жёлтый блок (по мотивам шаблона Canva) ----------
const DS_LETTERS = "M 139.6 344.0 L 58.6 344.0 L 58.6 157.0 L 139.6 157.0 Q 171.6 157.0 193.4 167.1 Q 215.1 177.1 226.4 197.8 Q 237.7 218.4 237.7 250.5 L 237.7 250.5 Q 237.7 282.3 226.4 303.1 Q 215.1 323.9 193.4 333.9 Q 171.6 344.0 139.6 344.0 L 139.6 344.0 Z M 118.6 201.8 L 118.6 299.2 L 138.5 299.2 Q 148.2 299.2 155.5 296.4 Q 162.7 293.7 167.3 288.6 Q 171.9 283.4 174.1 275.8 Q 176.2 268.2 176.2 258.7 L 176.2 258.7 L 176.2 242.3 Q 176.2 232.8 174.1 225.2 Q 171.9 217.6 167.3 212.4 Q 162.7 207.3 155.5 204.6 Q 148.2 201.8 138.5 201.8 L 138.5 201.8 L 118.6 201.8 Z M 372.5 347.2 L 372.5 347.2 Q 353.5 347.2 337.1 344.4 Q 320.7 341.6 308.3 334.8 Q 295.8 328.0 288.8 315.8 Q 281.7 303.7 281.7 285.2 L 281.7 285.2 Q 281.7 284.7 281.7 283.8 Q 281.7 282.8 281.9 281.8 L 281.9 281.8 L 337.8 281.8 Q 337.5 282.8 337.5 283.8 Q 337.5 284.7 337.5 285.5 L 337.5 285.5 Q 337.5 293.5 341.2 297.8 Q 345.0 302.1 351.8 303.5 Q 358.6 305.0 367.2 305.0 L 367.2 305.0 Q 370.4 305.0 374.0 304.9 Q 377.6 304.7 380.9 304.1 Q 384.3 303.4 387.1 302.1 Q 389.9 300.7 391.5 298.5 Q 393.1 296.2 393.1 292.7 L 393.1 292.7 Q 393.1 287.6 388.5 284.7 Q 384.0 281.8 376.2 279.6 Q 368.5 277.5 358.9 275.6 Q 349.3 273.7 338.8 271.2 Q 328.4 268.7 318.8 264.7 Q 309.2 260.7 301.4 254.4 Q 293.7 248.1 289.2 238.6 Q 284.6 229.1 284.6 215.8 L 284.6 215.8 Q 284.6 199.7 291.3 188.5 Q 298.0 177.3 309.6 170.4 Q 321.2 163.4 336.0 160.2 Q 350.9 157.0 367.2 157.0 L 367.2 157.0 Q 383.7 157.0 398.3 160.3 Q 412.8 163.7 424.1 170.6 Q 435.3 177.6 441.7 188.3 Q 448.1 198.9 448.4 213.6 L 448.4 213.6 L 448.4 216.8 L 393.1 216.8 L 393.1 215.8 Q 393.1 211.0 390.7 206.7 Q 388.3 202.4 383.1 199.7 Q 377.8 197.1 369.3 197.1 L 369.3 197.1 Q 361.3 197.1 355.8 198.7 Q 350.3 200.3 347.7 203.1 Q 345.0 205.9 345.0 209.1 L 345.0 209.1 Q 345.0 214.2 349.5 217.4 Q 354.1 220.6 361.8 222.7 Q 369.6 224.9 379.2 226.7 Q 388.8 228.6 399.2 230.9 Q 409.6 233.1 419.3 236.9 Q 428.9 240.6 436.6 246.6 Q 444.4 252.6 448.9 261.5 Q 453.4 270.3 453.4 283.1 L 453.4 283.1 Q 453.4 305.8 442.9 320.0 Q 432.3 334.1 414.0 340.7 Q 395.7 347.2 372.5 347.2 Z";

function roundedRect(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

export function satBoard(el, { colors }) {
  const st = stage(el, { fov: 30, camPos: [0, 0, 9.4], onFrame: frame, drag: false });
  const { scene, rig, renderer } = st;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  scene.environmentIntensity = 0.55;
  renderer.toneMapping = THREE.NeutralToneMapping;
  const key = new THREE.DirectionalLight(0xfff6ea, 1.5);
  key.position.set(-3, 5, 6);
  scene.add(key);
  const mat = (color, rough = 0.55, cc = 0.25) => new THREE.MeshPhysicalMaterial({ color, roughness: rough, clearcoat: cc, clearcoatRoughness: 0.4 });

  // Доска: холст с мелом, парабола дорисовывается кадр за кадром
  const W = 3.5, H = 2.7;
  const cv = document.createElement("canvas");
  cv.width = 1024; cv.height = Math.round(1024 * H / W);
  const g = cv.getContext("2d");
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.repeat.set(1 / W, 1 / H);
  tex.offset.set(0.5, 0.5);
  const CW = cv.width, CH = cv.height;
  const ox = CW * 0.38, oy = CH * 0.6, unit = CW * 0.055; // начало координат и шаг сетки
  const P = (x, y) => [ox + x * unit, oy - y * unit * 0.42];
  const chalk = "rgba(244, 244, 236, 0.9)";
  const DUST = Array.from({ length: 900 }, () => [Math.random() * CW, Math.random() * CH, 2 + Math.random() * 3, 1 + Math.random() * 2, Math.random() * 0.035]);
  function paint(k) { // k: 0..1 — доля нарисованного
    g.fillStyle = colors.board; g.fillRect(0, 0, CW, CH);
    DUST.forEach(([x, y, w, h, a]) => { g.fillStyle = `rgba(255,255,255,${a})`; g.fillRect(x, y, w, h); }); // меловая пыль
    g.strokeStyle = chalk; g.fillStyle = chalk; g.lineCap = "round"; g.lineJoin = "round";
    const axes = Math.min(1, k * 3);
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(CW * 0.08, oy); g.lineTo(CW * 0.08 + (CW * 0.62) * axes, oy);
    g.moveTo(ox, CH * 0.93); g.lineTo(ox, CH * 0.93 - CH * 0.86 * axes); g.stroke();
    for (let i = -5; i <= 5; i++) if (i) { const [x] = P(i, 0); g.beginPath(); g.moveTo(x, oy - 7); g.lineTo(x, oy + 7); g.stroke(); }
    const curve = Math.max(0, Math.min(1, (k - 0.25) / 0.5));
    if (curve > 0) {
      g.lineWidth = 7; g.strokeStyle = colors.chalkHi;
      g.beginPath();
      const x0 = -3.1, x1 = 3.1;
      for (let i = 0; i <= 120 * curve; i++) {
        const x = x0 + (x1 - x0) * (i / 120);
        const [px, py] = P(x, 2 * x * x - 8);
        if (i) g.lineTo(px, py); else g.moveTo(px, py);
      }
      g.stroke();
    }
    const labels = Math.max(0, Math.min(1, (k - 0.7) / 0.3));
    if (labels > 0) {
      g.globalAlpha = labels;
      g.font = "italic 600 52px Georgia, serif"; g.fillStyle = chalk;
      g.fillText("f(x) = 2x² − 8", CW * 0.6, CH * 0.2);
      g.font = "italic 40px Georgia, serif";
      g.fillText("x = ±2", CW * 0.72, CH * 0.36);
      [[-2, 0], [2, 0], [0, -8]].forEach(([x, y]) => { const [px, py] = P(x, y); g.beginPath(); g.arc(px, py, 9, 0, Math.PI * 2); g.fillStyle = colors.dot; g.fill(); });
      g.fillStyle = chalk; g.font = "34px Georgia, serif";
      g.fillText("(0, −8)", ox + 18, P(0, -8)[1] + 8);
      g.globalAlpha = 1;
    }
    tex.needsUpdate = true;
  }
  const board = new THREE.Mesh(
    new THREE.ExtrudeGeometry(roundedRect(W, H, 0.22), { depth: 0.12, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 4, curveSegments: 16 }),
    [new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }), mat(colors.boardEdge, 0.7, 0)],
  );
  board.position.set(0.35, 0.25, 0);
  const slab = new THREE.Mesh(new THREE.ExtrudeGeometry(roundedRect(0.9, 1.7, 0.12), { depth: 0.2, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 4 }), mat(colors.yellow, 0.6, 0.1));
  slab.position.set(0.35 + W / 2 + 0.1, -0.15, -0.35);

  // Знак DS
  const loader = new SVGLoader();
  const shapes = (d) => loader.parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${d}"/></svg>`).paths.flatMap((p) => SVGLoader.createShapes(p));
  const logo = new THREE.Group();
  const art = new THREE.Group();
  art.scale.set(1, -1, 1);
  art.add(new THREE.Mesh(new THREE.ExtrudeGeometry(shapes(DI_BOOK), { depth: 44, bevelEnabled: true, bevelThickness: 10, bevelSize: 8, bevelSegments: 8, curveSegments: 40 }), mat(colors.brand, 0.5, 0.3)));
  const letters = new THREE.Mesh(new THREE.ExtrudeGeometry(shapes(DS_LETTERS), { depth: 14, bevelEnabled: true, bevelThickness: 4, bevelSize: 3, bevelSegments: 6, curveSegments: 24 }), mat(colors.paper, 0.45, 0.4));
  letters.position.z = 56;
  art.add(letters);
  art.position.set(-256, 262, -30);
  logo.add(art);
  const LOGO = 1.55 / 512;
  logo.position.set(-1.45, -1.2, 0.7);

  const group = new THREE.Group();
  group.add(board, slab, logo);
  rig.add(group);

  const tilt = { x: 0, y: 0, tx: 0, ty: 0 };
  const onMove = (e) => {
    const r = el.getBoundingClientRect();
    tilt.ty = ((e.clientX - r.left) / r.width - 0.5) * 0.4;
    tilt.tx = ((e.clientY - r.top) / r.height - 0.5) * 0.25;
  };
  window.addEventListener("pointermove", onMove, { passive: true });
  const still = reducedMotion();
  const back = (x) => { const k = Math.min(1, Math.max(0, x)); return 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2); };
  let drawn = -1;
  paint(still ? 1 : 0);

  function frame(t, dt, spin, sp) {
    tilt.x += (tilt.tx - tilt.x) * 0.06;
    tilt.y += (tilt.ty - tilt.y) * 0.06;
    const m = still ? 0 : 1;
    group.rotation.set(0.05 + tilt.x, -0.22 + tilt.y, 0);
    group.position.y = -sp * 0.5;
    board.position.y = 0.25 + Math.sin(t * 0.8) * 0.04 * m;
    slab.position.y = -0.15 + Math.sin(t * 0.8 + 1) * 0.07 * m;
    logo.scale.setScalar(LOGO * (still ? 1 : Math.max(0.001, back((t - 0.5) / 0.8))));
    logo.rotation.set(Math.sin(t * 0.9) * 0.05 * m, 0.25 + Math.sin(t * 0.6) * 0.15 * m, Math.sin(t * 0.7) * 0.04 * m);
    logo.position.y = -1.2 + Math.sin(t * 1.2) * 0.08 * m;
    if (!still) {
      const k = Math.min(1, Math.max(0, (t - 0.3) / 2.6));
      const q = Math.round(k * 60);
      if (q !== drawn) { drawn = q; paint(k); }
    }
  }
  return {
    update() {},
    dispose() { window.removeEventListener("pointermove", onMove); tex.dispose(); env.dispose(); pmrem.dispose(); st.dispose(); },
  };
}

// ---------- SAT: «Решите в 3D» — график функции, цилиндр, диагональ коробки ----------
// params: { task: "fn" | "cyl" | "box", a, b, c, value, step, solved, colors }. Модель можно вращать мышью или пальцем.
function textSprite(text, color) {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 128;
  const g = c.getContext("2d");
  g.font = "600 64px Geologica, system-ui, sans-serif";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.lineWidth = 10; g.strokeStyle = "rgba(255,255,255,0.95)"; g.strokeText(text, 128, 64);
  g.fillStyle = color; g.fillText(text, 128, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.scale.set(0.62, 0.31, 1);
  s.renderOrder = 10;
  return s;
}

export function mathLab(el, params) {
  const C = params.colors;
  const st = stage(el, { fov: 35, camPos: [0, 0.9, 7.2], onFrame: frame, drag: true });
  const { scene, rig, renderer, spin } = st;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  scene.environmentIntensity = 0.6;
  renderer.toneMapping = THREE.NeutralToneMapping;
  const key = new THREE.DirectionalLight(0xffffff, 1.3);
  key.position.set(-3, 5, 5);
  scene.add(key);
  const mat = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, clearcoat: 0.3, ...o });
  const glass = new THREE.MeshStandardMaterial({ color: 0xdfe8fb, roughness: 0.15, metalness: 0, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
  const rod = (a, b, r, m) => { // цилиндр-«палочка» между двумя точками
    const d = new THREE.Vector3().subVectors(b, a);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 12), m);
    mesh.position.copy(a).addScaledVector(d, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    return mesh;
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // 1. Цилиндр радиуса 3: вода поднимается до выбранной высоты
  const cyl = new THREE.Group();
  const U = 0.24; // мировая длина одной единицы высоты
  const HMAX = 12;
  const R = 1.05;
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(R, R, HMAX * U, 64, 1, true), glass);
  cyl.add(shell);
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.06, 64), mat(C.navy));
  floor.position.y = -(HMAX * U) / 2 - 0.03;
  cyl.add(floor);
  const water = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.97, R * 0.97, 1, 64), mat(C.accent, { transparent: true, opacity: 0.82, roughness: 0.2 }));
  cyl.add(water);
  const top = new THREE.Mesh(new THREE.CircleGeometry(R * 0.97, 64), mat(C.yellow, { transparent: true, opacity: 0.9 }));
  top.rotation.x = -Math.PI / 2;
  cyl.add(top);
  for (let i = 0; i <= HMAX; i++) { // линейка с делениями
    const tick = new THREE.Mesh(new THREE.BoxGeometry(i % 2 ? 0.12 : 0.22, 0.02, 0.02), mat(C.navy));
    tick.position.set(R + 0.2 + (i % 2 ? 0 : 0.05), -(HMAX * U) / 2 + i * U, 0);
    cyl.add(tick);
  }
  cyl.add(rod(V(R + 0.14, -(HMAX * U) / 2, 0), V(R + 0.14, (HMAX * U) / 2, 0), 0.015, mat(C.navy)));
  const rLabel = textSprite("r = 3", C.navy);
  rLabel.position.set(0, -(HMAX * U) / 2 - 0.35, R * 0.6);
  cyl.add(rLabel);
  const hLabel = textSprite("h", C.coral);
  cyl.add(hLabel);
  let waterH = 1;

  // 3. Коробка 3 × 4 × 12: диагональ основания 5, затем пространственная 13
  const box = new THREE.Group();
  const BS = 0.26;
  const [bx, by, bz] = [4 * BS, 3 * BS, 12 * BS];
  const boxGeo = new THREE.BoxGeometry(bx, by, bz);
  box.add(new THREE.Mesh(boxGeo, mat(C.accent, { transparent: true, opacity: 0.12, depthWrite: false })));
  box.add(new THREE.LineSegments(new THREE.EdgesGeometry(boxGeo), new THREE.LineBasicMaterial({ color: C.navy })));
  const A = V(-bx / 2, -by / 2, bz / 2), Cb = V(bx / 2, -by / 2, -bz / 2), G = V(bx / 2, by / 2, -bz / 2);
  const diag1 = rod(A, Cb, 0.03, mat(C.yellow));
  const diag2 = rod(A, G, 0.035, mat(C.coral));
  box.add(diag1, diag2);
  const lab = (t, p, c) => { const s = textSprite(t, c); s.position.copy(p); box.add(s); return s; };
  lab("4", V(0, -by / 2 - 0.2, bz / 2 + 0.1), C.navy);
  lab("3", V(-bx / 2 - 0.25, 0, bz / 2), C.navy);
  lab("12", V(bx / 2 + 0.3, -by / 2, 0), C.navy);
  const l5 = lab("5", V(-0.15, -by / 2 + 0.05, 0.2), C.ink);
  const l13 = lab("13", V(0.15, 0.15, -0.3), C.coral);
  box.rotation.set(0.3, -0.75, 0);
  box.position.y = 0.1;
  let d1 = 0, d2 = 0;


  // 4. Функция f(x) = ax² + bx + c: график рисуется трубкой слева направо, корни и вершина отмечены
  const fnG = new THREE.Group();
  const FX = 0.48, FY = 0.2, XR = 5, YR = 9;
  fnG.add(rod(V(-XR * FX, 0, 0), V(XR * FX, 0, 0), 0.016, mat(C.navy)));
  fnG.add(rod(V(0, -YR * FY, 0), V(0, YR * FY, 0), 0.016, mat(C.navy)));
  for (let i = -XR; i <= XR; i++) if (i) {
    const tk = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.12, 0.018), mat(C.navy));
    tk.position.set(i * FX, 0, 0); fnG.add(tk);
    if (i % 2 === 0) { const l = textSprite(String(i), C.navy); l.scale.multiplyScalar(0.5); l.position.set(i * FX, -0.2, 0); fnG.add(l); }
  }
  for (let j = -8; j <= 8; j += 4) if (j) { const l = textSprite(String(j), C.navy); l.scale.multiplyScalar(0.5); l.position.set(-0.28, j * FY, 0); fnG.add(l); }
  const fgrid = new THREE.GridHelper(XR * 2 * FX, 20, C.gridA, C.gridB);
  fgrid.rotation.x = Math.PI / 2; fgrid.position.z = -0.25; fgrid.scale.y = (YR * FY) / (XR * FX);
  fgrid.material.transparent = true; fgrid.material.opacity = 0.3;
  fnG.add(fgrid);
  const curveHolder = new THREE.Group();
  fnG.add(curveHolder);
  const marks = new THREE.Group();
  fnG.add(marks);
  const curveMat = mat(C.accent, { clearcoat: 0.8 });
  let tubes = [], fnKey = "", fnDraw = 1;
  function buildFn({ a, b, c }) {
    curveHolder.children.forEach((m) => m.geometry.dispose());
    curveHolder.clear();
    marks.children.forEach((m) => { if (m.geometry) m.geometry.dispose(); });
    marks.clear();
    const f = (x) => a * x * x + b * x + c;
    const runs = []; let cur = [];
    for (let i = 0; i <= 400; i++) {
      const x = -XR + (2 * XR * i) / 400, y = f(x);
      if (Math.abs(y) <= YR) cur.push(V(x * FX, y * FY, 0));
      else if (cur.length) { runs.push(cur); cur = []; }
    }
    if (cur.length) runs.push(cur);
    tubes = runs.filter((r) => r.length > 1).map((r) => {
      const segs = Math.max(8, r.length * 2);
      const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(r), segs, 0.05, 10), curveMat);
      m.userData.full = m.geometry.index.count;
      curveHolder.add(m);
      return m;
    });
    const dotAt = (x, y, color) => { if (Math.abs(x) > XR || Math.abs(y) > YR) return; const d = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 18), mat(color, { clearcoat: 1 })); d.position.set(x * FX, y * FY, 0.02); d.scale.setScalar(0.001); marks.add(d); };
    if (a !== 0) {
      const disc = b * b - 4 * a * c;
      if (disc >= 0) [(-b - Math.sqrt(disc)) / (2 * a), (-b + Math.sqrt(disc)) / (2 * a)].forEach((x) => dotAt(x, 0, C.coral));
      const vx = -b / (2 * a); dotAt(vx, f(vx), C.yellow);
    } else if (b !== 0) dotAt(-c / b, 0, C.coral);
    dotAt(0, c, C.green);
    fnDraw = still ? 1 : 0;
  }
  const groups = { cyl, box, fn: fnG };
  Object.values(groups).forEach((g0) => rig.add(g0));
  let p = { ...params };
  const still = reducedMotion();
  let swap = 1; // 0..1 — появление модели при смене задачи

  // Камера отъезжает так, чтобы модель целиком помещалась при любом соотношении сторон
  const FIT = { fn: [5.4, 4.2], cyl: [3.6, 3.8], box: [4.8, 4.6] };
  const camDir = new THREE.Vector3(0, 0.9, 7.2).normalize();
  function frame(t, dt) {
    const [fw, fh] = FIT[p.task];
    const tan = Math.tan(THREE.MathUtils.degToRad(st.camera.fov / 2));
    const dist = Math.max(fh / (2 * tan), fw / (2 * tan * st.camera.aspect)) * 1.08;
    st.camera.position.copy(camDir).multiplyScalar(dist);
    st.camera.lookAt(0, 0, 0);
    swap = still ? 1 : Math.min(1, swap + dt * 3.2);
    const k = 1 - Math.pow(1 - swap, 3);
    Object.entries(groups).forEach(([name, g0]) => {
      g0.visible = name === p.task;
      if (g0.visible) g0.scale.setScalar(0.94 + 0.06 * k);
    });
    const ease = still ? 1 : Math.min(1, dt * 7);
    if (p.task === "cyl") {
      waterH += (p.value - waterH) * ease;
      const h = Math.max(0.02, waterH * U);
      water.scale.y = h;
      water.position.y = -(HMAX * U) / 2 + h / 2;
      top.position.y = -(HMAX * U) / 2 + h + 0.002;
      top.material.color.set(p.solved ? C.green : C.yellow);
      hLabel.position.set(R + 0.6, -(HMAX * U) / 2 + h, 0);
    }
    if (p.task === "fn") {
      const k2 = `${p.a},${p.b},${p.c}`;
      if (k2 !== fnKey) { fnKey = k2; buildFn(p); }
      fnDraw = still ? 1 : Math.min(1, fnDraw + dt / 0.9);
      const total = tubes.reduce((n, m) => n + m.userData.full, 0);
      let left = Math.floor((1 - Math.pow(1 - fnDraw, 2)) * total);
      tubes.forEach((m) => { const n = Math.min(m.userData.full, Math.max(0, left)); m.geometry.setDrawRange(0, n - (n % 3)); left -= m.userData.full; });
      marks.children.forEach((d, i) => d.scale.setScalar(Math.max(0.001, Math.min(1, (fnDraw - 0.6 - i * 0.08) * 4))));
    }
    if (p.task === "box") {
      d1 += ((p.step >= 1 ? 1 : 0) - d1) * ease;
      d2 += ((p.step >= 2 ? 1 : 0) - d2) * ease;
      diag1.scale.set(1, Math.max(0.001, d1), 1);
      diag1.position.copy(A).addScaledVector(new THREE.Vector3().subVectors(Cb, A), d1 / 2);
      diag2.scale.set(1, Math.max(0.001, d2), 1);
      diag2.position.copy(A).addScaledVector(new THREE.Vector3().subVectors(G, A), d2 / 2);
      l5.visible = d1 > 0.95; l13.visible = d2 > 0.95;
    }
  }
  return {
    update(next) {
      if (next.task !== p.task) { swap = 0; spin.y = 0; spin.x = 0; }
      p = { ...next };
    },
    dispose() { env.dispose(); pmrem.dispose(); st.dispose(); },
  };
}

// ---------- DaraIELTS: «наклейки» с игрушечными 3D-предметами (книга, шапка на книгах, флаги, яблоко) ----------
// Общая обвязка: свет и блики как у ieltsFlags, мягкий наклон за курсором, появление «с пружиной».
function toy(el, { camZ = 7, fov = 30 }, frame) {
  const tilt = { x: 0, y: 0, tx: 0, ty: 0 };
  const still = reducedMotion();
  const st = stage(el, {
    fov, camPos: [0, 0, camZ], drag: false,
    onFrame: (t, dt, spin, sp) => {
      tilt.x += (tilt.tx - tilt.x) * 0.06;
      tilt.y += (tilt.ty - tilt.y) * 0.06;
      frame(still ? 2.5 : t, dt, sp);
    },
  });
  const { scene, renderer } = st;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  scene.environmentIntensity = 0.75;
  renderer.toneMapping = THREE.NeutralToneMapping;
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(-3, 5, 6);
  scene.add(key);
  const onMove = (e) => {
    const r = el.getBoundingClientRect();
    tilt.ty = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2)) * 0.3;
    tilt.tx = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - 0.5) * 2)) * 0.2;
  };
  window.addEventListener("pointermove", onMove, { passive: true });
  const mat = (color, rough = 0.5, cc = 0.3, extra = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: rough, clearcoat: cc, clearcoatRoughness: 0.35, ...extra });
  const textures = [];
  return {
    st, rig: st.rig, mat, tilt, still, textures,
    // 0 → 1 с перелётом: появление предмета
    pop: (x) => { const c1 = 1.7, c3 = c1 + 1, k = Math.min(1, Math.max(0, x)); return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); },
    ease: (x) => { const k = Math.min(1, Math.max(0, x)); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; },
    handle: {
      update() {},
      dispose() {
        window.removeEventListener("pointermove", onMove);
        textures.forEach((x) => x.dispose());
        env.dispose(); pmrem.dispose(); st.dispose();
      },
    },
  };
}

// Британский флаг целиком (2:1) — для разворота книги и полотнищ
function ukCanvasTexture(w = 512, h = 256) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  g.fillStyle = "#012169"; g.fillRect(0, 0, w, h);
  const diag = (col, lw) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke(); };
  diag("#fff", h * 0.2); diag("#C8102E", h * 0.067);
  g.fillStyle = "#fff"; g.fillRect(w / 2 - h * 0.167, 0, h * 0.333, h); g.fillRect(0, h * 0.333, w, h * 0.333);
  g.fillStyle = "#C8102E"; g.fillRect(w / 2 - h * 0.1, 0, h * 0.2, h); g.fillRect(0, h * 0.4, w, h * 0.2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const TOY = { blue: 0x0059f4, blue2: 0x8db4ff, navy: 0x13214a, paper: 0xf7f9fc, tassel: 0x5b9bff, red: 0xe23b3b, stem: 0x6b4a2b, pole: 0xdfe6f2 };

// Академическая шапка: «шапочка», квадратная доска, пуговица и кисточка на шарнире
function makeCap(T, size = 1) {
  const cap = new THREE.Group();
  const navy = T.mat(TOY.navy, 0.55, 0.4);
  const skull = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.68, 0.42, 48), navy);
  skull.position.y = 0.21;
  const board = new THREE.Mesh(new RoundedBoxGeometry(1.9, 0.08, 1.9, 3, 0.03), navy);
  board.position.y = 0.46;
  board.rotation.y = Math.PI / 4;
  const button = new THREE.Mesh(new THREE.SphereGeometry(0.07, 20, 12), T.mat(TOY.tassel, 0.4, 0.6));
  button.position.y = 0.52;
  const tasselMat = T.mat(TOY.tassel, 0.45, 0.3);
  const corner = new THREE.Vector3(1.9 * Math.SQRT1_2, 0.5, 0); // угол доски после поворота на 45°
  const cord = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.53, 0), new THREE.Vector3(0.7, 0.53, 0), corner.clone()]), 20, 0.018, 8), tasselMat);
  const pivot = new THREE.Group();
  pivot.position.copy(corner);
  const hang = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 8), tasselMat);
  hang.position.y = -0.25;
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), tasselMat);
  knot.position.y = -0.5;
  const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.32, 16), tasselMat);
  tuft.position.y = -0.66;
  pivot.add(hang, knot, tuft);
  cap.add(skull, board, button, cord, pivot);
  cap.scale.setScalar(size);
  return { cap, pivot };
}

// 1. Открытая книга с британским флагом на развороте; страница перелистывается
export function ukBook(el) {
  const T = toy(el, { camZ: 7 }, frame);
  const book = new THREE.Group();
  T.rig.add(book);
  const tex = ukCanvasTexture();
  T.textures.push(tex);
  const W = 1.45, H = 1.95, OPEN = 0.28;
  const curve = (d) => 0.2 * Math.sin(Math.min(1, d / W) * Math.PI * 0.85);
  // Страница: изгиб от корешка, u — своя половина флага
  const pageGeo = (side) => {
    const g = new THREE.PlaneGeometry(W, H, 28, 1);
    const pos = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const d = side > 0 ? pos.getX(i) + W / 2 : W / 2 - pos.getX(i);
      pos.setX(i, side * d);
      pos.setZ(i, curve(d));
      uv.setX(i, side > 0 ? 0.5 + 0.5 * (d / W) : 0.5 - 0.5 * (d / W));
    }
    g.computeVertexNormals();
    return g;
  };
  const flagMat = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.5, clearcoat: 0.25, side: THREE.DoubleSide });
  const block = T.mat(TOY.paper, 0.8, 0);
  const cover = T.mat(TOY.blue, 0.45, 0.5);
  [-1, 1].forEach((side) => {
    const half = new THREE.Group();
    half.rotation.y = -side * OPEN;
    half.add(new THREE.Mesh(pageGeo(side), flagMat));
    const pages = new THREE.Mesh(new RoundedBoxGeometry(W - 0.04, H - 0.04, 0.16, 2, 0.03), block);
    pages.position.set(side * (W / 2), 0, -0.07);
    const back = new THREE.Mesh(new RoundedBoxGeometry(W + 0.06, H + 0.1, 0.06, 2, 0.025), cover);
    back.position.set(side * (W / 2 + 0.02), 0, -0.18);
    half.add(pages, back);
    book.add(half);
  });
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, H + 0.1, 28, 1, false, Math.PI / 2, Math.PI), cover);
  spine.position.z = -0.12;
  spine.rotation.y = Math.PI;
  book.add(spine);
  // Перелистываемая страница: белая, крутится вокруг корешка справа налево, проходя «к зрителю»
  const leaf = new THREE.Group();
  const leafGeo = new THREE.PlaneGeometry(W - 0.06, H - 0.08, 20, 1);
  leafGeo.translate((W - 0.06) / 2, 0, 0);
  const leafMesh = new THREE.Mesh(leafGeo, new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.6, side: THREE.DoubleSide }));
  leaf.add(leafMesh);
  leaf.position.z = 0.03;
  book.add(leaf);
  const lines = new THREE.Group(); // строчки текста на летящей странице
  for (let i = 0; i < 7; i++) {
    const l = new THREE.Mesh(new THREE.PlaneGeometry(0.9 - (i % 3) * 0.15, 0.05), new THREE.MeshBasicMaterial({ color: 0xc9d6ee, side: THREE.DoubleSide }));
    l.position.set(0.25 + (0.9 - (i % 3) * 0.15) / 2, 0.6 - i * 0.2, 0.002);
    lines.add(l);
  }
  leaf.add(lines);
  book.scale.setScalar(0.001);
  const PERIOD = 3.4;
  function frame(t, dt, sp) {
    const m = T.still ? 0 : 1;
    book.scale.setScalar(Math.max(0.001, T.still ? 1 : T.pop(t / 0.8)));
    book.rotation.set(-0.38 + T.tilt.x + Math.sin(t * 0.8) * 0.04 * m, T.tilt.y + Math.sin(t * 0.55) * 0.2 * m, Math.sin(t * 0.6) * 0.03 * m);
    book.position.y = -0.15 + Math.sin(t * 1.2) * 0.07 * m - sp * 0.4;
    const k = T.still ? 0.35 : T.ease(((t - 1) % PERIOD) / 1.3);
    leaf.rotation.y = -OPEN - k * (Math.PI - 2 * OPEN);
    leaf.position.z = 0.03 + Math.sin(k * Math.PI) * 0.25;
    leaf.visible = t > 1 || T.still;
  }
  return T.handle;
}

// 2. Стопка из двух книг и шапка выпускника; шапка подпрыгивает с разворотом, кисточка качается
export function gradCap(el) {
  const T = toy(el, { camZ: 7.4 }, frame);
  const all = new THREE.Group();
  T.rig.add(all);
  const book = (w, h, d, color, y, ry) => {
    const g = new THREE.Group();
    const c = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, 0.05), T.mat(color, 0.45, 0.5));
    const pages = new THREE.Mesh(new RoundedBoxGeometry(w - 0.12, h - 0.1, d - 0.05, 2, 0.02), T.mat(TOY.paper, 0.85, 0));
    pages.position.x = 0.07;
    g.add(c, pages);
    g.position.y = y;
    g.rotation.y = ry;
    all.add(g);
    return g;
  };
  book(2.7, 0.34, 1.75, TOY.blue, -0.75, 0.08);
  book(2.3, 0.3, 1.55, TOY.blue2, -0.43, -0.18);
  const { cap, pivot } = makeCap(T, 0.9);
  const capHolder = new THREE.Group();
  capHolder.position.y = -0.28;
  capHolder.add(cap);
  all.add(capHolder);
  const PERIOD = 4.2;
  function frame(t, dt, sp) {
    const m = T.still ? 0 : 1;
    all.scale.setScalar(Math.max(0.001, T.still ? 1 : T.pop(t / 0.8)));
    all.rotation.set(0.42 + T.tilt.x, -0.5 + t * 0.25 * m + T.tilt.y, 0);
    all.position.y = -0.05 + Math.sin(t * 1.1) * 0.06 * m - sp * 0.4;
    // прыжок: вверх по параболе и полный оборот, затем лёгкое покачивание при приземлении
    const p = T.still ? 1 : ((t - 0.8) % PERIOD) / 1.1;
    const jump = p < 1 && t > 0.8 ? Math.sin(p * Math.PI) : 0;
    cap.position.y = jump * 1.1;
    cap.rotation.y = p < 1 && t > 0.8 ? T.ease(p) * Math.PI * 2 : 0;
    cap.rotation.z = p < 1 ? Math.sin(p * Math.PI * 2) * 0.12 * m : Math.sin(t * 3) * 0.02 * m;
    pivot.rotation.z = Math.sin(t * 2.4) * 0.3 * m + jump * 0.6;
    pivot.rotation.x = Math.cos(t * 1.9) * 0.2 * m;
  }
  return T.handle;
}

// 3. Два скрещённых британских флага; полотнища развеваются (волна по вершинам)
export function ukFlags(el) {
  const T = toy(el, { camZ: 6.2 }, frame);
  const tex = ukCanvasTexture();
  T.textures.push(tex);
  const all = new THREE.Group();
  T.rig.add(all);
  const L = 1.9, Hc = 1.05, POLE = 3.3;
  const flags = [-1, 1].map((side) => {
    const g = new THREE.Group();
    g.position.set(-side * 0.6, -1.75, 0); // древки скрещиваются буквой X
    g.rotation.z = -side * 0.4;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, POLE, 12), T.mat(TOY.pole, 0.35, 0.6, { metalness: 0.4 }));
    pole.position.y = POLE / 2;
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 10), T.mat(TOY.tassel, 0.3, 0.8));
    tip.position.y = POLE + 0.04;
    const geo = new THREE.PlaneGeometry(L, Hc, 36, 12);
    geo.translate(L / 2, 0, 0);
    const uv = geo.attributes.uv;
    if (side < 0) for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
    const cloth = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.6, sheen: 0.6, side: THREE.DoubleSide }));
    cloth.position.set(0.03 * side, POLE - Hc / 2 - 0.08, 0);
    cloth.scale.x = side;
    g.add(pole, tip, cloth);
    all.add(g);
    return { g, cloth, base: Float32Array.from(geo.attributes.position.array), phase: side > 0 ? 0 : 1.3 };
  });
  function frame(t, dt, sp) {
    const m = T.still ? 0 : 1;
    all.scale.setScalar(Math.max(0.001, T.still ? 1 : T.pop(t / 0.8)));
    all.rotation.set(T.tilt.x * 0.6, Math.sin(t * 0.5) * 0.25 * m + T.tilt.y, 0);
    all.position.y = -0.35 + Math.sin(t * 1.1) * 0.05 * m - sp * 0.4;
    flags.forEach((f) => {
      const pos = f.cloth.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = f.base[i * 3], y = f.base[i * 3 + 1];
        const d = x / L; // 0 у древка → 1 у свободного края
        const w = Math.sin(x * 3.2 - t * 5 + f.phase + y * 0.8) * 0.16 + Math.sin(x * 5.3 - t * 7.3 + f.phase) * 0.05;
        pos.setZ(i, w * d * (0.4 + 0.6 * m));
        pos.setY(i, y - d * d * 0.12 + Math.sin(x * 2 - t * 4 + f.phase) * 0.03 * d * m);
      }
      pos.needsUpdate = true;
      f.cloth.geometry.computeVertexNormals();
    });
  }
  return T.handle;
}

// 4. Яблоко в шапке выпускника; пружинит, как резиновое
export function appleCap(el) {
  const T = toy(el, { camZ: 7.2 }, frame);
  const all = new THREE.Group();
  T.rig.add(all);
  const profile = new THREE.CatmullRomCurve3([
    [0.001, -0.92], [0.4, -0.98], [0.78, -0.78], [0.98, -0.36], [1.02, 0.08], [0.95, 0.48], [0.74, 0.8], [0.46, 0.9], [0.2, 0.8], [0.001, 0.66],
  ].map(([x, y]) => new THREE.Vector3(x, y, 0))).getPoints(48).map((p) => new THREE.Vector2(Math.max(0.001, p.x), p.y));
  const apple = new THREE.Mesh(new THREE.LatheGeometry(profile, 64), T.mat(TOY.red, 0.32, 1));
  const stem = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.62, 0), new THREE.Vector3(0.03, 0.9, 0), new THREE.Vector3(0.14, 1.12, 0)]), 12, 0.04, 8), T.mat(TOY.stem, 0.8, 0));
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0); leafShape.quadraticCurveTo(0.25, 0.2, 0.55, 0); leafShape.quadraticCurveTo(0.25, -0.2, 0, 0);
  const leaf = new THREE.Mesh(new THREE.ExtrudeGeometry(leafShape, { depth: 0.02, bevelEnabled: false }), T.mat(0x3fae5a, 0.5, 0.3));
  leaf.position.set(0.06, 0.98, 0);
  leaf.rotation.set(0.3, 0.4, 0.35);
  const fruit = new THREE.Group();
  fruit.add(apple, stem, leaf);
  all.add(fruit);
  const { cap, pivot } = makeCap(T, 0.62);
  cap.position.set(-0.32, 0.72, 0.05);
  cap.rotation.z = 0.32;
  fruit.add(cap);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: 0x0b1f4d, transparent: true, opacity: 0.12 }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -1.05;
  all.add(shadow);
  const PERIOD = 3;
  function frame(t, dt, sp) {
    const m = T.still ? 0 : 1;
    all.scale.setScalar(Math.max(0.001, T.still ? 1 : T.pop(t / 0.8)));
    all.rotation.set(0.12 + T.tilt.x, -0.4 + Math.sin(t * 0.5) * 0.5 * m + T.tilt.y, 0);
    all.position.y = -0.05 - sp * 0.4;
    // прыжок и сплющивание при приземлении
    const p = ((t - 0.6) % PERIOD) / PERIOD;
    const air = T.still || t < 0.6 ? 0 : Math.max(0, Math.sin(Math.min(1, p / 0.45) * Math.PI));
    const squash = T.still || t < 0.6 ? 0 : (p > 0.45 && p < 0.65 ? Math.sin(((p - 0.45) / 0.2) * Math.PI) : 0);
    fruit.position.y = air * 0.55;
    fruit.scale.set(1 + squash * 0.12, 1 - squash * 0.14 + air * 0.04, 1 + squash * 0.12);
    fruit.rotation.z = Math.sin(p * Math.PI * 2) * 0.08 * m;
    shadow.scale.setScalar(0.85 - air * 0.3);
    shadow.material.opacity = 0.14 - air * 0.07;
    pivot.rotation.z = Math.sin(t * 2.6) * 0.3 * m + air * 0.5;
    pivot.rotation.x = Math.cos(t * 2) * 0.18 * m;
  }
  return T.handle;
}
