import type { Room } from "./model";

export type Point = [number, number];
export type Opening = {
  id: string;
  kind: "Дверь" | "Вход" | "Окно";
  edge: number;
  at: number;
  width: number;
};
export type Shape = {
  x: number;
  y: number;
  corners: Point[];
  openings: Opening[];
};
export type FloorRoom = Pick<Room, "w" | "h" | "shape">;
export const rectangle: Point[] = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];
export const emptyShape = (x = 0, y = 0): Shape => ({
  x,
  y,
  corners: rectangle,
  openings: [],
});
export const polygon = (r: FloorRoom): Point[] =>
  (r.shape?.corners ?? rectangle).map(([x, y]) => [
    (r.shape?.x ?? 0) + x * r.w,
    (r.shape?.y ?? 0) + y * r.h,
  ]);
export const edges = (pts: Point[]) =>
  pts.map((a, i) => ({ a, b: pts[(i + 1) % pts.length], i }));
export const distance = (a: Point, b: Point) =>
  Math.hypot(b[0] - a[0], b[1] - a[1]);
export const lerp = (a: Point, b: Point, t: number): Point => [
  a[0] + t * (b[0] - a[0]),
  a[1] + t * (b[1] - a[1]),
];
export const signedArea = (pts: Point[]) =>
  edges(pts).reduce((s, { a, b }) => s + a[0] * b[1] - a[1] * b[0], 0) / 2;
export function bounds(pts: Point[]) {
  const xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1]);
  const x = Math.min(...xs),
    y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}
export function geometry(pts: Point[], openings: Opening[] = []) {
  const { x, y, w, h } = bounds(pts);
  return {
    w,
    h,
    shape: {
      x,
      y,
      corners: pts.map(([a, b]): Point => [(a - x) / w, (b - y) / h]),
      openings,
    },
  };
}
export function projection(p: Point, a: Point, b: Point) {
  const t =
    ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) /
    (distance(a, b) ** 2 || 1);
  const at = Math.min(1, Math.max(0, t));
  return { at, dist: distance(p, lerp(a, b, at)) };
}
const side = (a: Point, b: Point, c: Point) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
const crosses = (a: Point, b: Point, c: Point, d: Point) =>
  side(a, b, c) * side(a, b, d) < -1e-9 &&
  side(c, d, a) * side(c, d, b) < -1e-9;
export function inside(p: Point, poly: Point[], boundary = true) {
  let hit = false;
  for (const { a, b } of edges(poly)) {
    if (projection(p, a, b).dist < 1e-6) return boundary;
    if (
      a[1] > p[1] !== b[1] > p[1] &&
      p[0] < a[0] + ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1])
    )
      hit = !hit;
  }
  return hit;
}
export function valid(poly: Point[]) {
  const walls = edges(poly);
  const box = bounds(poly);
  return (
    box.w >= 0.5 &&
    box.h >= 0.5 &&
    Math.abs(signedArea(poly)) >= 0.5 &&
    walls.every(
      ({ a, b, i }) =>
        distance(a, b) > 0.19 &&
        walls.every(
          ({ a: c, b: d, i: j }) =>
            i === j ||
            (!crosses(a, b, c, d) &&
              (a === c || a === d || projection(a, c, d).dist > 1e-6)),
        ),
    )
  );
}
export function intersect(a: Point[], b: Point[]) {
  // Probe just inside each wall, so adjacent rooms can share boundaries.
  function enters(p: Point[], q: Point[]) {
    return edges(p).some(({ a, b }) => {
      const [x, y] = lerp(a, b, 0.5),
        delta = 0.0001 / distance(a, b);
      return (
        inside(a, q, false) ||
        inside(
          [x - (b[1] - a[1]) * delta, y + (b[0] - a[0]) * delta],
          q,
          false,
        ) ||
        edges(q).some(({ a: c, b: d }) => crosses(a, b, c, d))
      );
    });
  }
  return enters(a, b) || enters(b, a);
}
export function contains(poly: Point[], box: Point[]) {
  return edges(box).every(
    ({ a, b }) =>
      inside(a, poly) &&
      inside(lerp(a, b, 0.5), poly) &&
      !edges(poly).some(({ a: c, b: d }) => crosses(a, b, c, d)),
  );
}
export function openingSpan(o: Opening, length: number) {
  const width = Math.min(o.width, length);
  const center = Math.min(
    length - width / 2,
    Math.max(width / 2, length * o.at),
  );
  return { width, center, start: center - width / 2, end: center + width / 2 };
}
export function conflict(r: FloorRoom) {
  const openings = r.shape?.openings || [];
  return edges(polygon(r)).some(({ a, b, i }) => {
    const length = distance(a, b);
    const spans = openings
      .filter((o) => o.edge === i)
      .map((o) => openingSpan(o, length))
      .sort((x, y) => x.start - y.start);
    return spans.some(
      (s, index) => index > 0 && s.start < spans[index - 1].end - 1e-6,
    );
  });
}
export function withNeighbors(room: Room, rooms: Room[]) {
  if (!room.shape || rooms.length === 1) return room;
  const walls = edges(polygon(room));
  const openings = room.shape.openings.slice();
  for (const other of rooms) {
    if (other.id === room.id || !other.shape) continue;
    const source = edges(polygon(other));
    for (const o of other.shape.openings) {
      const { a, b } = source[o.edge],
        length = distance(a, b),
        span = openingSpan(o, length);
      const left = lerp(a, b, span.start / length),
        right = lerp(a, b, span.end / length);
      const wall = walls.find(
        (e) =>
          projection(left, e.a, e.b).dist < 1e-5 &&
          projection(right, e.a, e.b).dist < 1e-5,
      );
      if (wall)
        openings.push({
          ...o,
          edge: wall.i,
          width: span.width,
          at: projection(lerp(left, right, 0.5), wall.a, wall.b).at,
        });
    }
  }
  return { ...room, shape: { ...room.shape, openings } };
}
export function invalidPlan(rooms: Room[]) {
  const polygons = rooms.map(polygon);
  if (
    polygons.some((poly, i) =>
      polygons.slice(i + 1).some((other) => intersect(poly, other)),
    )
  )
    return "Комнаты пересекаются. Передвиньте стену или комнату.";
  if (rooms.some((r) => conflict(withNeighbors(r, rooms))))
    return "Проёмы пересекаются. Выберите свободное место на стене.";
  return "";
}
