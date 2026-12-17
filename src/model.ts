import { polygon, signedArea, type Shape, type Point } from "./geometry";
import { layout, fit } from "./layout";
import { priceOf } from "./market";
export const rooms = [
  "Гостиная",
  "Кухня",
  "Спальня",
  "Ванная",
  "Прихожая",
  "Детская",
  "Вся квартира",
];
export const finishes = ["Эконом", "Стандарт", "Премиум"];
export const uid = () => crypto.randomUUID();
export type Mode = "Ремонт" | "Переезд";
export type Furniture = {
  id: string;
  type: string;
  x: number;
  y: number;
  angle: number;
  example?: boolean;
  width?: number;
  depth?: number;
  corner?: "left" | "right";
};
export type Item = {
  id: string;
  group: string;
  name: string;
  qty: number;
  unit: string;
  price: number;
  source?: string;
  kind: "Материалы" | "Работы";
};
export type Room = {
  id: string;
  type: string;
  w: number;
  h: number;
  finish: number;
  chosen: string[];
  edits: Record<string, Partial<Item>>;
  extra: (Item & { mode: Mode })[];
  furn: Furniture[];
  shape?: Shape;
};
export type Project = {
  id: string;
  name: string;
  mode: Mode;
  rooms: Room[];
  budget: number;
  reserve: number;
  currency: string;
  previousCurrency?: string;
  client?: string;
  draft?: { points: Point[]; replace?: string; blank?: boolean };
  activeRoom?: string;
  view?: string;
  bought: string[];
  shopping: {
    id: string;
    name: string;
    qty: number;
    price: number;
    unit: string;
    group: string;
  }[];
};
type Def = [string, string, string, number, number, string, number];
const repair: Def[] = [
  ["Демонтаж", "Мешки для мусора", "шт.", 0.7, 1.1, "Демонтаж покрытий", 9],
  [
    "Отделка стен",
    "Краска интерьерная",
    "кг",
    0.95,
    priceOf("краска интерьерная", "кг")!,
    "Подготовка и окраска стен",
    34,
  ],
  [
    "Напольные покрытия",
    "Ламинат",
    "м²",
    1.08,
    priceOf("ламинат", "м²")!,
    "Укладка ламината",
    14,
  ],
  [
    "Отделка потолка",
    "Краска для потолка",
    "л",
    0.3,
    priceOf("краска для потолка", "л")!,
    "Отделка потолка",
    16,
  ],
  [
    "Электрика",
    "Кабель ВВГ",
    "м",
    2.5,
    priceOf("кабель ВВГ", "м")!,
    "Электромонтаж",
    18,
  ],
  [
    "Сантехника",
    "Трубы и фитинги",
    "компл.",
    0.25,
    44,
    "Монтаж сантехники",
    24,
  ],
  [
    "Установка дверей",
    "Дверь межкомнатная",
    "шт.",
    0.055,
    priceOf("дверь межкомнатная", "шт.")!,
    "Установка дверей",
    7,
  ],
  [
    "Мебель и освещение",
    "Мебель и светильники",
    "компл.",
    0.055,
    1450,
    "Сборка и подключение",
    12,
  ],
  [
    "Вывоз строительного мусора",
    "Упаковка для вывоза",
    "шт.",
    0.5,
    2,
    "Вывоз мусора",
    7,
  ],
];
const moving: Def[] = [
  [
    "Упаковочные материалы",
    "Картонные коробки",
    "шт.",
    1.2,
    4.2,
    "Упаковка вещей",
    5,
  ],
  ["Аренда транспорта", "Топливо", "л", 0.5, 2.8, "Аренда фургона", 8],
  [
    "Услуги грузчиков",
    "Рабочие перчатки",
    "пара",
    0.1,
    3.8,
    "Погрузка и разгрузка",
    8,
  ],
  ["Разборка и сборка мебели", "Крепёж", "компл.", 0.2, 7, "Сборка мебели", 9],
  ["Уборка помещения", "Чистящие средства", "компл.", 0.11, 18, "Уборка", 6],
  [
    "Дополнительные расходы",
    "Расходные материалы",
    "компл.",
    0.1,
    12,
    "Дополнительные услуги",
    3,
  ],
];
export const defs = (mode: Mode) => (mode === "Ремонт" ? repair : moving);
export const round = (n: number) => Math.round(n * 100) / 100;
export const area = (r: Room) => round(Math.abs(signedArea(polygon(r))));
export function makeRoom(type = rooms[0]): Room {
  return {
    id: uid(),
    type,
    w: 5,
    h: 3.6,
    finish: 1,
    chosen: [...repair.slice(0, 5), ...moving.slice(0, 3)].map((d) => d[0]),
    edits: {},
    extra: [],
    furn: layout(type),
  };
}
export function demo(): Project {
  return {
    id: uid(),
    name: "Моя квартира",
    mode: "Ремонт",
    rooms: [makeRoom()],
    budget: 4000,
    reserve: 10,
    currency: "BYN",
    bought: [],
    shopping: [],
  };
}
export function items(r: Room, mode: Mode, currency: string): Item[] {
  const catalogPrice = round;
  return defs(mode)
    .filter((d) => r.chosen.includes(d[0]))
    .flatMap(([group, mat, unit, factor, price, work, rate]) =>
      [true, false].map((m) => {
        const qty = m
          ? ["м²", "л", "м", "кг"].includes(unit)
            ? round(area(r) * factor)
            : Math.ceil(area(r) * factor)
          : area(r);
        const id = r.id + group + (m ? "m" : "w");
        return {
          id,
          group,
          name: m ? mat : work,
          qty,
          unit: m ? unit : "м²",
          kind: m ? ("Материалы" as const) : ("Работы" as const),
          price: catalogPrice(
            (m ? price : rate) *
              (mode === "Ремонт" ? [0.72, 1, 1.65][r.finish] : 1),
          ),
          ...r.edits[id],
        };
      }),
    )
    .concat(
      mode === "Ремонт" && r.chosen.includes("Отделка стен")
        ? [
            {
              id: r.id + "tool",
              group: "Отделка стен",
              kind: "Материалы" as const,
              name: "Валик малярный",
              qty: 1,
              unit: "шт.",
              price: priceOf("валик малярный", "шт.")!,
              ...r.edits[r.id + "tool"],
            },
          ]
        : [],
    )
    .concat(
      r.extra
        .filter((e) => e.mode === mode)
        .map((e) => ({ ...e, ...r.edits[e.id] })),
    );
}
export const amount = (r: Item) => round(r.price * r.qty);
export const num = (n: number, d = 0) =>
  n.toLocaleString("ru-RU", { maximumFractionDigits: d });

export const storage = "metrazh-projects-v4";
function migrateCurrency(p: Project): Project {
  const rate: Record<string, number> = {
    $: 3.0228,
    "€": 3.2848,
    "₽": 0.036688,
    "₸": 0.0064716,
    Br: 1,
  };
  const convert = (n: number) => round(n * (rate[p.currency] ?? 1));
  const convertPrice = <T extends { price?: number }>(item: T): T =>
    item.price === undefined ? item : { ...item, price: convert(item.price) };
  return {
    ...p,
    currency: "BYN",
    previousCurrency: p.currency,
    budget: convert(p.budget),
    shopping: p.shopping.map(convertPrice),
    rooms: p.rooms.map((room) => ({
      ...room,
      furn: [
        ...layout(room.type),
        ...room.furn.map((f) => ({ ...f, angle: f.angle ?? 0 })),
      ].map((f) => fit(f, room)),
      edits: Object.fromEntries(
        Object.entries(room.edits).map(([id, edit]) => [
          id,
          convertPrice(edit),
        ]),
      ),
      extra: room.extra.map(convertPrice),
    })),
  };
}
const keys = [
  storage,
  storage + "-backup",
  "metrazh-projects-v3",
  "metrazh-projects-v2",
  "metrazh-projects-v1",
];
export function firstVisit() {
  try {
    return !keys.some((k) => localStorage.getItem(k));
  } catch {
    return true;
  }
}
export function restore(): Project[] {
  for (const key of keys) {
    try {
      const saved = localStorage.getItem(key);
      if (!saved) continue;
      const values = JSON.parse(saved);
      if (
        Array.isArray(values) &&
        values.length &&
        values.every(
          (p) =>
            p.id &&
            Array.isArray(p.shopping) &&
            p.rooms?.length &&
            p.rooms.every(
              (r: Room) => r.id && r.w > 0 && r.h > 0 && Array.isArray(r.furn),
            ),
        )
      )
        return key.endsWith("-v1") || key.endsWith("-v2")
          ? values.map(migrateCurrency)
          : values;
    } catch {}
  }
  return [demo()];
}
