import type { Room, Furniture } from "./model";
export const sizes: Record<string, [number, number]> = {
  Диван: [2.36, 0.96],
  Кресло: [0.88, 0.89],
  Стол: [1.15, 0.66],
  Торшер: [0.43, 0.43],
  Растение: [0.62, 0.62],
  Телевизор: [1.62, 0.42],
  Кровать: [1.68, 2.1],
  Шкаф: [1.48, 0.61],
  Комод: [1.32, 0.48],
  "Обеденный стол": [1.5, 0.85],
  Стул: [0.48, 0.48],
  Ванна: [1.72, 0.76],
  Раковина: [0.75, 0.48],
  "Кухонный гарнитур": [2.6, 0.6],
};
export const rad = (a: number) => (a * Math.PI) / 180;
export function fit(f: Furniture, r: Pick<Room, "w" | "h">) {
  const [w, h] = sizes[f.type],
    a = rad(f.angle),
    c = Math.abs(Math.cos(a)),
    s = Math.abs(Math.sin(a)),
    dx = (w * c + h * s) / 2 / r.w,
    dy = (h * c + w * s) / 2 / r.h;
  const clamp = (n: number, d: number) =>
    d > 0.5 ? 0.5 : Math.min(1 - d, Math.max(d, n));
  return { ...f, x: clamp(f.x, dx), y: clamp(f.y, dy) };
}
export function fits(f: Furniture, r: Room) {
  const [w, h] = sizes[f.type],
    a = rad(f.angle),
    c = Math.abs(Math.cos(a)),
    s = Math.abs(Math.sin(a));
  return w * c + h * s <= r.w + 0.00001 && h * c + w * s <= r.h + 0.00001;
}
export function overlaps(f: Furniture, r: Room) {
  const axes = (b: Furniture) => [rad(b.angle), rad(b.angle + 90)];
  const reach = (b: Furniture, a: number) =>
    sizes[b.type].reduce(
      (v, s, i) => v + (s * Math.abs(Math.cos(a - axes(b)[i]))) / 2,
      0,
    );
  return r.furn.some(
    (g) =>
      g.id !== f.id &&
      [...axes(f), ...axes(g)].every(
        (a) =>
          Math.abs(
            (f.x - g.x) * r.w * Math.cos(a) + (f.y - g.y) * r.h * Math.sin(a),
          ) <
          reach(f, a) + reach(g, a) - 0.002,
      ),
  );
}
export function place(f: Furniture, r: Room) {
  for (let ring = 0; ring <= 10; ring++)
    for (let j = 0; j <= ring * 8; j++) {
      const a = (j * Math.PI) / Math.max(1, ring * 4),
        g = fit(
          {
            ...f,
            x: 0.5 + ring * 0.05 * Math.cos(a),
            y: 0.5 + ring * 0.05 * Math.sin(a),
          },
          r,
        );
      if (!overlaps(g, r)) return g;
    }
  return fit(f, r);
}
export function layout(t: string): Furniture[] {
  const item = (type: string, x: number, y: number, angle = 0) => ({
    id: crypto.randomUUID(),
    type,
    x,
    y,
    angle,
    example: true,
  });
  if (t === "Ванная")
    return [
      item("Ванна", 0.22, 0.13),
      item("Раковина", 0.85, 0.1),
      item("Растение", 0.94, 0.85),
    ];
  if (t === "Кухня")
    return [
      item("Кухонный гарнитур", 0.42, 0.09),
      item("Обеденный стол", 0.46, 0.57),
      item("Стул", 0.46, 0.37),
      item("Стул", 0.46, 0.77, 180),
      item("Растение", 0.9, 0.13),
    ];
  if (t === "Прихожая")
    return [
      item("Шкаф", 0.2, 0.1),
      item("Комод", 0.8, 0.12),
      item("Растение", 0.1, 0.82),
    ];
  if (t === "Спальня" || t === "Детская")
    return [
      item("Кровать", 0.29, 0.34),
      item("Шкаф", 0.93, 0.36, 90),
      item("Торшер", 0.065, 0.08),
      item("Растение", 0.89, 0.85),
      item("Комод", 0.33, 0.9, 180),
    ];
  return [
    item("Диван", 0.122, 0.52, 270),
    item("Стол", 0.438, 0.53, 90),
    item("Кресло", 0.69, 0.795, 139),
    item("Растение", 0.885, 0.144),
    item("Телевизор", 0.943, 0.54, 90),
    item("Торшер", 0.099, 0.098),
  ];
}
