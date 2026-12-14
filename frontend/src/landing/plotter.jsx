// Пишущая рука-плоттер для лендинга DaraUstaz: двухзвенная рука (обратная кинематика) пишет текст штрих за штрихом
// однолинейным «рукописным» шрифтом, поднимая перо между штрихами. Шрифт — только латиница, цифры и знаки (ASCII).
//
// Взято из компонента longhand-notes-landing (MIT, Kedhareswer Naidu, https://kedhar.pages.dev), перенесено из TSX в JSX.
// Рукописный шрифт: EMS Felix by Sheldon B. Michaels, SVG conversion by Windell H. Oskay (Evil Mad Scientist),
// SIL Open Font License 1.1 — закодирован компактными штрихами.
import * as React from "react";
const HANDS = {
  casual: [
    "hf",
    "h5-9hm9i-Z9fUM9erWL-ZGWWlUmnXn",
    "h3-9gv9jET9fW-9gz9gsV9fS",
    "i2-9g_Xy9iR-9goeL9du-9go9gx9eYf-e9g49hte",
    "h0-9hN9hsghJei7aDMZUVbTnPpTrOnPeTYVTZVda9fei9giPeTj",
    "jd-9gki9gn9gu9gt9g79gy9hG-9eUbMVUObNkMrUthztkwduXpXkPf-9hd9ecLTTMdNjNuXzjstlxZwToOh",
    "jI-9hm5MNTXIkQxZ8i9gjt9gl033qqahSWQQSQU9feNym0h9gge8fsd9fafVAaJcHjKnRkawty149gg",
    "hV-9g19jHU9fS",
    "iH-9hn9i6DAQDT9fbc9fYjCnKyI",
    "h9-9gv9i5xGqBh9ffY9fZR9fdPKHH",
    "iT-9hD9hot9hF-9fW9fM9hE9gj-9fGk9gv9fU",
    "i0-9gh9hJ9hre-9fL9g1e9eU",
    "hk-9gwfSqmoqRXNSM",
    "iA-9gg9hJ9gjf5k",
    "hk-9gv2VVnUnmVp",
    "iK-9hr9i69fc9ea9fZ9eh",
    "ie-9hQ9hzCTOGWHhDoJ1Y6px1m7c7SuQiTe",
    "hu-89hc9gg2N9eP",
    "iJ-9gf9hlynzitWiMXHLIHIIMze9glgodkfpl",
    "iG-79hjzp1foVjOYORSPTvdqVjQcOWRQRKcKhOk",
    "iO-9hF9fh09iSLGM9ffGBOI9g8ezgvi",
    "iS-yK7U2fwrm2dyTqLjAVp9hDnm9gwd",
    "iX-9gx9hFumwhtXkSgLYNRNKYJjTqX1i5p6v20t0kxc",
    "iF-9gvDs9gxx9gr19gs9fcd9fdi",
    "iV-9hBjImXnbup29gs9gktyhwRpJbOVWPnJ9ggCtNhLULQVMc",
    "iX-7K5i2suxl4i0c1WuMpEZNPWJhKqQ0bqhnl",
    "hq-9gz9hvVTnUonUq-W9emUVoVmmWo",
    "hq-9gy9htVVnVmmWo-Y9eUSqonoTZQOJ",
    "jC-9iM9ho9fPK9fWF9g29fg9gqK",
    "iz-9gn9hP9hpe-9eN9fS9hre",
    "i1-9glm9gu09gw69fY39fOz",
    "iM-9gyyVVpTmmUq-Z2bxlwwxxvrwl0buTpLdPV",
    "jW-9i3tGLAT9fYi9feyM7g9gxr7139ggt9gsf5Qu9fhb9fdNDIRGct9hKSDQKIOTYe1l6uuxhvc",
    "jA-jgzeqkrq9hR9iS9fUeETONYNdL-9hg9hAb9eh9fNe9gzee9fZiLlUldum",
    "iv-y9hWj6p2xv2o3f0czUjMbRVOQVSbZexbvVmPcJVMNQKW9fNdXbqsox09iA",
    "iU-9iI9igHl9fcTGBQBXDfFrDrQ0bsmyw",
    "iu-59hYh7w82s2k8d3UvEg9fhX9fgQFLIKUMa9fafZconpy29iC",
    "ip-x9hlj9ghmrrpvl9hYe9fAeV9fca9ff9g3e9fIeZ9feZERDVXpk9hJdto",
    "ii-9ggg0frmnvp9hD9gze9fNeq9hH9g_e9e4eJbQWSTWMfH",
    "iX-9iP9im9fhjCXEJOFRCbDi9fgrKxWyjwtpq-J9g59gheYMV9fIYKUMVRVV9gye",
    "jH-o9hkdzmxqttmsh5ejgYYXEQ9ecWMUSSaOf-9h89ij9gjeXcW9fea9fd9ese9hTeW9fMaRbWXVUUjh9ghewq",
    "hy-l9hkeznysuvn9gmfZdX9fhV9fRY9fZaLXSPMmk9gnesp",
    "hx-VDvTzb0tp219iViqloab9fedITSNaReH",
    "jF-r9hle2t5yswf4eabT9fcX9fGW9fSWRVWRcPf-9iY9igPhPbHORGaLeM49fR9gq9fE",
    "iI-9h09igMnMaMPVMR9ecYTKMqjvc0P4M5Szdqp",
    "j3-x9hlg2p2uqvj1e6d-9eS9ddzexomo9g69iPkcd9dpw9gmy9gux9gkowwubLZ9fId9fXh9fRyr",
    "i2-u9hmh2n0tsxi9ghe-9e59dgxeplos29iLmes9fX9gl9ePaUnuk0u9hbhxluihUbDe",
    "iB-9g3kSiVmR2d9gfm9gfq1uwsrxmuVsFh9ffZDUGMHOSMX",
    "iJ-j9hci9ghuz4uzi1f2ZuSjJWJMNSbUe-Q9hOVEY9fVS9fAaSXTQVmi9glfsl",
    "iY-9go9g6SpW5m7qwwtzkugxSpKgIaBUJIFNQNUNaBejg9gia9gmKuZyhun",
    "ir-9hZtPVAgXZnoqwz9h2jv-9e39ezg1p4vuynzhwe3asVmMbNTPRVSbOe19fZ9gf9fS1B",
    "h--tqyV9gfgrpntixav9fY9g2Zujwsnujwcwa",
    "ia-n9hmeymzrstm9hne9fGeXDX9fHW9fUUKXWTXnh9gmfro",
    "jL-n9hkezmysvrl9gsfadT9ffT9egjHnXretov239gsu9hOiiaaL9elb9fegNmTwbno",
    "ix-i9hkh1o2wrxkubnOkEhAf9fFdE9gq9hO29gwp4akNe",
    "jz-n9hli1p20txhqYoMiGe9eodI9gk9hD9gg9hMpmVSbAf9fVm9e909gpv9gju9gjm2fsakPe",
    "jJ-nk1etlyw19gg9gj9g6x9gfopmhrepa-9dh9fNfvmypswiqfnTkS09epu9fXnUmaqjuq",
    "iv-o9hyi0nxppxeoUoCv9fBnD-9go9h8wehXWL9e49d9HBQURdEt",
    "ix-9gg9h6etmynoyi9gjVvbueqlPP9e99eqJG9fhFjfydwU9gxAzZrgsv",
    "iG-9hv9i79fceC9cy9glf",
    "iU-9gj9i39gl9eJ59e1",
    "iE-9gz9i79gieD9c09fdc",
    "jB-9gj9hN9g89hN9g19ez",
    "i3-9gjY9h0e",
    "iE-9gq9isuYpVtN",
    "hn-9hE9hqCgKVQFZ9fgeFgRtt08r0t9ggN9e3bDuo59giqu",
    "hf-9g_9i-JcKNVJN9d1hUug3vr6j3fzdvIJI9fgO9fe",
    "hN-9g89htUjNbMKR9fgdLfMkRpTwvyzy6",
    "hn-9h39i8LeNUUNYGY9fTB9fMPINPb7i9gjn0mpqkriqckYX9fAX9fcws9gm9gw",
    "hJ-f9g2vp0zlphqZjUeNTSMWDbJiNnRmW56vyqv",
    "g6-9fe9fVsctkstkxs9hxKe9g1g9ffdh1i2qzppshub",
    "hU-O9fW3euippn0s9hyDfRXRPYHY9ffeSgOsp9gh9gtu9gn",
    "hj-9g-9i-NePXNIW9fJV9e_Y9fdq7w9gfx4stkghQM9eycN1y15pv",
    "gx-V9hgrqkhT9e-ZHeLxvtu06-9ff9hfeRbb",
    "gg-9fE9fW0etqouk3k9gkm9hCRUYY-89hAcUaa",
    "ho-9hA9i9NeNVRQYIL9dys9g8v8rttloeiYeRTPUVNU19fF0zvytz",
    "gw-9g_9i8ShMXOLZGM9eOcExu38qv",
    "iQ-R9hjytO9eWu9gju8t0rskgiZYGP9ewl4s59gf9gwpnkbK9eidQ0xw0u0",
    "hw-d9hitqljaLa9ffZHZ9fefaduv1q2tz05iehNX9fhU9fXaHsqzz08",
    "hP-rfieslrtq0k1d0XqYpGTPKUIdKhKjVlU",
    "hJ-T9hjytJ9d6YKGN9gs2-c9hLgfl3v1ttnliIdHYFXJURRZUgYiXo",
    "hL-9hH9hxSMSCL9feSONQb9ggk9gjlyqs0ktflcP9erU9fIaUHP9gt0",
    "g6-R9hhtqljQ9evdDm4p2n3qykmniod",
    "hQ-9hB9htQlRcRUZSjPqQoQlQdRUSRWTbQl",
    "gu-l9h-dPMdwg9gif9feda9fVZBU9fZwt13u1",
    "hj-S9hjztX9fhZ9fQe9fgrrw239gvp3W9fgY9fgY9fSxu9gk9gu",
    "g_-H9hifeoppjh9ergJqsq1q5ith5",
    "hn-G9hjqpoihcc9e4h9fdtxp1o3joo9ggYYg9esgMsuq2p2jxgydj",
    "hr-t9hjrooj9gk9eQrlmn-9eoQqgkjnp79gvv9ggnmrg",
    "hH-R9hjhfxsX9fUZ9fYgGyzv4p0u9gjW9fbX9fLY9feXOUWQZEg",
    "hi-09hivpofycte9e19eWukzc8Zom",
    "h7-9hl9i8MWUMZAbEaQYbSanZpSeOV9febIiRrV",
    "hg-9gs9jKe9cM",
    "h4-9gz9i8uVhUdGaIeKgTlamaSaVWXPcFeHcNWUTVYe",
    "jO-9gl9g8xovixa9gkSvexm"
  ]
};
const GA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const GQ = 4;
function decodeGlyph(s) {
  let i = 0;
  const v = (k) => GA.indexOf(s.charAt(k));
  const big = () => {
    const n = (v(i) << 6 | v(i + 1)) - 2048;
    i += 2;
    return n;
  };
  const adv = s ? big() * GQ : 0;
  const strokes = [];
  let cur = null;
  let x = 0;
  let y = 0;
  const rd = () => {
    const c = v(i);
    i++;
    if (c === 61) return big();
    return c - 30;
  };
  while (i < s.length) {
    if (v(i) === 62) {
      cur = [];
      strokes.push(cur);
      i++;
      continue;
    }
    x += rd();
    y += rd();
    if (cur) cur.push(x * GQ, y * GQ);
  }
  return { adv, strokes };
}
const glyphCache = {};
function glyph(hand, code) {
  const k = hand + code;
  let g = glyphCache[k];
  if (!g) {
    const list = HANDS.casual;
    const c = code >= 32 && code <= 126 ? code : 63;
    g = glyphCache[k] = decodeGlyph(list[c - 32]);
  }
  return g;
}
function cleanText(s) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[‘’‚]/g, "'").replace(/[“”„]/g, '"').replace(/[‒-―]/g, "-").replace(/…/g, "...").replace(/\r/g, "").replace(/[^\x20-\x7e\n]/g, "");
}
function rand(i, c, k) {
  const s = Math.sin(i * 127.1 + c * 311.7 + k * 74.7) * 43758.5453;
  return s - Math.floor(s);
}
function makeStroke(pts, ci) {
  const cum = [0];
  let len = 0;
  let d = "M" + pts[0].toFixed(1) + " " + pts[1].toFixed(1);
  for (let k = 2; k < pts.length; k += 2) {
    len += Math.hypot(pts[k] - pts[k - 2], pts[k + 1] - pts[k - 1]);
    cum.push(len);
    d += "L" + pts[k].toFixed(1) + " " + pts[k + 1].toFixed(1);
  }
  if (pts.length === 2) {
    d += "l0.01 0";
    len = 0.01;
    cum.push(len);
    pts = [pts[0], pts[1], pts[0] + 0.01, pts[1]];
  }
  return { d, pts, cum, len, ci };
}
function layoutText(paras, hand, size, width, lead = 1.34) {
  const sc = size / 1e3;
  const strokes = [];
  const lh = size * lead;
  let y = size * 0.82;
  let ci = 0;
  let maxW = 0;
  let lines = 0;
  for (let p = 0; p < paras.length; p++) {
    const text = cleanText(paras[p].text);
    const align = paras[p].align || "left";
    const words = text.split(" ");
    let line = [];
    let lineW = 0;
    const flush = () => {
      while (line.length && line[line.length - 1].code === 32) {
        lineW -= line[line.length - 1].adv;
        line.pop();
      }
      let x = align === "right" ? width - lineW : align === "center" ? (width - lineW) / 2 : 0;
      for (const it of line) {
        if (it.code !== 32) {
          const g = glyph(hand, it.code);
          const s = sc * (1 + (rand(it.ci, it.code, 1) - 0.5) * 0.05);
          const dy = (rand(it.ci, it.code, 2) - 0.5) * size * 0.04;
          for (const st of g.strokes) {
            if (st.length < 2) continue;
            const pts = [];
            for (let k = 0; k < st.length; k += 2) pts.push(x + st[k] * s, y + dy - st[k + 1] * s);
            strokes.push(makeStroke(pts, it.ci));
          }
        }
        x += it.adv;
      }
      maxW = Math.max(maxW, lineW);
      lines++;
      y += lh;
      line = [];
      lineW = 0;
    };
    for (let w = 0; w < words.length; w++) {
      const word = words[w];
      const items = [];
      let ww = 0;
      for (let k = 0; k < word.length; k++) {
        const code = word.charCodeAt(k);
        const adv = glyph(hand, code).adv * sc;
        items.push({ code, adv, ci: ci + k });
        ww += adv;
      }
      ci += word.length;
      if (line.length && lineW + ww > width) flush();
      if (ww > width) {
        for (const it of items) {
          if (line.length && lineW + it.adv > width) flush();
          line.push(it);
          lineW += it.adv;
        }
      } else {
        for (const it of items) line.push(it);
        lineW += ww;
      }
      if (w < words.length - 1) {
        const adv = glyph(hand, 32).adv * sc;
        line.push({ code: 32, adv, ci });
        lineW += adv;
      }
      ci++;
    }
    flush();
  }
  return { strokes, width: maxW, height: lines ? (lines - 1) * lh + size * 1.12 : 0, size, chars: ci };
}
function fitLayout(paras, hand, w, h, sizes, lead) {
  let out = layoutText(paras, hand, sizes[0], w, lead);
  for (let i = 1; i < sizes.length && out.height > h; i++) out = layoutText(paras, hand, sizes[i], w, lead);
  return out;
}
function joinStrokes(strokes, from = 0, to = Infinity) {
  let d = "";
  for (const s of strokes) if (s.ci >= from && s.ci < to) d += s.d;
  return d;
}
function pointAt(s, along, out) {
  const n = s.cum.length;
  if (along <= 0) {
    out[0] = s.pts[0];
    out[1] = s.pts[1];
    return out;
  }
  if (along >= s.len) {
    out[0] = s.pts[2 * n - 2];
    out[1] = s.pts[2 * n - 1];
    return out;
  }
  let k = 1;
  while (k < n - 1 && s.cum[k] < along) k++;
  const a = s.cum[k - 1];
  const t = (along - a) / Math.max(1e-6, s.cum[k] - a);
  out[0] = s.pts[2 * k - 2] + (s.pts[2 * k] - s.pts[2 * k - 2]) * t;
  out[1] = s.pts[2 * k - 1] + (s.pts[2 * k + 1] - s.pts[2 * k - 1]) * t;
  return out;
}
function sharedPrefix(a, b) {
  let i = 0;
  while (i < a.length && i < b.length && a[i].d === b[i].d) i++;
  return i;
}
function solveArm(bx, by, l1, l2, tx, ty, bend) {
  const dx = tx - bx;
  const dy = ty - by;
  const raw = Math.hypot(dx, dy);
  const d = Math.min(Math.max(raw, Math.abs(l1 - l2) + 1e-3), l1 + l2 - 1e-3);
  const th = Math.atan2(dy, dx);
  const c = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
  const A = Math.acos(Math.min(1, Math.max(-1, c)));
  const a1 = th + (bend < 0 ? -A : A);
  const ex = bx + l1 * Math.cos(a1);
  const ey = by + l1 * Math.sin(a1);
  const a2 = Math.atan2(ty - ey, tx - ex);
  return { a1, a2, ex, ey, reach: raw <= l1 + l2 };
}
function apply(m, x, y, out) {
  out[0] = m[0] * x + m[2] * y + m[4];
  out[1] = m[1] * x + m[3] * y + m[5];
  return out;
}
function placeMatrix(tx, ty, deg) {
  const r = deg * Math.PI / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [c, s, -s, c, tx, ty];
}
function useReducedMotion() {
  const [reduced, setReduced] = React.useState(false);
  React.useEffect(() => {
    if (typeof matchMedia !== "function") return;
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}
function useOnScreen(ref, margin = "0px") {
  const [state, setState] = React.useState({ seen: false, now: false });
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setState({ seen: true, now: true });
      return;
    }
    const io = new IntersectionObserver(
      (es) => {
        const on = es[es.length - 1].isIntersecting;
        setState((s) => s.now === on && (s.seen || !on) ? s : { seen: s.seen || on, now: on });
      },
      { rootMargin: margin }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, margin]);
  return state;
}
const RAD = 180 / Math.PI;
const useIsoLayoutEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;
function Plotter({ geo, strokes, ink, width, rate, active, reduced, epoch = 0, fade, onDone, onTick, paper, over }) {
  const paths = React.useRef([]);
  const upper = React.useRef(null);
  const fore = React.useRef(null);
  const elbow = React.useRef(null);
  const clamp = React.useRef(null);
  const pen = React.useRef(null);
  const dot = React.useRef(null);
  const st = React.useRef({
    i: 0,
    phase: 3,
    along: 0,
    px: geo.park[0],
    py: geo.park[1],
    lift: 1,
    drawn: 0,
    prev: [],
    epoch: -1,
    doneLen: 0,
    total: 0,
    raf: 0,
    last: 0
  });
  const live = React.useRef({ strokes, geo, rate, active, onDone, onTick });
  live.current = { strokes, geo, rate, active, onDone, onTick };
  const pose = React.useCallback((x, y, lift) => {
    const g2 = live.current.geo;
    const P = apply(g2.m, x, y, [0, 0]);
    const tx = P[0] - lift * 1.6 * g2.k;
    const ty = P[1] - lift * 4 * g2.k;
    const pa = g2.penAngle / RAD;
    const cx = tx + g2.pen * Math.cos(pa);
    const cy = ty + g2.pen * Math.sin(pa);
    const s = solveArm(g2.bx, g2.by, g2.l1, g2.l2, cx, cy, g2.bend);
    const ex = s.ex.toFixed(2) + " " + s.ey.toFixed(2);
    if (upper.current) upper.current.setAttribute("transform", "translate(" + g2.bx + " " + g2.by + ") rotate(" + (s.a1 * RAD).toFixed(2) + ")");
    if (elbow.current) elbow.current.setAttribute("transform", "translate(" + ex + ")");
    if (fore.current) fore.current.setAttribute("transform", "translate(" + ex + ") rotate(" + (s.a2 * RAD).toFixed(2) + ")");
    const ax = s.ex + g2.l2 * Math.cos(s.a2);
    const ay = s.ey + g2.l2 * Math.sin(s.a2);
    if (clamp.current) clamp.current.setAttribute("transform", "translate(" + ax.toFixed(2) + " " + ay.toFixed(2) + ")");
    const px = ax - g2.pen * Math.cos(pa);
    const py = ay - g2.pen * Math.sin(pa);
    if (pen.current) pen.current.setAttribute("transform", "translate(" + px.toFixed(2) + " " + py.toFixed(2) + ") rotate(" + g2.penAngle + ")");
    if (dot.current) {
      dot.current.setAttribute("cx", P[0].toFixed(2));
      dot.current.setAttribute("cy", P[1].toFixed(2));
      dot.current.style.opacity = String(Math.max(0, 1 - lift * 3));
    }
  }, []);
  const show = (k2, f) => {
    const el = paths.current[k2];
    if (!el) return;
    if (f <= 0) {
      el.style.visibility = "hidden";
      return;
    }
    el.style.visibility = "visible";
    el.style.strokeDashoffset = f >= 1 ? "0" : String(1 - f);
  };
  const tick = React.useCallback((now) => {
    const s = st.current;
    const L = live.current;
    s.raf = 0;
    if (!L.active) {
      s.last = 0;
      return;
    }
    const dt = s.last ? Math.min(0.05, (now - s.last) / 1e3) : 1 / 60;
    s.last = now;
    const list = L.strokes;
    let budget = dt;
    let guard = 0;
    while (budget > 1e-6 && guard++ < 400) {
      if (s.phase === 0 || s.phase === 2) {
        const tgx = s.phase === 0 ? list[s.i].pts[0] : L.geo.park[0];
        const tgy = s.phase === 0 ? list[s.i].pts[1] : L.geo.park[1];
        const v = L.rate * (s.phase === 0 ? 2.6 : 1.4);
        const dist = Math.hypot(tgx - s.px, tgy - s.py);
        if (v * budget >= dist) {
          budget -= dist / v;
          s.px = tgx;
          s.py = tgy;
          if (s.phase === 0) {
            s.phase = 1;
            s.along = 0;
          } else {
            s.phase = 3;
            budget = 0;
            if (L.onDone) L.onDone();
          }
        } else {
          s.px += (tgx - s.px) / dist * v * budget;
          s.py += (tgy - s.py) / dist * v * budget;
          budget = 0;
        }
      } else if (s.phase === 1) {
        const cur = list[s.i];
        const remain = cur.len - s.along;
        if (L.rate * budget >= remain) {
          budget -= remain / L.rate;
          show(s.i, 1);
          s.doneLen += cur.len;
          s.i++;
          s.drawn = s.i;
          const end = cur.pts.length;
          s.px = cur.pts[end - 2];
          s.py = cur.pts[end - 1];
          s.phase = s.i >= list.length ? 2 : 0;
        } else {
          s.along += L.rate * budget;
          budget = 0;
          show(s.i, s.along / cur.len);
          const P = pointAt(cur, s.along, [0, 0]);
          s.px = P[0];
          s.py = P[1];
        }
      } else break;
    }
    const want = s.phase === 1 ? 0 : 1;
    s.lift += (want - s.lift) * Math.min(1, dt * 16);
    pose(s.px, s.py, s.lift);
    if (L.onTick) L.onTick(s.total ? Math.min(1, (s.doneLen + (s.phase === 1 ? s.along : 0)) / s.total) : 1);
    if (s.phase !== 3 || Math.abs(want - s.lift) > 0.01) s.raf = requestAnimationFrame(tick);
  }, [pose]);
  useIsoLayoutEffect(() => {
    const s = st.current;
    const fresh = s.epoch !== epoch;
    s.epoch = epoch;
    const keep = fresh ? 0 : Math.min(sharedPrefix(s.prev, strokes), s.drawn);
    s.prev = strokes;
    s.total = 0;
    s.doneLen = 0;
    for (let k2 = 0; k2 < strokes.length; k2++) {
      s.total += strokes[k2].len;
      if (k2 < keep) s.doneLen += strokes[k2].len;
    }
    if (reduced) {
      for (let k2 = 0; k2 < strokes.length; k2++) show(k2, 1);
      s.i = s.drawn = strokes.length;
      s.phase = 3;
      s.px = geo.park[0];
      s.py = geo.park[1];
      s.lift = 1;
      pose(s.px, s.py, 1);
      if (onTick) onTick(1);
      return;
    }
    for (let k2 = 0; k2 < strokes.length; k2++) show(k2, k2 < keep ? 1 : 0);
    s.i = s.drawn = keep;
    s.along = 0;
    s.phase = strokes.length > keep ? 0 : 2;
    pose(s.px, s.py, s.lift);
    if (!s.raf && active) {
      s.last = 0;
      s.raf = requestAnimationFrame(tick);
    }
  }, [strokes, epoch, reduced]);
  React.useEffect(() => {
    const s = st.current;
    if (active && !s.raf && s.phase !== 3 && !reduced) {
      s.last = 0;
      s.raf = requestAnimationFrame(tick);
    }
  }, [active, reduced, tick]);
  React.useEffect(
    () => () => {
      const s = st.current;
      if (s.raf) cancelAnimationFrame(s.raf);
      s.raf = 0;
    },
    []
  );
  const g = geo;
  const k = g.k;
  const m = "matrix(" + g.m.join(" ") + ")";
  const tone = g.tone === "second" ? "lnh-a-sec" : "lnh-a-acc";
  const toneB = g.tone === "second" ? "lnh-a-acc" : "lnh-a-sec";
  return <><g transform={m}>{paper}<g className={"lnh-written" + (fade ? " lnh-fade" : "")} stroke={ink} strokeWidth={width}>{strokes.map((s, i) => <path key={i} ref={(el) => {
    paths.current[i] = el;
  }} d={s.d} pathLength={1} className="lnh-stroke" />)}</g>{over}</g><g className="lnh-arm" strokeWidth={2.1 * k} aria-hidden="true"><path className="lnh-tube-o" d={g.tube} strokeWidth={25 * k} /><path className="lnh-tube-f" d={g.tube} strokeWidth={20 * k} /><path className="lnh-tube-r" d={g.tube} strokeWidth={20 * k} strokeDasharray={1.6 * k + " " + 6.5 * k} /><g transform={"translate(" + g.bx + " " + g.by + ") rotate(" + g.housing + ")"}><rect x={-32 * k} y={-20 * k} width={64 * k} height={40 * k} rx={20 * k} className={tone} /><rect x={-32 * k} y={-20 * k} width={64 * k} height={40 * k} rx={20 * k} className="lnh-a-line" />{[-1, 0, 1].map((d) => <circle key={d} cx={-17 * k + d * 6 * k} cy={8 * k} r={1.9 * k} className="lnh-a-ink" />)}<path d={"M" + 6 * k + " " + -9 * k + "h" + 16 * k} className="lnh-a-line" /></g><circle ref={dot} r={width * 0.9} fill={ink} opacity={0} /><g ref={pen}><path d={"M0 0L" + 9 * k + " " + -3.4 * k + "V" + 3.4 * k + "Z"} className="lnh-a-ink" /><rect x={9 * k} y={-4.4 * k} width={g.pen - 9 * k} height={8.8 * k} rx={2 * k} className="lnh-a-body" /><rect x={g.pen * 0.42} y={-4.4 * k} width={g.pen * 0.18} height={8.8 * k} className={toneB} /></g><g ref={upper}><rect x={-15 * k} y={-14 * k} width={g.l1 + 30 * k} height={28 * k} rx={14 * k} className="lnh-a-body" /><path d={"M" + 24 * k + " 0H" + (g.l1 - 22 * k)} className="lnh-a-line lnh-a-thin" />{[0, 1, 2].map((d) => <path key={d} d={"M" + (g.l1 * 0.5 + (d - 1) * 7 * k) + " " + -14 * k + "v" + 28 * k} className="lnh-a-line lnh-a-thin" />)}</g><g ref={fore}><rect x={-11 * k} y={-10 * k} width={g.l2 + 22 * k} height={20 * k} rx={10 * k} className="lnh-a-body" /><path d={"M" + 18 * k + " " + -3 * k + "H" + (g.l2 - 16 * k)} className="lnh-a-line lnh-a-thin" /></g><g ref={elbow}><circle r={13 * k} className={toneB} /><circle r={13 * k} className="lnh-a-line" /><circle r={4 * k} className="lnh-a-ink" /></g><g ref={clamp}><circle r={9 * k} className={tone} /><circle r={9 * k} className="lnh-a-line" /><circle r={2.6 * k} className="lnh-a-ink" /></g><g transform={"translate(" + g.bx + " " + g.by + ")"}><circle r={17 * k} className="lnh-a-body" /><circle r={7 * k} className={toneB} /><circle r={7 * k} className="lnh-a-line" /></g></g></>;
}
function shift(m, x, y) {
  return [m[0], m[1], m[2], m[3], m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}
export {
  Plotter,
  fitLayout,
  layoutText,
  makeStroke,
  placeMatrix,
  shift,
  useOnScreen,
  useReducedMotion
};
