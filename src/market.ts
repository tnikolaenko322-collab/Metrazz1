import data from "./prices.json";
export type Offer = {
  name: string;
  url: string;
  price: number;
  schema: string;
  category: string;
};
export const samples: Record<string, Offer[]> = data;
export const snapshotDate = "2026-12-12";
export const aliases: Record<string, string> = {
  стол: "журнальный столик",
  "стол журнальный": "журнальный столик",
  шкаф: "шкаф распашной",
  "телевизор с тумбой": "телевизор",
  дверь: "дверь межкомнатная",
  валик: "валик малярный",
  краска: "краска интерьерная",
  столик: "журнальный столик",
  тумба: "тумба под телевизор",
  "унитаз напольный": "унитаз",
  "кресло офисное": "кресло",
  диваны: "диван",
  кровати: "кровать",
  двери: "дверь межкомнатная",
  "обеденный стол": "кухонный стол",
};
export function normalize(q: string) {
  const s = q.trim().toLowerCase().replaceAll("ё", "е").replace(/\s+/g, " ");
  return Object.hasOwn(aliases, s) ? aliases[s] : s;
}
export function localOffers(q: string) {
  const key = Object.keys(samples).find((k) => normalize(k) === normalize(q));
  if (key) return samples[key];
  if (!q.trim()) return [];
  const words = normalize(q).split(" ");
  return [
    ...new Map(
      Object.values(samples)
        .flat()
        .filter((o) => words.every((w) => o.name.toLowerCase().includes(w)))
        .map((o) => [o.url, o]),
    ).values(),
  ];
}
export function units(o: Offer) {
  if (o.schema === "laminate" || o.schema === "tile")
    return { unit: "м²", value: o.price };
  const match = o.name.match(/(\d+(?:[.,]\d+)?)\s*(кг|мл|л|м)(?=[\s),]|$)/i);
  if (match && ["paints", "power_cables", "primer"].includes(o.schema)) {
    const size = Number(match[1].replace(",", ".")),
      unit = match[2].toLowerCase();
    if (size > 0)
      return {
        unit: unit === "мл" ? "л" : unit,
        value: (o.price * (unit === "мл" ? 1000 : 1)) / size,
      };
  }
  return { unit: "шт.", value: o.price };
}
export const mean = (values: number[]) =>
  Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 100) / 100;
export const priceOf = (term: string, unit: string) => {
  const offers = localOffers(term)
    .map(units)
    .filter((o) => o.unit === unit);
  return offers.length > 1 ? mean(offers.map((o) => o.value)) : undefined;
};
