import { About } from "./About";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Save,
  PenTool,
  PanelLeft,
  PanelRight,
  LayoutDashboard,
  CircleHelp,
  ArrowUpRight,
  Search,
  Trash2,
  Settings2,
  Hammer,
  Truck,
  ChevronDown,
  Plus,
  Check,
  Layers3,
  ClipboardList,
  Download,
  Printer,
  FolderOpen,
  Pencil,
  Info,
  X,
  RotateCcw,
  ShoppingBasket,
  DoorOpen,
} from "lucide-react";
import "@fontsource-variable/manrope/index.css";
import "@fontsource-variable/golos-text/index.css";
import "./style.css";
import "./studio.css";
import "./drawing.css";
import { Drawing, positioned } from "./Drawing";
import { Welcome, blankRoom } from "./Client";
import { invalidPlan, withNeighbors } from "./geometry";
import { Prices, Quote } from "./Prices";
import { layout, fit } from "./layout";
import { priceOf } from "./market";
import { Plan } from "./Plan";
import {
  area,
  num,
  amount,
  items,
  makeRoom,
  demo,
  restore,
  firstVisit,
  round,
  storage,
  uid,
  rooms,
  finishes,
  defs,
  Project,
  Room,
  Item,
  Mode,
} from "./model";
const colors = [
  "#ce623b",
  "#68857b",
  "#e1a969",
  "#6f849a",
  "#b8b0a2",
  "#816461",
  "#84975b",
  "#95658e",
  "#56604e",
  "#c19187",
];
function Numeric({
  value,
  onChange,
  label,
  min = 0,
  max = 1e9,
  step = 0.01,
}: {
  value: number;
  onChange: (v: number) => void;
  label: string;
  min?: number;
  max?: number;
  step?: number;
}) {
  const [s, S] = useState(String(value));
  useEffect(() => S(String(value)), [value]);
  return (
    <input
      type="number"
      aria-label={label}
      min={min}
      max={max}
      step={step}
      value={s}
      onChange={(e) => {
        S(e.target.value);
        if (e.target.value && e.target.validity.valid)
          onChange(Number(e.target.value));
      }}
      onBlur={() => S(String(value))}
    />
  );
}
function App() {
  const [projects, Ps] = useState(restore),
    [pid, Pid] = useState(() => {
      try {
        return localStorage.getItem("metrazh-active");
      } catch {
        return null;
      }
    }),
    [welcome, showWelcome] = useState<"first" | "new" | "">(() =>
      firstVisit() ? "first" : "",
    ),
    [saved, markSaved] = useState(true),
    [rid, Rid] = useState(
      () =>
        (projects.find((a) => a.id === pid) || projects[0]).activeRoom || "",
    ),
    [modal, Modal] = useState(""),
    [lookup, Lookup] = useState<{ query: string; item?: Item }>({
      query: "Ламинат",
    }),
    [filter, Filter] = useState("Все категории"),
    [msg, Msg] = useState(""),
    [nav, Nav] = useState(
      () =>
        (projects.find((a) => a.id === pid) || projects[0]).view ||
        "Планировщик",
    ),
    [panel, setPanel] = useState("");
  const p = projects.find((a) => a.id === pid) || projects[0],
    r = p.rooms.find((a) => a.id === rid) || p.rooms[0],
    money = (v: number) => num(v, 2) + " " + p.currency;
  const set = (change: Partial<Project>) =>
    Ps((old) => old.map((a) => (a.id === p.id ? { ...a, ...change } : a)));
  const room = (change: Partial<Room>) => {
    if (change.w || change.h)
      change.furn = r.furn.map((f) => fit(f, { ...r, ...change }));
    const data = p.rooms.map((b) => (b.id === r.id ? { ...b, ...change } : b));
    if (r.shape && (change.w || change.h)) {
      const error = invalidPlan(positioned(data));
      if (error) {
        Msg(error);
        return;
      }
    }
    set({ rooms: data });
  };
  function search(query: string, item?: Item) {
    Lookup({ query: query.trim() || "Ламинат", item });
    Modal("prices");
  }
  function apply(v: Quote, target?: Item) {
    if (target) edit(target.id, { price: v.price, source: v.source });
    else
      room({
        extra: [
          ...r.extra,
          {
            ...v,
            kind: "Материалы",
            mode: p.mode,
            qty: 1,
            id: uid(),
            group: "Свои позиции",
          },
        ],
      });
    Modal("");
    Msg(target ? "Цена обновлена" : "Товар добавлен в смету и закупки");
  }
  function source(i: Item) {
    if (i.source) return i.source;
    if (r.edits[i.id]?.price != null || r.extra.some((e) => e.id === i.id))
      return "Своя цена";
    return i.price === priceOf(i.name, i.unit)
      ? "Onlíner · 12.12.2026"
      : "Ориентир";
  }
  const save = () => {
    try {
      const snapshot = JSON.stringify(
        projects.map((a) =>
          a.id === p.id ? { ...a, view: nav, activeRoom: r.id } : a,
        ),
      );
      const previous = localStorage.getItem(storage);
      if (previous !== snapshot) {
        if (previous) {
          try {
            if (JSON.parse(previous)?.length)
              localStorage.setItem(storage + "-backup", previous);
          } catch {}
        }
        try {
          localStorage.setItem(storage, snapshot);
        } catch {
          localStorage.removeItem(storage + "-backup");
          localStorage.setItem(storage, snapshot);
        }
      }
      localStorage.setItem("metrazh-active", p.id);
      markSaved(true);
      return true;
    } catch {
      markSaved(false);
      return false;
    }
  };
  React.useLayoutEffect(() => {
    if (!welcome) save();
  }, [projects, p.id, r.id, nav, welcome]);
  function openProject(z: Project) {
    Pid(z.id);
    Rid(z.activeRoom || "");
    Filter("Все категории");
    Modal("");
    showWelcome("");
    jump(z.view || "Планировщик");
  }
  function captureCurrent() {
    return projects.map((z) =>
      z.id === p.id ? { ...z, view: nav, activeRoom: r.id } : z,
    );
  }
  function start(z: Project) {
    Ps(welcome === "first" ? [z] : [...captureCurrent(), z]);
    openProject(z);
  }
  function example() {
    const z = demo();
    z.name = "Пример · Гостиная";
    start(z);
  }
  useEffect(() => {
    if (msg) {
      const t = setTimeout(() => Msg(""), 3000);
      return () => clearTimeout(t);
    }
  }, [msg]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (modal) Modal("");
        else setPanel("");
      }
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [modal]);
  const all = p.rooms.flatMap((b) => items(b, p.mode, p.currency)),
    current = items(r, p.mode, p.currency),
    sum = (a: Item[]) => a.reduce((s, i) => s + amount(i), 0),
    sub = sum(all),
    mat = sum(all.filter((i) => i.kind === "Материалы")),
    reserve = round((sub * p.reserve) / 100),
    total = round(sub + reserve),
    percent = p.budget ? Math.round((total / p.budget) * 100) : total ? 100 : 0;
  const groups = Array.from(new Set(all.map((i) => i.group)))
    .map((g) => ({ g, n: sum(all.filter((i) => i.group === g)) }))
    .sort((a, b) => b.n - a.n);
  const shopping = [
    ...all
      .filter((i) => i.kind === "Материалы")
      .map((i) => ({
        ...i,
        group: i.id.endsWith("tool") ? "Инструменты" : i.group,
      })),
    ...p.shopping,
  ];
  useEffect(() => {
    if (filter !== "Все категории" && !shopping.some((i) => i.group === filter))
      Filter("Все категории");
  }, [shopping, filter]);
  const bought = shopping.filter((i) => p.bought.includes(i.id)).length;
  function jump(n: string) {
    if (n === "Мои проекты") {
      Modal("projects");
      return;
    }
    Nav(n);
    setPanel("");
    document.querySelector(".middle")?.scrollTo(0, 0);
  }
  function edit(id: string, v: Partial<Item>) {
    room({ edits: { ...r.edits, [id]: { ...r.edits[id], ...v } } });
  }
  function csv() {
    const rows = [
      [
        "Помещение",
        "Категория",
        "Наименование",
        "Количество",
        "Ед.",
        "Цена, " + p.currency,
        "Сумма, " + p.currency,
      ],
      ...p.rooms.flatMap((b) =>
        items(b, p.mode, p.currency).map((i) => [
          b.type,
          i.group,
          i.name,
          i.qty,
          i.unit,
          i.price,
          amount(i),
        ]),
      ),
      ["Резерв", "", "", "", "", "", round(reserve)],
      ["Итого", "", "", "", "", "", round(total)],
    ];
    const data =
      "\ufeff" +
      rows
        .map((row) =>
          row
            .map(
              (v) =>
                '"' +
                (typeof v === "string" && /^[=+@-]/.test(v)
                  ? "'" + v
                  : typeof v === "number"
                    ? String(v).replace(".", ",")
                    : String(v)
                ).replaceAll('"', '""') +
                '"',
            )
            .join(";"),
        )
        .join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([data], { type: "text/csv;charset=utf-8" }),
    );
    a.download = p.name + " — смета.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function print(kind: string) {
    document.body.dataset.print = kind;
    window.print();
    delete document.body.dataset.print;
  }
  const form = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      v = (k: string) => String(f.get(k) || "").trim();
    if (modal === "room") {
      const n = r.shape
        ? blankRoom(
            v("type"),
            Math.max(...positioned(p.rooms).map((b) => b.shape!.x + b.w)),
            0,
            5,
            3.6,
          )
        : makeRoom(v("type"));
      set({ rooms: [...p.rooms, n] });
      Rid(n.id);
    }
    if (modal === "settings") {
      set({
        client: v("client"),
        currency: "BYN",
        budget: Number(v("budget")),
        reserve: Number(v("reserve")),
        name: v("name"),
      });
    }
    if (modal === "expense" || modal === "purchase") {
      const i = {
        id: uid(),
        name: v("name"),
        qty: Number(v("qty")),
        unit: v("unit"),
        price: Number(v("price")),
        group: "Свои позиции",
      };
      if (modal === "expense")
        room({
          extra: [
            ...r.extra,
            { ...i, kind: v("kind") as Item["kind"], mode: p.mode },
          ],
        });
      else {
        room({
          extra: [...r.extra, { ...i, kind: "Материалы", mode: p.mode }],
        });
        Filter("Все категории");
      }
    }
    Modal("");
  };
  if (welcome)
    return (
      <Welcome
        start={start}
        example={example}
        back={
          welcome === "new"
            ? () => {
                showWelcome("");
                Modal("projects");
              }
            : undefined
        }
      />
    );
  const printData = (
    <h1>
      {p.name}
      {p.client ? " · " + p.client : ""}
    </h1>
  );
  const planner = nav === "Планировщик";
  const drawing = nav === "Чертёж";
  return (
    <>
      <header>
        <div className="top">
          <a className="logo" href="#" onClick={() => jump("Планировщик")}>
            <svg viewBox="0 0 34 31" aria-hidden="true">
              <path d="M1 28V3h24v7H8v18zm11 0V14h14V3h7v25z" />
            </svg>
            метраж<span>.</span>
          </a>
          <button
            className="projectSwitcher"
            onClick={() => Modal("projects")}
            title={p.client ? "Мои проекты · " + p.client : "Мои проекты"}
            aria-label="Мои проекты"
          >
            <span>{p.name}</span>
            <ChevronDown />
          </button>
          <nav>
            {["Чертёж", "Планировщик", "Смета", "Закупки"].map((n, i) => (
              <button
                key={n}
                aria-current={nav === n ? "page" : undefined}
                className={nav === n ? "active" : ""}
                onClick={() => {
                  if (drawing && p.draft && n !== "Чертёж") {
                    Msg("Замкните контур или отмените рисование");
                    return;
                  }
                  jump(n);
                }}
              >
                {
                  [
                    <PenTool />,
                    <LayoutDashboard />,
                    <ClipboardList />,
                    <ShoppingBasket />,
                  ][i]
                }
                {i === 1 ? "Мебель" : n}
              </button>
            ))}
          </nav>
          <div className="headright">
            <button title="Справка" onClick={() => Modal("help")}>
              <CircleHelp />
            </button>
            <button
              className="save"
              aria-label="Сохранить проект"
              onClick={() => {
                if (save()) Msg("Проект сохранён в этом браузере");
              }}
            >
              <Save /> <span>Сохранить</span>
            </button>
            <button
              className="settings"
              title="Настройки проекта"
              onClick={() => Modal("settings")}
            >
              <Settings2 />
            </button>
          </div>
        </div>
      </header>
      {!saved && (
        <div className="storageWarning" role="alert">
          Браузер не смог сохранить изменения. Проверьте свободное место и
          доступ к локальному хранилищу.
        </div>
      )}
      {drawing && (
        <Drawing
          key={p.id}
          current={r}
          project={p}
          update={set}
          select={Rid}
          next={() => jump("Планировщик")}
        />
      )}
      <main
        hidden={drawing}
        className={planner ? "planner" : nav === "Смета" ? "sheet" : "basket"}
      >
        <div className="mobileBar">
          <button onClick={() => setPanel("left")}>
            <PanelLeft /> Параметры
          </button>
          <button onClick={() => setPanel("right")}>
            {money(total)} <PanelRight />
          </button>
        </div>
        {p.previousCurrency && (
          <div className="migration">
            Бюджет и ваши цены пересчитаны из {p.previousCurrency} в BYN по
            курсу НБРБ на 12.12.2026. Справочник обновлён. Проверьте прежние
            правки и единицы измерения.
            <button onClick={() => set({ previousCurrency: undefined })}>
              <X />
            </button>
          </div>
        )}
        <div className="workspace" data-panel={panel}>
          {panel && (
            <button
              className="scrim"
              onClick={() => setPanel("")}
              aria-label="Закрыть панель"
            />
          )}
          <aside className="left card">
            <div className="cardhead">
              <h2>Параметры</h2>
              <button
                className="closePanel"
                title="Закрыть"
                onClick={() => setPanel("")}
              >
                <X />
              </button>
            </div>
            <section>
              <div className="modes">
                {(["Ремонт", "Переезд"] as Mode[]).map((m, i) => (
                  <button
                    key={m}
                    className={p.mode === m ? "on" : ""}
                    onClick={() => {
                      set({ mode: m });
                      Filter("Все категории");
                    }}
                  >
                    {i ? <Truck /> : <Hammer />}
                    {m}
                  </button>
                ))}
              </div>
              <div className="rowtitle">
                <h3>Помещение</h3>
                <button
                  className="addroom"
                  title="Добавить помещение"
                  onClick={() => Modal("room")}
                >
                  <Plus />
                  Добавить
                </button>
              </div>
              <div className="selectbox">
                <DoorOpen />
                <select
                  aria-label="Тип помещения"
                  value={r.type}
                  onChange={(e) =>
                    room({
                      type: e.target.value,
                      furn: r.shape
                        ? r.furn
                        : [
                            ...layout(e.target.value),
                            ...r.furn.filter((f) => !f.example),
                          ].map((f) => fit(f, r)),
                    })
                  }
                >
                  {rooms.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
                <ChevronDown />
              </div>
              {p.rooms.length > 1 && (
                <div className="roomlist">
                  {p.rooms.map((b, i) => (
                    <button
                      key={b.id}
                      className={r.id === b.id ? "selected" : ""}
                      onClick={() => Rid(b.id)}
                    >
                      {i + 1}. {b.type}
                    </button>
                  ))}
                </div>
              )}
              {r.shape && (
                <button className="toDraw" onClick={() => jump("Чертёж")}>
                  <PenTool />
                  Изменить контур
                </button>
              )}
              <div className="measure">
                <label className="fieldtitle">Площадь, м²</label>
                <div className="unitfield">
                  <Numeric
                    label="Площадь помещения"
                    value={area(r)}
                    min={1}
                    max={10000}
                    onChange={(v) =>
                      room({
                        w: r.w * Math.sqrt(v / area(r)),
                        h: r.h * Math.sqrt(v / area(r)),
                      })
                    }
                  />
                </div>
                <div className="dimensions">
                  {(["w", "h"] as const).map((k, i) => (
                    <label key={k}>
                      {i ? "Длина, м" : "Ширина, м"}
                      <Numeric
                        label={i ? "Длина" : "Ширина"}
                        value={round(r[k])}
                        min={1}
                        max={100}
                        onChange={(n) => room({ [k]: n })}
                      />
                    </label>
                  ))}
                </div>
              </div>
              {p.mode === "Ремонт" && (
                <>
                  <label className="fieldtitle">Уровень отделки</label>
                  <div className="seg">
                    {finishes.map((q, i) => (
                      <button
                        className={r.finish === i ? "sel" : ""}
                        key={q}
                        onClick={() => room({ finish: i })}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </section>
            <section className="works">
              <h3>
                Работы{" "}
                <span className="count">
                  {defs(p.mode).filter((d) => r.chosen.includes(d[0])).length}
                </span>
              </h3>
              {defs(p.mode).map((d) => (
                <label key={d[0]}>
                  <input
                    type="checkbox"
                    checked={r.chosen.includes(d[0])}
                    onChange={(e) =>
                      room({
                        chosen: e.target.checked
                          ? [...r.chosen, d[0]]
                          : r.chosen.filter((g) => g !== d[0]),
                      })
                    }
                  />
                  {d[0]}
                </label>
              ))}
            </section>
            <section>
              <button className="mutedbtn" onClick={() => Modal("reset")}>
                <RotateCcw /> Сбросить проект
              </button>
            </section>
          </aside>
          <div className="middle">
            <div className="card drawingArea">
              {!drawing && (
                <Plan
                  key={r.id + r.type}
                  r={withNeighbors(r, p.rooms)}
                  update={room}
                  search={search}
                />
              )}
            </div>
            <div id="Смета" className="card estimate">
              <div className="cardhead">
                <h2>
                  <ClipboardList />
                  Смета · {r.type}
                </h2>
                <div className="actions">
                  <button
                    title="Найти цену товара"
                    onClick={() => search("Ламинат")}
                  >
                    <Search />
                  </button>
                  <button title="Скачать смету в CSV" onClick={csv}>
                    <Download />
                  </button>
                  <button
                    title="Печать сметы"
                    onClick={() => print("estimate")}
                  >
                    <Printer />
                  </button>
                </div>
              </div>
              <div className="tablewrap">
                <table>
                  <thead>
                    <tr>
                      {[
                        "Наименование",
                        "Кол-во",
                        "Ед.",
                        "Цена, BYN",
                        "Сумма",
                      ].map((a) => (
                        <th key={a}>{a}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from(new Set(current.map((i) => i.group))).map(
                      (g) => (
                        <React.Fragment key={g}>
                          <tr className="group">
                            <td colSpan={4}>
                              <Layers3 />
                              {g}
                            </td>
                            <td>
                              {money(sum(current.filter((i) => i.group === g)))}
                            </td>
                          </tr>
                          {current
                            .filter((i) => i.group === g)
                            .map((i) => (
                              <tr key={i.id}>
                                <td>
                                  <input
                                    aria-label="Наименование статьи"
                                    value={i.name}
                                    onChange={(e) =>
                                      edit(i.id, {
                                        name: e.target.value,
                                        source: undefined,
                                      })
                                    }
                                  />
                                  {i.kind === "Материалы" && (
                                    <div className="refprice">
                                      <button
                                        title={"Проверить цену — " + i.name}
                                        onClick={() => search(i.name, i)}
                                      >
                                        <Search />
                                        {source(i)}
                                      </button>
                                      {r.extra.some((e) => e.id === i.id) && (
                                        <button
                                          title="Удалить из сметы"
                                          onClick={() =>
                                            room({
                                              extra: r.extra.filter(
                                                (e) => e.id !== i.id,
                                              ),
                                            })
                                          }
                                        >
                                          <Trash2 />
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </td>
                                <td>
                                  <Numeric
                                    label={"Количество — " + i.name}
                                    value={i.qty}
                                    onChange={(qty) => edit(i.id, { qty })}
                                  />
                                </td>
                                <td>
                                  <input
                                    aria-label="Единица измерения"
                                    value={i.unit}
                                    onChange={(e) =>
                                      edit(i.id, {
                                        unit: e.target.value,
                                        source: undefined,
                                      })
                                    }
                                  />
                                </td>
                                <td>
                                  <Numeric
                                    label={"Цена — " + i.name}
                                    value={i.price}
                                    onChange={(price) =>
                                      edit(i.id, { price, source: undefined })
                                    }
                                  />
                                </td>
                                <td>{money(amount(i))}</td>
                              </tr>
                            ))}
                        </React.Fragment>
                      ),
                    )}
                  </tbody>
                </table>
              </div>
              <div className="tablefoot">
                <button onClick={() => Modal("expense")}>
                  <Plus />
                  Статья расходов
                </button>
                <b>{money(sum(current))}</b>
              </div>
            </div>
            <div id="Закупки" className="card shopping">
              <div className="cardhead">
                <h2>
                  <ShoppingBasket />
                  Чек-лист закупок
                </h2>
                <div className="actions">
                  <button onClick={() => Modal("purchase")}>
                    <Plus />
                    Своя позиция
                  </button>
                  <button
                    title="Печать чек-листа"
                    onClick={() => print("shopping")}
                  >
                    <Printer />
                  </button>
                </div>
              </div>
              <div className="shoptools">
                <label>
                  Куплено {bought} из {shopping.length}
                  <progress value={bought} max={Math.max(1, shopping.length)} />
                </label>
                <select
                  value={filter}
                  onChange={(e) => Filter(e.target.value)}
                  aria-label="Фильтр закупок"
                >
                  {[
                    "Все категории",
                    ...new Set(shopping.map((i) => i.group)),
                  ].map((q) => (
                    <option key={q}>{q}</option>
                  ))}
                </select>
              </div>
              {shopping
                .filter((i) => filter === "Все категории" || i.group === filter)
                .map((i) => (
                  <label className="shoprow" key={i.id}>
                    <input
                      type="checkbox"
                      aria-label={"Куплено — " + i.name}
                      checked={p.bought.includes(i.id)}
                      onChange={(e) =>
                        set({
                          bought: e.target.checked
                            ? [...p.bought, i.id]
                            : p.bought.filter((k) => k !== i.id),
                        })
                      }
                    />
                    <span>{i.name}</span>
                    <small>{i.group}</small>
                    <span>
                      {num(i.qty, 2)} {i.unit}
                    </span>
                    <b>{money(i.qty * i.price)}</b>
                  </label>
                ))}
            </div>
          </div>
          <aside className="right">
            <div className="card totals">
              <div className="olive">
                <div className="totalhead">
                  <h2>Бюджет проекта</h2>
                  <button
                    title="Настроить бюджет"
                    onClick={() => Modal("settings")}
                  >
                    <Pencil />
                  </button>
                  <button
                    className="closePanel"
                    title="Закрыть"
                    onClick={() => setPanel("")}
                  >
                    <X />
                  </button>
                </div>

                <strong key={round(total)}>
                  {num(total, 2)} <small>{p.currency}</small>
                </strong>
                <div className="budgetbar">
                  <i style={{ width: Math.min(100, percent) + "%" }} />
                </div>
                <div className="budgetline">
                  <span>Лимит {money(p.budget)}</span>
                  <b>{percent}%</b>
                </div>
              </div>
              <div className="metrics">
                {[
                  ["Материалы", mat],
                  ["Работы", sub - mat],
                  ["Резерв · " + p.reserve + "%", reserve],
                  [
                    "Стоимость за м²",
                    total / p.rooms.reduce((s, b) => s + area(b), 0),
                  ],
                ].map(([k, v]) => (
                  <div key={k}>
                    <span>{k}</span>
                    <b>{money(Number(v))}</b>
                  </div>
                ))}
                <div className={"balance " + (total > p.budget ? "over" : "")}>
                  <span>{total > p.budget ? "Сверх бюджета" : "Остаток"}</span>
                  <b>{money(Math.abs(p.budget - total))}</b>
                </div>
              </div>
            </div>
            <div className="card distribution">
              <div className="cardhead">
                <h2>Структура расходов</h2>
              </div>
              <div className="stack">
                {groups.map(({ g, n }, i) => (
                  <i
                    key={g}
                    title={g + " · " + money(n)}
                    style={{
                      width: sub ? (n / sub) * 100 + "%" : "0%",
                      background: colors[i % colors.length],
                    }}
                  />
                ))}
              </div>
              <div className="legend">
                {groups.map(({ g, n }, i) => (
                  <div className="legenditem" key={g}>
                    <span
                      className="dot"
                      style={{ background: colors[i % colors.length] }}
                    />
                    <span>{g}</span>
                    <b title={money(n)}>
                      {sub ? Math.round((n / sub) * 100) : 0}%
                    </b>
                  </div>
                ))}
              </div>
            </div>
            <div className="budgetActions">
              <button
                className="primary"
                onClick={() => jump(nav === "Смета" ? "Планировщик" : "Смета")}
              >
                {nav === "Смета" ? "К планировке" : "Открыть смету"}
                <ArrowUpRight />
              </button>
              <button className="pricesBtn" onClick={() => search("Ламинат")}>
                <Search />
                Цены в Беларуси
              </button>
            </div>
            <div className="hint">
              <Info />В смете можно уточнить цены материалов и стоимость работ.
            </div>
          </aside>
        </div>
      </main>
      {modal && (
        <div
          className="backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) Modal("");
          }}
        >
          <dialog
            className={
              modal === "prices" ? "prices" : modal === "help" ? "help" : ""
            }
            open
            aria-modal="true"
            aria-labelledby="modal-title"
            onKeyDown={(e) => {
              if (e.key !== "Tab") return;
              const nodes = e.currentTarget.querySelectorAll<HTMLElement>(
                "button:not(:disabled),input,select,a",
              );
              if (e.shiftKey && document.activeElement === nodes[0]) {
                e.preventDefault();
                nodes[nodes.length - 1].focus();
              } else if (
                !e.shiftKey &&
                document.activeElement === nodes[nodes.length - 1]
              ) {
                e.preventDefault();
                nodes[0].focus();
              }
            }}
          >
            <div className="dialoghead">
              <h2 id="modal-title">
                {
                  {
                    help: "Справка",
                    prices: "Цены в Беларуси",
                    settings: "Настройки проекта",
                    room: "Новое помещение",
                    expense: "Своя статья расходов",
                    purchase: "Своя закупка",
                    projects: "Мои проекты",
                    new: "Новый проект",
                    reset: "Сбросить проект?",
                  }[modal]
                }
              </h2>
              <button autoFocus title="Закрыть" onClick={() => Modal("")}>
                <X />
              </button>
            </div>
            {modal === "help" ? (
              <About />
            ) : modal === "prices" ? (
              <Prices query={lookup.query} item={lookup.item} apply={apply} />
            ) : modal === "projects" ? (
              <>
                <div className="projectlist">
                  {projects.map((z) => (
                    <button
                      key={z.id}
                      onClick={() => {
                        if (z.id === p.id) {
                          Modal("");
                          return;
                        }
                        Ps(captureCurrent());
                        openProject(z);
                      }}
                    >
                      <FolderOpen />
                      <div>
                        {z.name}
                        {z.client && <small>{z.client}</small>}
                      </div>
                      <span>{z.rooms.length} пом.</span>
                      {p.id === z.id && <Check />}
                    </button>
                  ))}
                </div>
                <button
                  className="primary"
                  onClick={() => {
                    Modal("");
                    showWelcome("new");
                  }}
                >
                  <Plus />
                  Создать проект
                </button>
              </>
            ) : modal === "reset" ? (
              <>
                <p>
                  Текущая смета, помещения и отметки покупок будут заменены
                  демонстрационным проектом площадью 18 м².
                </p>
                <div className="dialogbuttons">
                  <button onClick={() => Modal("")}>Отмена</button>
                  <button
                    className="primary"
                    onClick={() => {
                      set({
                        ...demo(),
                        id: p.id,
                        client: p.client,
                        name: p.name,
                        draft: undefined,
                      });
                      Rid("");
                      Filter("Все категории");
                      Modal("");
                      Msg("Проект сброшен");
                    }}
                  >
                    Сбросить
                  </button>
                </div>
              </>
            ) : (
              <form onSubmit={form}>
                {modal === "settings" && (
                  <label>
                    Имя клиента
                    <input
                      name="client"
                      defaultValue={p.client || ""}
                      maxLength={48}
                    />
                  </label>
                )}
                {modal === "settings" && (
                  <label>
                    Название проекта
                    <input
                      required
                      pattern=".*\S.*"
                      name="name"
                      defaultValue={modal === "settings" ? p.name : ""}
                    />
                  </label>
                )}
                {modal === "settings" && (
                  <>
                    <p>Валюта расчёта — белорусский рубль (BYN)</p>
                    <label>
                      Доступный бюджет, BYN
                      <input
                        type="number"
                        name="budget"
                        defaultValue={p.budget}
                        min="0"
                        step=".01"
                        required
                      />
                    </label>
                    <label>
                      Резерв на непредвиденные расходы, %
                      <input
                        type="number"
                        name="reserve"
                        defaultValue={p.reserve}
                        min="0"
                        max="100"
                        step=".1"
                        required
                      />
                    </label>
                  </>
                )}
                {modal === "room" && (
                  <label>
                    Тип помещения
                    <select name="type">
                      {rooms.map((q) => (
                        <option key={q}>{q}</option>
                      ))}
                    </select>
                  </label>
                )}
                {(modal === "expense" || modal === "purchase") && (
                  <>
                    <label>
                      Наименование
                      <input name="name" required pattern=".*\S.*" />
                    </label>
                    {modal === "expense" && (
                      <label>
                        Тип расхода
                        <select name="kind">
                          <option>Материалы</option>
                          <option>Работы</option>
                        </select>
                      </label>
                    )}
                    <div className="dimensions">
                      <label>
                        Количество
                        <input
                          required
                          type="number"
                          name="qty"
                          min=".01"
                          step=".01"
                          defaultValue="1"
                        />
                      </label>
                      <label>
                        Единица
                        <input required name="unit" defaultValue="шт." />
                      </label>
                    </div>
                    <label>
                      Цена за единицу, {p.currency}
                      <input
                        required
                        type="number"
                        min="0"
                        step=".01"
                        name="price"
                      />
                    </label>
                  </>
                )}
                <button className="primary">
                  {modal === "settings"
                    ? "Сохранить"
                    : modal === "new"
                      ? "Создать"
                      : "Добавить"}
                </button>
              </form>
            )}
          </dialog>
        </div>
      )}
      <div className="printonly">
        {printData}
        <div className="printestimate">
          <h2>Смета проекта</h2>
          {p.rooms.map((b) => (
            <div key={b.id}>
              <h2>
                {b.type} · {num(area(b), 2)} м²
              </h2>
              <table>
                <thead>
                  <tr>
                    {["Наименование", "Количество", "Цена", "Сумма"].map(
                      (n) => (
                        <th key={n}>{n}</th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {items(b, p.mode, p.currency).map((i) => (
                    <tr key={i.id}>
                      <td>{i.name}</td>
                      <td>
                        {num(i.qty, 2)} {i.unit}
                      </td>
                      <td>{money(i.price)}</td>
                      <td>{money(amount(i))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
          <p>
            Резерв {p.reserve}% — {money(reserve)}
          </p>
          <h2>Стоимость проекта — {money(total)}</h2>
          <p>Стоимость ориентировочная.</p>
        </div>
        <div className="printshopping">
          <h2>Чек-лист закупок</h2>
          {shopping.map((i) => (
            <p key={i.id}>
              {p.bought.includes(i.id) ? "☑" : "□"} {i.name} — {num(i.qty, 2)}{" "}
              {i.unit} · {money(i.price * i.qty)}
            </p>
          ))}
        </div>
      </div>
      {msg && (
        <div role="status" className="toast">
          <Check />
          {msg}
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
