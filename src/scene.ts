import { edges, openingSpan, distance } from "./geometry";
import { Furniture, Room, num } from "./model";
import { sections, dimensions, rad, sizes } from "./layout";

type P = [number, number];
type V = [number, number, number];
const xy = (x: number, y: number, a: number): P => [
  x * Math.cos(a) - y * Math.sin(a),
  x * Math.sin(a) + y * Math.cos(a),
];
const ring = (w: number, h: number, r: number): P[] => {
  r = Math.min(w / 2, h / 2, r);
  const points: P[] = [];
  for (let i = 0; i < 4; i++)
    for (let j = 0; j <= (r ? 6 : 0); j++) {
      const a = ((i + j / 6) * Math.PI) / 2;
      points.push([
        (i === 0 || i === 3 ? 1 : -1) * (w / 2 - r) + r * Math.cos(a),
        (i < 2 ? 1 : -1) * (h / 2 - r) + r * Math.sin(a),
      ]);
    }
  return points;
};
const shade = (color: string, k: number) =>
  "#" +
  [1, 3, 5]
    .map((i) =>
      Math.min(255, Math.round(parseInt(color.slice(i, i + 2), 16) * k))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");

export function scene(
  el: HTMLCanvasElement,
  r: Pick<Room, "w" | "h" | "furn" | "type" | "shape">,
  angle: number,
  pitch: number,
  zoom: number,
  top: boolean,
  grid: boolean,
  id: string,
  previewHeight?: number,
) {
  const W = el.clientWidth,
    H = el.clientHeight,
    dpr = Math.min(2.5, Math.max(1.5, window.devicePixelRatio));
  el.width = Math.round(W * dpr);
  el.height = Math.round(H * dpr);
  const c = el.getContext("2d")!;
  c.scale(dpr, dpr);
  const A = top ? 0 : rad(angle),
    B = top ? Math.PI / 2 : rad(pitch);
  const sin = Math.sin(B),
    cos = Math.cos(B),
    sx = Math.cos(A),
    sy = Math.sin(A);
  const { w, h } = r,
    wall = Math.min(2.24, Math.min(w, h) * 0.79);
  const spanX = Math.abs(sx) * (w + 0.25) + Math.abs(sy) * (h + 0.25),
    spanY =
      (Math.abs(sy) * (w + 0.25) + Math.abs(sx) * (h + 0.25)) * sin +
      cos * (wall + 0.18);
  const scale = previewHeight
    ? Math.min(
        (W - 6) / (spanX - 0.25),
        (H - 5) / (spanY - cos * (wall + 0.18) + cos * previewHeight),
      )
    : zoom *
      Math.min(
        (W - (top ? 80 : W < 500 ? 38 : 88)) / spanX,
        (H - (top ? 120 : W < 500 ? 124 : 154)) / spanY,
      );
  const cx = W / 2 + (top ? 9 : 0),
    cy =
      H / 2 +
      (previewHeight
        ? (scale * previewHeight * cos) / 2
        : top
          ? 0
          : (scale * (wall - 0.16) * cos) / 2) -
      (previewHeight ? 0 : 8);
  const screen = (x: number, y: number, z = 0): P => [
    cx + scale * (sx * x - sy * y),
    cy + scale * ((sy * x + sx * y) * sin - z * cos),
  ];
  const unproject = (dx: number, dy: number): P =>
    xy(dx / scale, dy / scale / sin, -A);
  let ox = 0,
    oy = 0,
    rot = 0,
    stretchX = 1,
    stretchY = 1;
  const point = (x: number, y: number, z: number): P => {
    const [u, v] = xy(x * stretchX, y * stretchY, rot);
    return screen(u + ox, v + oy, z);
  };
  const paths: { id: string; path: Path2D }[] = [];
  let active = "";
  type Fill = string | CanvasGradient;
  function path(
    pts: P[],
    color: Fill,
    stroke?: string,
    width = 1,
    closed = true,
  ) {
    const p = new Path2D();
    p.moveTo(...pts[0]);
    for (const pt of pts.slice(1)) p.lineTo(...pt);
    if (closed) p.closePath();
    if (color) {
      c.fillStyle = color;
      c.fill(p);
    }
    if (stroke) {
      c.lineWidth = width;
      c.strokeStyle = stroke;
      c.stroke(p);
    }
    if (active && color) paths.push({ id: active, path: p });
    return p;
  }
  const line = (pts: V[], color: string, width = 1) =>
    path(
      pts.map((q) => point(...q)),
      "",
      color,
      width,
      false,
    );
  const grad = (p: P, q: P, a: string, b: string) => {
    const g = c.createLinearGradient(...p, ...q);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    return g;
  };
  function surface(
    x: number,
    y: number,
    z: number,
    u: number,
    v: number,
    color: Fill,
    radius = 0,
    stroke?: string,
    sw?: number,
  ) {
    return path(
      ring(u, v, radius).map(([dx, dy]) => point(x + dx, y + dy, z)),
      color,
      stroke,
      sw,
    );
  }
  function block(
    x: number,
    y: number,
    z: number,
    u: number,
    v: number,
    t: number,
    color: string,
    radius = 0,
  ) {
    const p = ring(u, v, radius).map(([dx, dy]) => point(x + dx, y + dy, z));
    const dz = t * scale * cos;
    if (!top)
      for (let i = 0; i < p.length; i++) {
        const a = p[i],
          b = p[(i + 1) % p.length];
        if (b[0] >= a[0]) continue;
        const nx = (b[1] - a[1]) / sin,
          ny = a[0] - b[0],
          k = 0.81 - (0.14 * nx) / Math.hypot(nx, ny);
        const ink = shade(color, k);
        path(
          [a, b, [b[0], b[1] - dz], [a[0], a[1] - dz]],
          grad(
            a,
            [a[0], a[1] - dz],
            shade(color, k * 0.87),
            shade(color, k * 1.07),
          ),
          ink,
          0.65,
        );
      }
    path(
      p.map(([x, y]) => [x, y - dz]),
      grad(
        p[0],
        p[Math.floor(p.length / 2)],
        shade(color, 0.98),
        shade(color, 1.08),
      ),
      shade(color, 0.88),
      0.45,
    );
  }
  function shadow(
    x: number,
    y: number,
    z: number,
    u: number,
    v: number,
    blur: number,
    alpha: number,
    round = 0,
  ) {
    c.save();
    c.shadowColor = "rgba(50,34,24," + alpha + ")";
    c.shadowBlur = scale * blur * dpr;
    c.shadowOffsetY = scale * 0.04 * dpr;
    surface(x, y, z, u, v, "rgba(48,34,18,.27)", round);
    c.restore();
  }
  let seed = 45;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  if (!previewHeight) {
    const outline = r.shape?.corners.map(([x, y]): P => [
      (x - 0.5) * w,
      (y - 0.5) * h,
    ]);
    c.save();
    if (outline) {
      const floor = outline.map(([x, y]) => screen(x, y));
      c.save();
      c.shadowColor = "#38271055";
      c.shadowBlur = 16;
      c.shadowOffsetY = 10;
      path(
        outline.map(([x, y]) => screen(x, y, -0.16)),
        "#b7a792",
      );
      c.restore();
      for (const { a, b } of edges(outline)) {
        const pa = screen(...a),
          pb = screen(...b);
        if (pa[0] > pb[0])
          path([pa, pb, screen(...b, -0.16), screen(...a, -0.16)], "#b9ab94");
      }
      c.clip(path(floor, "#c7a484"));
    } else {
      shadow(0, 0, -0.17, w + 0.06, h + 0.06, 0.28, 0.8);
      block(0, 0, -0.18, w + 0.22, h + 0.22, 0.17, "#c7b9a2");
      surface(0, 0, 0, w, h, "#b39071");
      c.clip(surface(0, 0, 0, w, h, "#c7a484"));
    }
    const plank = Math.max(0.171, h / 65, w / 100);
    for (let row = 0; row < h / plank; row++) {
      const y = -h / 2 + row * plank;
      for (let x = -w / 2 - (row % 3) * plank * 3; x < w / 2; x += plank * 9) {
        const tone = shade("#e5bf96", 0.94 + 0.115 * random());
        surface(
          x + plank * 4.5,
          y + plank / 2,
          0.001,
          plank * 9 - 0.005,
          plank - 0.006,
          tone,
        );
        for (let j = 0; j < 10; j++) {
          const xx = x + random() * plank * 5,
            yy = y + random() * plank;
          line(
            [
              [xx, yy, 0.002],
              [xx + plank * random() * 4, yy, 0.002],
            ],
            j % 2 ? "#8f5a3426" : "#fff6dd66",
            0.45,
          );
        }
      }
    }
    for (const i of [-1, 1]) {
      const X = (w / 2) * i,
        Y = (h / 2) * i;
      if (i * sy < 0)
        surface(
          X - i * 0.25,
          0,
          0.002,
          0.5,
          h,
          grad(screen(X, 0), screen(X - i * 0.5, 0), "#51392465", "#51392400"),
        );
      if (i * sx < 0)
        surface(
          0,
          Y - i * 0.25,
          0.002,
          w,
          0.5,
          grad(screen(0, Y), screen(0, Y - i * 0.5), "#51392465", "#51392400"),
        );
    }
    if (
      !outline &&
      ["Гостиная", "Вся квартира", "Спальня", "Детская"].includes(r.type)
    ) {
      const a = Math.min(3.19, w * 0.72),
        b = Math.min(2.28, h * 0.7),
        x = -w * 0.07;
      shadow(x, 0, 0.009, a, b, 0.035, 0.8);
      surface(x, 0, 0.012, a, b, "#f1e7d4", 0.03, "#c7ae93", 0.8);
      for (let j = -b / 2; j < b / 2; j += 0.029)
        line(
          [
            [x - a / 2, j, 0.015],
            [x + a / 2, j, 0.015],
          ],
          "#97745740",
          0.48,
        );
      for (let i = 1; i < 4; i++)
        surface(
          x,
          0,
          0.018,
          a - i * 0.083,
          b - i * 0.083,
          "",
          0,
          "#a281606b",
          0.65,
        );
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) {
          const X = x + i * a * 0.269,
            Y = j * b * 0.255;
          line(
            [
              [X - a * 0.127, Y, 0.02],
              [X, Y - b * 0.12, 0.02],
              [X + a * 0.127, Y, 0.02],
              [X, Y + b * 0.12, 0.02],
              [X - a * 0.127, Y, 0.02],
            ],
            "#b49f845e",
            1,
          );
        }
    }
    if (grid) {
      for (let x = -w / 2; x < w / 2; x += 0.5)
        line(
          [
            [x, -h / 2, 0.022],
            [x, h / 2, 0.022],
          ],
          "#38473a60",
          0.7,
        );
      for (let y = -h / 2; y < h / 2; y += 0.5)
        line(
          [
            [-w / 2, y, 0.022],
            [w / 2, y, 0.022],
          ],
          "#38473a60",
          0.7,
        );
    }
    c.restore();
    if (outline && r.shape) {
      for (const { a, b, i } of edges(outline)) {
        ox = a[0];
        oy = a[1];
        rot = Math.atan2(b[1] - a[1], b[0] - a[0]);
        const length = distance(a, b),
          visible = !top && Math.cos(A + rot) > 0.001;
        const openings = r.shape.openings
          .filter((o) => o.edge === i)
          .map((o) => ({ ...openingSpan(o, length), kind: o.kind }))
          .sort((a, b) => a.start - b.start);
        const panel = (start: number, end: number) => {
          if (end - start < 0.001) return;
          block(
            (start + end) / 2,
            -0.043,
            0,
            end - start + 0.01,
            0.095,
            visible ? wall : 0.055,
            top ? "#54574f" : "#ece9dc",
          );
          if (visible)
            block(
              (start + end) / 2,
              0.015,
              0,
              end - start,
              0.038,
              0.09,
              "#fcfaf2",
            );
        };
        let from = 0;
        for (const { start, end, width, kind, center } of openings) {
          panel(from, start);
          from = end;
          const window = kind === "Окно",
            ink = window ? "#8bcedd" : kind === "Вход" ? "#cf5829" : "#ac8057";
          if (visible) {
            const sill = window ? wall * 0.31 : 0,
              head = wall * 0.91;
            block(center, -0.05, 0, width, 0.1, sill, "#eee8dc");
            block(center, -0.05, head, width, 0.1, wall - head, "#eee8dc");
            block(
              center,
              -0.03,
              sill,
              width,
              0.045,
              head - sill,
              window ? "#c4e6ee" : kind === "Вход" ? "#985b3f" : "#c49b71",
            );
            for (const x of [start, end, ...(window ? [center] : [])])
              block(
                x,
                0.017,
                sill,
                0.045,
                0.052,
                head - sill,
                window ? "#fffef3" : "#805c45",
              );
            if (window)
              block(center, 0.025, sill, width + 0.08, 0.19, 0.053, "#faf7f2");
            else
              block(
                end - 0.13,
                0.046,
                wall * 0.46,
                0.095,
                0.064,
                0.038,
                "#43372f",
              );
          } else {
            block(center, -0.04, 0, width, 0.1, 0.018, ink);
            if (!window && top) {
              line(
                [
                  [start, 0, 0],
                  [start, width, 0],
                ],
                ink,
                1.5,
              );
              line(
                Array.from({ length: 21 }, (_, j): V => [
                  start + width * Math.cos((j * Math.PI) / 40),
                  width * Math.sin((j * Math.PI) / 40),
                  0,
                ]),
                ink,
                0.8,
              );
            }
          }
        }
        panel(from, length);
      }
      ox = oy = rot = 0;
    } else
      // The two receding walls are shown as a cutaway.
      for (let i = 0; i < 4; i++) {
        rot = (i * Math.PI) / 2;
        const length = i % 2 ? h : w,
          d = i % 2 ? w : h;
        if (!top && Math.cos(rot + A) <= 0.001) continue;
        const y = -d / 2;
        block(0, y - 0.055, 0, length + 0.215, 0.11, wall, "#f5f1e6");
        const face = (
          x: number,
          z: number,
          u: number,
          t: number,
          fill: Fill,
          offset = 0.003,
        ) =>
          path(
            [
              [x - u / 2, z],
              [x + u / 2, z],
              [x + u / 2, z + t],
              [x - u / 2, z + t],
            ].map(([X, Z]) => point(X, y + offset, Z)),
            fill,
          );
        if (!top) {
          const tone = i % 2 ? "#b8c2ac" : "#f1eadd";
          face(
            0,
            0,
            length,
            wall,
            grad(
              point(-length / 2, y, 0),
              point(length / 2, y, wall),
              shade(tone, 0.82),
              tone,
            ),
          );
          block(0, y + 0.016, 0, length, 0.032, 0.093, "#fdfaf2");
        }
        if (i === 0) {
          const u = length * 0.52,
            b = wall * 0.27,
            t = wall * 0.64;
          if (!top) {
            face(0, b - 0.035, u + 0.1, t + 0.08, "#a69b88");
            face(
              0,
              b,
              u,
              t,
              grad(point(0, y, b), point(0, y, b + t), "#ffffef", "#bbdce6"),
            );
            for (let j = 0; j < 13; j++) {
              const x = -u * 0.49 + random() * u * 0.98;
              face(x, b, u * 0.06, t * (0.05 + random() * 0.23), "#f5f9ec88");
            }
            for (let j = -1; j <= 1; j++)
              face((j * u) / 2, b, 0.055, t, "#fffdf4");
            face(0, b + t * 0.73, u, 0.038, "#fdf9f2");
            face(0, b + t, u + 0.08, 0.055, "#fffdf7");
            block(0, y + 0.06, b - 0.06, u + 0.23, 0.15, 0.06, "#fcf8ec");
            for (let j of [-1, 1])
              for (let n = 0; n < 6; n++)
                face(
                  j * (u / 2 - 0.06 + n * 0.061),
                  0.14,
                  0.067,
                  wall - 0.22,
                  n % 2 ? "#e7d9c4" : "#cdbfaa",
                );
          } else block(0, y - 0.055, 0, u, 0.11, 0.08, "#85b9c9");
        } else if (!top && length >= 2) {
          for (const j of [-1, 1]) {
            const x = j * 0.42,
              b = wall * 0.46;
            face(x, b, 0.68, 0.84, "#604633");
            face(x, b + 0.025, 0.63, 0.79, "#fff8e9");
            face(x, b + 0.1, 0.51, 0.64, j === 1 ? "#e7d6b7" : "#dadfd3");
            path(
              Array.from({ length: 36 }, (_, k) =>
                point(
                  x + 0.16 * Math.cos((k * Math.PI) / 18),
                  y + 0.008,
                  b + 0.505 + 0.16 * Math.sin((k * Math.PI) / 18),
                ),
              ),
              j === 1 ? "#c26942" : "#faf4e1",
            );
            path(
              [
                [-0.255, 0.32],
                [-0.08, 0.41],
                [0.255, 0.18],
                [0.255, 0.1],
                [-0.255, 0.1],
              ].map(([X, Z]) => point(x + X, y + 0.009, b + Z)),
              j === 1 ? "#80654c" : "#81917a",
            );
          }
        }
      }
    rot = 0;
    if (top) {
      c.font = "600 13px Manrope Variable, sans-serif";
      c.textAlign = "center";
      c.fillStyle = "#414b40";
      c.fillText(+w.toFixed(2) + " м", cx, cy - scale * (h / 2 + 0.11) - 9);
      c.save();
      c.translate(cx - scale * (w / 2 + 0.11) - 11, cy);
      c.rotate(-Math.PI / 2);
      c.fillText(+h.toFixed(2) + " м", 0, 0);
      c.restore();
    }
    if (!top && Math.min(Math.abs(sx), Math.abs(sy)) > 0.13) {
      const x = Math.sign(sy) * (w / 2 + 0.11),
        y = Math.sign(sx) * (h / 2 + 0.11);
      const corner = screen(x, y, -0.19);
      function dimension(other: P, length: number) {
        const dx = other[0] - corner[0],
          dy = other[1] - corner[1];
        const distance = Math.hypot(dx, dy);
        if (distance < 75) return;
        c.save();
        c.translate(...corner);
        const direction = Math.sign(dx);
        c.rotate(Math.atan2(dy * direction, dx * direction));
        c.translate((distance / 2) * direction, W < 500 ? 17 : 24);
        c.font =
          "500 " + (W < 500 ? 11 : 13) + 'px "Golos Text Variable", sans-serif';
        const label = num(length, 2) + " м",
          gap = c.measureText(label).width / 2 + 6;
        c.fillStyle = "#575852";
        c.strokeStyle = "#888880";
        c.lineWidth = 0.85;
        c.textBaseline = "middle";
        c.textAlign = "center";
        c.fillText(label, 0, 0);
        c.beginPath();
        for (const sign of [-1, 1]) {
          const end = (distance / 2 - 5) * sign;
          c.moveTo(sign * gap, 0);
          c.lineTo(end, 0);
          c.moveTo(end - 2.5, 4);
          c.lineTo(end + 2.5, -4);
        }
        c.stroke();
        c.restore();
      }
      dimension(screen(-x, y, -0.19), w);
      dimension(screen(x, -y, -0.19), h);
    }
  }
  const origin = (f: Furniture) => {
    ox = (f.x - 0.5) * w;
    oy = (f.y - 0.5) * h;
    rot = rad(f.angle);
  };
  const depth = (f: Furniture) => sy * f.x * w + sx * f.y * h;
  for (const f of r.furn) {
    origin(f);
    for (const { x, y, w: u, d: v } of sections(f)) {
      shadow(
        x + 0.016,
        y + 0.03,
        0.025,
        u * 0.965,
        v * 0.95,
        0.115,
        1,
        ["Стол", "Растение", "Торшер"].includes(f.type) ? 0.32 : 0.065,
      );
      if (f.id === id)
        surface(
          x,
          y,
          0.033,
          u + 0.125,
          v + 0.125,
          "#ef935425",
          0.06,
          "#b45325",
          2.4,
        );
    }
  }
  for (const f of [...r.furn].sort((a, b) => depth(a) - depth(b))) {
    origin(f);
    active = f.id;
    const [u, v] = sizes[f.type],
      oak = "#bf8659",
      dark = "#544336",
      white = "#f9f4e9";
    const [width, depth] = dimensions(f);
    stretchX = width / u;
    stretchY = depth / (f.corner ? 1.65 : v);
    if (f.corner) {
      const [dx, dy] = xy(0, -0.345 * stretchY, rot);
      ox += dx;
      oy += dy;
    }
    const legs = (z: number) => {
      for (const i of [-1, 1])
        for (const j of [-1, 1])
          block(
            i * (u / 2 - 0.09),
            j * (v / 2 - 0.09),
            0.02,
            0.054,
            0.054,
            z,
            dark,
            0.012,
          );
    };
    const cushion = (
      x: number,
      y: number,
      z: number,
      a: number,
      b: number,
      t: number,
      tone: string,
    ) => {
      block(x, y, z, a, b, t, tone, Math.min(0.1, b * 0.4));
      surface(
        x,
        y,
        z + t,
        a - 0.055,
        b - 0.054,
        grad(
          point(x, y - b / 2, z + t),
          point(x, y + b / 2, z + t),
          shade(tone, 0.96),
          shade(tone, 1.07),
        ),
        0.074,
        shade(tone, 0.92),
        0.5,
      );
    };
    if (f.type === "Диван" || f.type === "Кресло") {
      const sofa = f.type === "Диван",
        tone = sofa ? "#749080" : "#d87647",
        n = sofa ? 3 : 1;
      legs(0.16);
      block(0, 0, 0.12, u, v, 0.22, shade(tone, 0.88), 0.095);
      const parts: { y: number; fn: () => void }[] = [];
      for (let j = 0; j < n; j++) {
        const a = (u - 0.305) / n,
          x = (j - (n - 1) / 2) * a;
        parts.push({
          y: Math.sin(A + rot) * x + 0.12 * Math.cos(A + rot),
          fn: () => cushion(x, 0.1, 0.325, a - 0.012, v - 0.22, 0.153, tone),
        });
        parts.push({
          y: Math.sin(A + rot) * x - 0.36 * Math.cos(A + rot),
          fn: () =>
            cushion(x, -v / 2 + 0.113, 0.29, a - 0.01, 0.225, 0.59, tone),
        });
      }
      for (let j of [-1, 1])
        parts.push({
          y: ((j * u) / 2) * Math.sin(rot + A),
          fn: () =>
            cushion(
              j * (u / 2 - 0.078),
              0,
              0.29,
              0.164,
              v,
              0.38,
              shade(tone, 0.96),
            ),
        });
      if (f.corner) {
        const sign = f.corner === "left" ? -1 : 1,
          x = sign * 0.705;
        parts.push({
          y: Math.sin(A + rot) * x + Math.cos(A + rot) * 0.83,
          fn: () => {
            block(x, 0.815, 0.12, 0.77, 0.7, 0.22, shade(tone, 0.88), 0.07);
            cushion(x, 0.815, 0.325, 0.77, 0.7, 0.15, tone);
          },
        });
      }
      parts.sort((a, b) => a.y - b.y).forEach((p) => p.fn());
      if (sofa && (top || Math.cos(A + rot) > -0.25))
        for (let i of [-1, 1]) {
          const shadeBase = i === 1 ? "#f5e1bd" : "#d98853";
          const x = i * 0.75;
          // The padded edge curves around a centre that leans against the backrest.
          const seam: P[] = [];
          for (let k = 0; k < 36; k++) {
            const t = (k * Math.PI) / 18;
            const u = Math.cos(t),
              v = Math.sin(t);
            const width = 0.268 * u * (1 - 0.132 * Math.cos(4 * t));
            const rise = 0.217 * v * (1 - 0.132 * Math.cos(4 * t));
            seam.push(
              point(
                x + width - i * rise * 0.23,
                -0.063 - rise * 0.33,
                0.67 + rise + i * width * 0.23,
              ),
            );
          }
          if (top) surface(x, -0.06, 0.7, 0.42, 0.25, shadeBase, 0.094);
          else {
            path(
              seam,
              grad(
                point(x, 0, 0.49),
                point(x, 0, 0.88),
                shade(shadeBase, 0.68),
                shade(shadeBase, 1.08),
              ),
              shade(shadeBase, 0.73),
              0.65,
            );
            const center = point(x, 0.08, 0.68);
            const highlight = c.createRadialGradient(
              ...center,
              0,
              ...center,
              0.27 * scale,
            );
            highlight.addColorStop(0, "#fffada55");
            highlight.addColorStop(1, "#fffada00");
            path(seam, highlight);
          }
        }
    } else if (f.type === "Стол") {
      block(0, 0, 0.018, 0.57, 0.45, 0.36, "#865c3d", 0.22);
      block(0, 0, 0.373, u, v, 0.075, "#cd9765", 0.32);
      for (let i = 0; i < 2; i++)
        block(
          -0.17,
          0,
          0.45 + i * 0.036,
          0.28,
          0.22,
          0.036,
          i ? "#f3ead7" : "#617265",
        );
      block(0.21, 0.02, 0.45, 0.16, 0.16, 0.15, "#f9f2e3", 0.08);
      surface(0.21, 0.02, 0.601, 0.126, 0.126, "#6d4532", 0.063);
    } else if (f.type === "Торшер") {
      block(0, 0, 0.02, 0.36, 0.36, 0.04, dark, 0.18);
      block(0, 0, 0.06, 0.034, 0.034, 1.48, "#725839");
      block(0, 0, 1.39, 0.43, 0.43, 0.33, "#ffe4b2", 0.215);
      surface(0, 0, 1.72, 0.38, 0.38, "#fff2c4", 0.19);
    } else if (f.type === "Растение") {
      block(0, 0, 0.02, 0.374, 0.374, 0.41, "#eddbbd", 0.187);
      surface(0, 0, 0.435, 0.335, 0.335, dark, 0.168);
      for (let i = 0; i < 49; i++) {
        const a = i * 2.4,
          b = 0.17 + random() * 0.19,
          t = 0.54 + i * 0.017,
          x = Math.cos(a) * b,
          y = Math.sin(a) * b;
        line(
          [
            [0, 0, 0.43],
            [x * 0.45, y * 0.45, t],
          ],
          "#52613b",
          1.25,
        );
        const p = (s: number, k: number, z: number) =>
          point(x * s + y * k, y * s - x * k, t + z);
        path(
          [
            p(0.19, 0, -0.14),
            p(0.58, 0.235, 0.02),
            p(1, 0, 0.043),
            p(0.64, -0.25, -0.08),
          ],
          shade("#4d763b", 0.65 + 0.65 * random()),
        );
        path(
          [p(0.19, 0, -0.14), p(0.58, 0.235, 0.02), p(1, 0, 0.043)],
          "#b9c47468",
        );
      }
    } else if (f.type === "Кровать") {
      block(0, 0, 0.05, u, v, 0.31, oak, 0.04);
      cushion(0, 0.01, 0.35, u - 0.03, v - 0.06, 0.23, white);
      block(0, -v / 2 + 0.05, 0.25, u, 0.1, 0.68, "#b3987a", 0.04);
      for (const i of [-1, 1])
        cushion(i * 0.387, -0.65, 0.58, 0.725, 0.455, 0.12, white);
      cushion(0, 0.31, 0.57, u, 1.45, 0.11, "#8fa698");
      block(0, -0.235, 0.68, u, 0.245, 0.04, "#d7ded0", 0.016);
      block(0, 0.72, 0.68, u, 0.394, 0.037, "#d6a276", 0.02);
    } else if (f.type === "Обеденный стол" || f.type === "Стул") {
      const chair = f.type === "Стул",
        height = chair ? 0.429 : 0.74;
      legs(height);
      block(0, 0, height, u, v, 0.065, chair ? "#87a18a" : oak, 0.07);
      if (chair) block(0, -0.205, height, u, 0.07, 0.45, oak, 0.03);
    } else if (f.type === "Унитаз") {
      block(0, -0.255, 0.02, 0.4, 0.19, 0.76, white, 0.05);
      block(0, 0.09, 0.02, 0.38, 0.51, 0.4, white, 0.19);
      surface(0, 0.09, 0.43, 0.29, 0.385, "#c5dbde", 0.145);
      block(0, -0.255, 0.78, 0.08, 0.05, 0.01, "#828c90", 0.02);
    } else if (f.type === "Ванна" || f.type === "Раковина") {
      const ht = f.type === "Ванна" ? 0.59 : 0.84;
      block(0, 0, 0.03, u, v, ht, white, 0.1);
      surface(
        0,
        0,
        ht + 0.03,
        u - 0.145,
        v - 0.145,
        "#b8ceca",
        0.14,
        "#adc0bc",
        1.3,
      );
      surface(0, 0, ht + 0.032, u - 0.22, v - 0.21, "#e1ecea", 0.14);
      block(0, -v / 2 + 0.04, ht, 0.057, 0.12, 0.17, "#a3aba9");
    } else {
      const tv = f.type === "Телевизор",
        k = f.type === "Кухонный гарнитур",
        t = tv ? 0.44 : f.type === "Шкаф" ? 2.05 : 0.86;
      block(0, 0, 0.03, u, v, t, oak, 0.02);
      const n = k ? 5 : 3;
      if (top || Math.cos(A + rot) > 0)
        for (let j = 0; j < n; j++) {
          const x = ((j - (n - 1) / 2) * u) / n;
          block(
            x,
            v / 2,
            0.067,
            u / n - 0.018,
            0.023,
            t - 0.068,
            tv ? "#e5bf8c" : "#ede7d7",
          );
          block(x, v / 2 + 0.022, 0.05 + t * 0.66, 0.125, 0.02, 0.025, dark);
        }
      if (k) {
        block(0, 0, t + 0.03, u, v, 0.055, white);
        surface(-0.63, 0, t + 0.09, 0.66, 0.42, "#40433f", 0.03);
        surface(0.6, 0, t + 0.09, 0.53, 0.41, "#97aba7", 0.055);
      }
      if (tv) {
        block(0, 0, 0.47, 0.57, 0.25, 0.04, "#30332e");
        block(0, 0, 0.5, 0.13, 0.06, 0.16, "#282521");
        block(0, 0, 0.59, 1.31, 0.062, 0.76, "#262825");
        if (!top && Math.cos(A + rot) > 0)
          path(
            [
              point(-0.628, 0.033, 0.618),
              point(0.628, 0.033, 0.618),
              point(0.628, 0.033, 1.324),
              point(-0.628, 0.033, 1.324),
            ],
            grad(
              point(-0.6, 0.03, 0.62),
              point(0.4, 0.03, 1.3),
              "#647074",
              "#1d252e",
            ),
          );
      }
    }
  }
  return {
    unproject,
    hit: (x: number, y: number) => {
      for (let i = paths.length - 1; i >= 0; i--)
        if (c.isPointInPath(paths[i].path, x * dpr, y * dpr))
          return paths[i].id;
      return "";
    },
  };
}
