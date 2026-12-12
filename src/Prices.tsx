import { useState, useEffect, useRef } from "react";
import { ExternalLink, Search, Plus, Check } from "lucide-react";
import {
  Offer,
  localOffers,
  mean,
  normalize,
  units,
  snapshotDate,
} from "./market";
import { Item, num } from "./model";
export type Quote = {
  name: string;
  price: number;
  unit: string;
  source: string;
};
export function Prices({
  query,
  item,
  apply,
}: {
  query: string;
  item?: Item;
  apply: (v: Quote, target?: Item) => void;
}) {
  const [q, Q] = useState(query),
    [term, T] = useState(query),
    [rows, R] = useState<Offer[]>([]),
    [loading, L] = useState(false),
    [live, D] = useState(""),
    [group, G] = useState(""),
    [skip, S] = useState<string[]>([]),
    [error, E] = useState(false);
  const controller = useRef<AbortController | null>(null);
  async function run(value: string) {
    const target =
      item && normalize(term) === normalize(query) ? item : undefined;
    const key = normalize(value);
    if (!key) return;
    controller.current?.abort();
    const a = (controller.current = new AbortController());
    const local = localOffers(key);
    T(value.trim());
    R(local);
    D("");
    L(true);
    G("");
    S([]);
    E(false);
    const timeout = setTimeout(() => a.abort(), 6500);
    try {
      if (
        location.protocol === "file:" ||
        location.hostname.endsWith(".github.io")
      )
        throw Error();
      const res = await fetch("/api/prices?q=" + encodeURIComponent(key), {
        signal: a.signal,
      });
      if (!res.ok) throw Error();
      const data = await res.json();
      if (controller.current === a && data.offers.length) {
        R(data.offers);
        D(data.date);
        S([]);
        G("");
      }
    } catch {
      if (controller.current === a) E(true);
    } finally {
      clearTimeout(timeout);
      if (controller.current === a) L(false);
    }
  }
  useEffect(() => {
    run(query);
    return () => {
      controller.current?.abort();
      controller.current = null;
    };
  }, []);
  const category = (o: Offer) => o.schema + "-" + units(o).unit;
  const keys = Array.from(new Set(rows.map(category))).sort(
    (a, b) =>
      rows.filter((o) => category(o) === b).length -
      rows.filter((o) => category(o) === a).length,
  );
  const preferred: Record<string, string> = {
    кресло: "interior_chair",
    стул: "chair",
    обои: "wallpapers",
    комод: "dresser",
    ламинат: "laminate",
    грунтовка: "primer",
  };
  const target =
    item && normalize(term) === normalize(query) ? item : undefined;
  const key =
    group ||
    keys.find(
      (k) =>
        k.startsWith(preferred[normalize(term)] + "-") &&
        (!target || k.endsWith("-" + target.unit)),
    ) ||
    keys.find((k) => target && k.endsWith("-" + target.unit)) ||
    keys[0];
  const options = rows.filter((o) => category(o) === key),
    picked = options.filter((o) => !skip.includes(o.url));
  const avg = mean(picked.map((o) => units(o).value)),
    unit = options.length ? units(options[0]).unit : "",
    date = (live || snapshotDate).split("-").reverse().join(".");
  const match = !target || unit === target.unit;
  const add = () =>
    apply(
      {
        name: normalize(term)[0].toUpperCase() + normalize(term).slice(1),
        unit,
        price: avg,
        source: "Onlíner · " + date + " · " + picked.length + " мод. · " + term,
      },
      target,
    );
  return (
    <div className="market">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(q);
        }}
      >
        <input
          aria-label="Поиск товара"
          value={q}
          maxLength={80}
          onChange={(e) => Q(e.target.value)}
          placeholder="Название товара"
        />
        <button className="primary" disabled={!q.trim()}>
          <Search />
          Найти
        </button>
      </form>
      <div className="examples">
        {["Ламинат", "Краска интерьерная", "Диван", "Торшер", "Плитка"].map(
          (t) => (
            <button
              key={t}
              onClick={() => {
                Q(t);
                run(t);
              }}
            >
              {t}
            </button>
          ),
        )}
      </div>
      <p role="status">
        {loading
          ? "Проверяем цены на Onlíner…"
          : live
            ? "Каталог Onlíner · " + date
            : rows.length
              ? "Сохранённые цены Onlíner · " + date
              : error
                ? "Каталог недоступен. В сохранённой выборке совпадений нет."
                : "Цен не найдено. Уточните название товара."}
      </p>
      {rows.length > 0 && (
        <>
          {keys.length > 1 && (
            <select
              aria-label="Категория и единица"
              onChange={(e) => {
                G(e.target.value);
                S([]);
              }}
              value={key}
            >
              {keys.map((k) => (
                <option key={k} value={k}>
                  {rows.find((o) => category(o) === k)!.category} ·{" "}
                  {k.split("-").at(-1)} (
                  {rows.filter((o) => category(o) === k).length})
                </option>
              ))}
            </select>
          )}
          <div className="quote">
            <div>
              <small>
                {picked.length === 1 ? "Цена одной модели" : "Средняя цена"} ·{" "}
                {picked.length} из {options.length}
              </small>
              <strong>
                {picked.length
                  ? num(avg, 2) + " BYN / " + unit
                  : "Выберите товары"}
              </strong>
            </div>
            <button
              className="primary"
              disabled={!match || !picked.length || loading}
              onClick={add}
            >
              {target ? (
                <>
                  <Check />
                  Применить
                </>
              ) : (
                <>
                  <Plus />В смету
                </>
              )}
            </button>
          </div>
          {target && (
            <p>
              {match
                ? "Обновится цена позиции «" + target.name + "»."
                : "Для «" +
                  target.name +
                  "» нужна цена за " +
                  target.unit +
                  " Выберите товары с той же единицей."}
            </p>
          )}
          <p>
            Среднее по минимальным ценам выбранных моделей в Беларуси. Снимите
            отметки с неподходящих товаров. Доставка не учтена. Проверьте
            единицы по ссылке на товар.
          </p>
          <div className="offers">
            {options.map((o) => (
              <div key={o.url}>
                <label>
                  <input
                    type="checkbox"
                    checked={!skip.includes(o.url)}
                    onChange={(e) =>
                      S(
                        e.target.checked
                          ? skip.filter((s) => s !== o.url)
                          : [...skip, o.url],
                      )
                    }
                  />
                  {o.name}
                </label>
                <b>{num(units(o).value, 2)} BYN</b>
                <a
                  href={o.url}
                  aria-label={"Открыть " + o.name}
                  rel="noreferrer"
                  target="_blank"
                >
                  <ExternalLink />
                </a>
              </div>
            ))}
          </div>
        </>
      )}
      <a
        className="source"
        target="_blank"
        rel="noreferrer"
        href={
          "https://catalog.onliner.by/search?query=" +
          encodeURIComponent(normalize(term))
        }
      >
        Посмотреть на Onlíner <ExternalLink />
      </a>
    </div>
  );
}
