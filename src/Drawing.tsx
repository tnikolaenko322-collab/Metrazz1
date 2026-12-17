import { useState, useLayoutEffect, useRef } from "react";
import {
  Pointer,
  PenTool,
  DoorOpen,
  Columns2,
  Bath,
  Eye,
  EyeOff,
  Trash2,
  Check,
  Undo2,
  Plus,
  Minus,
  Scan,
  ChevronRight,
  Layers3,
  X,
  Hand,
  Armchair,
} from "lucide-react";
import {
  Room,
  Project,
  rooms,
  area,
  num,
  round,
  uid,
  Furniture,
} from "./model";
import {
  bounds,
  edges,
  polygon,
  Point,
  Opening,
  emptyShape,
  geometry,
  valid,
  invalidPlan,
  distance,
  lerp,
  projection,
  openingSpan,
  inside,
  signedArea,
} from "./geometry";
import { sections, dimensions, fit, fits, overlaps } from "./layout";
import { blankRoom } from "./Client";
const plumbing = ["Ванна", "Раковина", "Унитаз"];
const layers = ["Стены", "Двери", "Окна", "Сантехника", "Мебель"] as const;
type Layer = (typeof layers)[number];
type Tool = "Выбрать" | "Стены" | "Двери" | "Окна" | "Сантехника" | "Сдвиг";
type Snapshot = Pick<Project, "draft" | "rooms">;
type Props = {
  project: Project;
  current: Room;
  update: (p: Partial<Project>) => void;
  select: (id: string) => void;
  next: () => void;
};
type Drag = {
  start: Point;
  room: Room;
  index?: number;
  id?: string;
  pan?: Point;
  opening?: Opening;
};
export function positioned(list: Room[]) {
  let right = Math.max(0, ...list.map((r) => (r.shape ? r.shape.x + r.w : 0)));
  return list.map((room) => {
    if (room.shape) return room;
    const shape = emptyShape(right, 0);
    shape.openings = [
      {
        id: room.id + "window",
        width: room.w * 0.52,
        kind: "Окно",
        edge: 0,
        at: 0.5,
      },
    ];
    right += room.w;
    return { ...room, shape };
  });
}
const rounded = (n: number) => Math.round(n * 10) / 10;
const initialTools: [Tool, typeof PenTool][] = [
  ["Выбрать", Pointer],
  ["Стены", PenTool],
  ["Двери", DoorOpen],
  ["Окна", Columns2],
  ["Сантехника", Bath],
  ["Сдвиг", Hand],
];
const layerFor = (kind: Opening["kind"]) =>
  kind === "Окно" ? "Окна" : "Двери";
function labelPosition(poly: Point[]) {
  const { x, y, w, h } = bounds(poly);
  const walls = edges(poly);
  const center: Point = [x + w / 2, y + h / 2];
  const clearance = (p: Point) =>
    inside(p, poly, false)
      ? Math.min(...walls.map(({ a, b }) => projection(p, a, b).dist))
      : -1;
  if (clearance(center) >= Math.min(50, w * 0.38, h * 0.38)) return center;
  let best = center,
    score = -1;
  for (let i = 1; i < 10; i++)
    for (let j = 1; j < 10; j++) {
      const p: Point = [x + (w * i) / 10, y + (h * j) / 10];
      const value = clearance(p) - 0.1 * distance(p, center);
      if (value > score) {
        score = value;
        best = p;
      }
    }
  return best;
}
export function Drawing({ project, current, update, select, next }: Props) {
  const [tool, setTool] = useState<Tool>(project.draft ? "Стены" : "Выбрать");
  const [choice, choose] = useState<Opening["kind"]>("Вход");
  const [fixture, fixtureType] = useState(plumbing[0]);
  const [hidden, hide] = useState<Layer[]>([]);
  const [message, say] = useState("");
  const [active, activate] = useState("");
  const [panel, open] = useState<"layers" | "rooms" | "">("");
  const [history, remember] = useState<Snapshot[]>([]);
  const [size, setSize] = useState([800, 530]);
  const [zoom, scale] = useState(1);
  const [pan, move] = useState<Point>([0, 0]);
  const [cursor, hover] = useState<Point>();
  const [preview, render] = useState<Room>();
  const drag = useRef<Drag | null>(null);
  const board = useRef<SVGSVGElement>(null);
  const list = positioned(project.rooms);
  const r = list.find((o) => o.id === current.id) ?? list[0];
  const draft = project.draft,
    points = draft?.points ?? [];
  const opening = r.shape!.openings.find((o) => o.id === active);
  const selected = r.furn.find((f) => f.id === active);
  const [W, H] = size;
  const [frame, frameTo] = useState(() =>
    bounds([...list.flatMap(polygon), ...points]),
  );
  const unit = Math.max(
    0.01,
    Math.min((W - 70) / Math.max(7, frame.w), (H - 90) / Math.max(5, frame.h)) *
      zoom,
  );
  const transform = (p: Point): Point => [
    W / 2 + (p[0] - frame.x - frame.w / 2) * unit + pan[0],
    H / 2 + (p[1] - frame.y - frame.h / 2) * unit + pan[1],
  ];
  const [left, top] = transform([0, 0]);
  const locate = (e: React.PointerEvent): Point => {
    const rect = board.current!.getBoundingClientRect();
    return [
      rounded((e.clientX - rect.left - left) / unit),
      rounded((e.clientY - rect.top - top) / unit),
    ];
  };
  const center = (data: Room[] = list) => {
    frameTo(bounds([...data.flatMap(polygon), ...points]));
    scale(1);
    move([0, 0]);
  };
  useLayoutEffect(() => {
    const observer = new ResizeObserver((entries) => {
      const { width, height } = entries[0].contentRect;
      setSize([width, height]);
    });
    observer.observe(board.current!);
    return () => observer.disconnect();
  }, []);
  const visible = (l: Layer) => !hidden.includes(l);
  const show = (l: Layer) => hide((prev) => prev.filter((k) => l !== k));
  function snapshot() {
    remember((h) => [...h.slice(-29), { rooms: project.rooms, draft }]);
  }
  function commit(data: Room[], id = r.id, reset = false) {
    const error = invalidPlan(data);
    if (error) {
      say(error);
      return false;
    }
    snapshot();
    update({ rooms: data, draft: undefined });
    select(id);
    say("");
    if (reset) {
      frameTo(bounds(data.flatMap(polygon)));
      scale(1);
      move([0, 0]);
    }
    return true;
  }
  function change(b: Room, reset = false) {
    const adjusted = { ...b, furn: b.furn.map((f) => fit(f, b)) };
    return commit(
      list.map((o) => (o.id === b.id ? adjusted : o)),
      b.id,
      reset,
    );
  }
  function pick(id: string) {
    select(id);
    activate("");
    open("");
    say("");
  }
  function switchTool(t: Tool) {
    if (draft && t !== "Стены" && t !== "Сдвиг") {
      say("Сначала замкните контур или отмените рисование.");
      return;
    }
    if (t !== "Сдвиг") show("Стены");
    if (t === "Окна" || t === "Двери" || t === "Сантехника") show(t);
    setTool(t);
    activate("");
    open("");
    say("");
  }
  function start(replace = false) {
    if (draft) return;
    switchTool("Стены");
    update({ draft: { points: [], replace: replace ? r.id : undefined } });
    center();
    if (!replace) scale(0.65);
  }
  function finish() {
    if (!valid(points)) {
      say("Нужно хотя бы три точки без пересечений и площадь от 0,5 м².");
      return;
    }
    const target = list.find((o) => o.id === draft?.replace);
    const base = target ?? blankRoom("Гостиная", 0, 0, 1, 1);
    const made = {
      ...base,
      ...geometry(signedArea(points) < 0 ? points.slice().reverse() : points),
    };
    made.furn = made.furn.map((f) => fit(f, made));
    const data = target
      ? list.map((o) => (o.id === made.id ? made : o))
      : [...list, made];
    if (commit(data, made.id, true)) {
      setTool("Выбрать");
      activate("");
      hover(undefined);
    }
  }
  function undo() {
    if (draft) {
      update({
        draft: points.length
          ? { ...draft, points: points.slice(0, -1) }
          : undefined,
      });
      if (!points.length) setTool("Выбрать");
    } else if (history.length) {
      const prev = history.at(-1)!;
      update({ ...prev, draft: undefined });
      remember(history.slice(0, -1));
      activate("");
      select(prev.rooms.some((b) => b.id === r.id) ? r.id : prev.rooms[0].id);
      center(positioned(prev.rooms));
    }
    say("");
  }
  function placeOpening(
    b: Room,
    i: number,
    at: number,
    kind: Opening["kind"],
    id: string = uid(),
    width = kind === "Окно" ? 1.5 : 0.9,
  ) {
    const shape = b.shape!;
    const { a, b: end } = edges(polygon(b))[i],
      length = distance(a, end);
    const o: Opening = {
      id,
      edge: i,
      at,
      width: Math.min(width, length),
      kind,
    };
    return {
      ...b,
      shape: {
        ...shape,
        openings: [...shape.openings.filter((q) => q.id !== id), o],
      },
    };
  }
  function begin(e: React.PointerEvent<SVGSVGElement>) {
    if (!e.isPrimary || e.button !== 0) return;
    const pt = locate(e);
    const node = (e.target as Element).closest<SVGElement>("[data-room]");
    let b =
      list.find((o) => o.id === node?.dataset.room) ??
      list.find((o) => inside(pt, polygon(o)));
    say("");
    const capture = (d: Drag) => {
      drag.current = d;
      e.currentTarget.setPointerCapture(e.pointerId);
    };
    if (tool === "Сдвиг") {
      capture({ room: r, start: [e.clientX, e.clientY], pan });
      return;
    }
    if (tool === "Стены") {
      if (points.length >= 3 && distance(pt, points[0]) * unit < 13) {
        finish();
        return;
      }
      if (points.length && distance(pt, points.at(-1)!) < 0.19) return;
      update({ draft: { ...draft, points: [...points, pt] } });
      hover(undefined);
      return;
    }
    if (tool === "Двери" || tool === "Окна") {
      const near = list
        .flatMap((room) =>
          edges(polygon(room)).map(({ a, b, i }) => ({
            room,
            i,
            ...projection(pt, a, b),
          })),
        )
        .sort((l, m) => l.dist - m.dist || (l.room.id === r.id ? -1 : 1))[0];
      if (near.dist * unit > 25) {
        say("Нажмите ближе к стене.");
        return;
      }
      const id = uid(),
        kind = tool === "Окна" ? "Окно" : choice;
      const next = placeOpening(near.room, near.i, near.at, kind, id);
      if (change(next)) {
        activate(id);
        setTool("Выбрать");
      }
      return;
    }
    if (!b) {
      activate("");
      if (tool === "Сантехника") say("Выберите точку внутри помещения.");
      return;
    }
    if (tool === "Сантехника") {
      const f = fit(
        {
          id: uid(),
          type: fixture,
          angle: 0,
          x: (pt[0] - b.shape!.x) / b.w,
          y: (pt[1] - b.shape!.y) / b.h,
        },
        b,
      );
      if (!fits(f, b)) {
        say("Предмет выходит за стену. Выберите другое место.");
        return;
      }
      if (change({ ...b, furn: [...b.furn, f] })) {
        activate(f.id);
        setTool("Выбрать");
      }
      return;
    }
    pick(b.id);
    const item = node?.dataset.item;
    const index = node?.dataset.index;
    if (item) activate(item);
    capture({
      start: pt,
      room: b,
      id: item,
      index: index === undefined ? undefined : Number(index),
      opening: b.shape!.openings.find((o) => o.id === item),
    });
  }
  function motion(e: React.PointerEvent<SVGSVGElement>) {
    if (!e.isPrimary) return;
    const pt = locate(e),
      d = drag.current;
    if (!d) {
      if (tool === "Стены") hover(pt);
      return;
    }
    if (d.pan) {
      move([
        d.pan[0] + e.clientX - d.start[0],
        d.pan[1] + e.clientY - d.start[1],
      ]);
      return;
    }
    const b = d.room,
      shape = b.shape!;
    if (d.opening) {
      const o = d.opening;
      const edge = edges(polygon(b))[o.edge];
      render(
        placeOpening(
          b,
          o.edge,
          projection(pt, edge.a, edge.b).at,
          o.kind,
          o.id,
          o.width,
        ),
      );
    } else if (d.index !== undefined) {
      const poly = polygon(b);
      poly[d.index] = pt;
      if (valid(poly) && signedArea(poly) > 0) {
        render({ ...b, ...geometry(poly, shape.openings) });
        say("");
      } else {
        render(undefined);
        say("Стены не должны пересекаться.");
      }
    } else {
      const dx = pt[0] - d.start[0],
        dy = pt[1] - d.start[1];
      if (d.id)
        render({
          ...b,
          furn: b.furn.map((f) =>
            f.id !== d.id
              ? f
              : fit(
                  {
                    ...f,
                    x: f.x + dx / b.w,
                    y: f.y + dy / b.h,
                    example: false,
                  },
                  b,
                ),
          ),
        });
      else
        render({
          ...b,
          shape: { ...shape, x: round(shape.x + dx), y: round(shape.y + dy) },
        });
    }
  }
  function drop() {
    if (preview) change(preview);
    render(undefined);
    drag.current = null;
  }
  function remove() {
    if (active) {
      if (
        change({
          ...r,
          shape: {
            ...r.shape!,
            openings: r.shape!.openings.filter((o) => o.id !== active),
          },
          furn: r.furn.filter((f) => f.id !== active),
        })
      )
        activate("");
    } else if (
      list.length > 1 &&
      confirm("Удалить помещение вместе с мебелью и сметой?")
    ) {
      const rest = list.filter((o) => o.id !== r.id);
      commit(rest, rest[0].id, true);
    }
  }
  const hints: Record<Tool, string> = {
    Выбрать:
      "Тяните за угол, чтобы изменить стену. За пол можно переместить комнату.",
    Стены: points.length
      ? "Отметьте углы по порядку и замкните контур первой точкой."
      : "Отметьте первый угол на сетке. Шаг 10 см.",
    Двери: "Нажмите на стену, чтобы поставить дверь.",
    Окна: "Нажмите на стену, чтобы поставить окно.",
    Сантехника: "Нажмите внутри комнаты, чтобы поставить предмет.",
    Сдвиг: "Тяните за поле, чтобы сдвинуть чертёж.",
  };
  const fields = draft ? (
    <div className="draftSteps">
      <h3>
        {draft.blank
          ? "Первая комната"
          : draft.replace
            ? "Новый контур"
            : "Новая комната"}
      </h3>
      <p>
        Отметьте углы по порядку. Чтобы закончить, нажмите на первую точку или
        «Замкнуть».
      </p>
      <h3>
        Стены{" "}
        <span>
          {points.length > 2 && valid(points)
            ? num(Math.abs(signedArea(points)), 2) + " м²"
            : ""}
        </span>
      </h3>
      {points.length < 2 ? (
        <p>Длины появятся после второй точки.</p>
      ) : (
        points.slice(1).map((pt, i) => (
          <div key={i}>
            Стена {i + 1}
            <span>{num(distance(points[i], pt), 2)} м</span>
          </div>
        ))
      )}
      {points.length > 2 && (
        <div>
          Замыкающая<span>{num(distance(points[0], points.at(-1)!), 2)} м</span>
        </div>
      )}
    </div>
  ) : (
    <>
      <h3>
        Помещения{" "}
        <span>
          {num(
            list.reduce((s, b) => s + area(b), 0),
            2,
          )}{" "}
          м²
        </span>
      </h3>
      <div className="roomChoices">
        {list.map((b) => (
          <button
            key={b.id}
            aria-pressed={r.id === b.id}
            onClick={() => {
              pick(b.id);
              if (!draft) setTool("Выбрать");
            }}
          >
            {b.type}
            <span>{num(area(b), 2)} м²</span>
          </button>
        ))}
      </div>
      <button className="addContour" disabled={!!draft} onClick={() => start()}>
        <Plus />
        Добавить комнату
      </button>
      {!draft && (
        <div className="properties">
          {opening ? (
            <>
              <h3>{opening.kind}</h3>
              <Measure
                label="Ширина, м"
                value={Math.min(
                  opening.width,
                  distance(
                    polygon(r)[opening.edge],
                    polygon(r)[(opening.edge + 1) % polygon(r).length],
                  ),
                )}
                max={distance(
                  polygon(r)[opening.edge],
                  polygon(r)[(opening.edge + 1) % polygon(r).length],
                )}
                onSet={(width) =>
                  change(
                    placeOpening(
                      r,
                      opening.edge,
                      opening.at,
                      opening.kind,
                      opening.id,
                      width,
                    ),
                  )
                }
              />
              <p>Переместите проём вдоль стены на чертеже.</p>
            </>
          ) : selected ? (
            <>
              <h3>{selected.type}</h3>
              <p>
                {dimensions(selected)
                  .map((x) => num(x * 100, 1))
                  .join(" × ")}{" "}
                см · {selected.angle}°
              </p>
              <button
                onClick={() =>
                  change({
                    ...r,
                    furn: r.furn.map((f) =>
                      f.id === active
                        ? { ...f, angle: (f.angle + 90) % 360 }
                        : f,
                    ),
                  })
                }
              >
                Повернуть на 90°
              </button>
            </>
          ) : (
            <>
              <label>
                Назначение
                <select
                  value={r.type}
                  onChange={(e) => change({ ...r, type: e.target.value })}
                >
                  {rooms.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
              <div className="measurePair">
                {(["w", "h"] as const).map((key) => (
                  <Measure
                    key={key}
                    value={round(r[key])}
                    label={key === "w" ? "Ширина, м" : "Длина, м"}
                    min={0.5}
                    onSet={(v) => change({ ...r, [key]: v }, true)}
                  />
                ))}
              </div>
              <button onClick={() => start(true)}>
                <PenTool />
                Изменить контур
              </button>
            </>
          )}
          {(active || list.length > 1) && (
            <button className="erase" onClick={remove}>
              <Trash2 />
              Удалить {active ? "объект" : "помещение"}
            </button>
          )}
        </div>
      )}
    </>
  );
  const problem = list.some((room) =>
    room.furn.some((f) => !fits(f, room) || overlaps(f, room)),
  );
  const dismiss = (
    <button
      className="closeDrawing"
      aria-label="Вернуться к чертежу"
      onClick={() => open("")}
    >
      <X />
    </button>
  );
  return (
    <div className="drafting" data-open={panel}>
      <aside className="drawLeft">
        {dismiss}
        <h2>Инструменты</h2>
        <div className="toolList">
          {initialTools.map(([t, Icon]) => (
            <button
              key={t}
              aria-pressed={tool === t}
              onClick={() => {
                if (t === "Стены" && !draft) start(list.length === 1);
                else switchTool(t);
              }}
            >
              <Icon />
              {t}
            </button>
          ))}
        </div>
        <div className="layerList">
          <h3>Слои</h3>
          {layers.map((l) => (
            <button
              key={l}
              aria-pressed={visible(l)}
              onClick={() => (visible(l) ? hide([...hidden, l]) : show(l))}
            >
              {visible(l) ? <Eye /> : <EyeOff />}
              {l}
            </button>
          ))}
        </div>
      </aside>
      <div className="drawingPaper">
        <div className="mobileDrawing">
          <button onClick={() => open("layers")}>
            <Layers3 />
            {tool}
          </button>
          <button onClick={() => open("rooms")}>
            {draft ? "Размеры" : active ? "Свойства" : r.type}
            <ChevronRight />
          </button>
        </div>
        <div className="drawTop">
          <div className="zooms">
            <button
              title="Отменить"
              disabled={!draft && !history.length}
              onClick={undo}
            >
              <Undo2 />
            </button>
            <button
              title="Уменьшить чертёж"
              onClick={() => scale(Math.max(0.2, zoom / 1.25))}
            >
              <Minus />
            </button>
            <button title="Показать всё" onClick={() => center()}>
              <Scan />
            </button>
            <button
              title="Увеличить чертёж"
              onClick={() => scale(Math.min(5, zoom * 1.25))}
            >
              <Plus />
            </button>
          </div>
          {draft ? (
            <div className="drawingActions">
              <button
                onClick={() => {
                  update({ draft: undefined });
                  setTool("Выбрать");
                  say("");
                }}
              >
                <X />
                Отмена
              </button>
              <button
                className="primary"
                disabled={points.length < 3}
                onClick={finish}
              >
                <Check />
                Замкнуть
              </button>
            </div>
          ) : tool === "Двери" ? (
            <select
              aria-label="Тип двери"
              value={choice}
              onChange={(e) => choose(e.target.value as Opening["kind"])}
            >
              <option value="Вход">Входная дверь</option>
              <option value="Дверь">Межкомнатная</option>
            </select>
          ) : tool === "Сантехника" ? (
            <select
              aria-label="Сантехника"
              value={fixture}
              onChange={(e) => fixtureType(e.target.value)}
            >
              {plumbing.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          ) : (
            <span>Сетка 10 см</span>
          )}
        </div>
        <svg
          ref={board}
          className="floor"
          data-tool={tool}
          aria-label="Чертёж квартиры"
          onPointerDown={begin}
          onPointerMove={motion}
          onPointerUp={drop}
          onPointerCancel={() => {
            drag.current = null;
            render(undefined);
          }}
          onPointerLeave={() => hover(undefined)}
        >
          <defs>
            <pattern
              id="smallGrid"
              x={left}
              y={top}
              width={unit / 10}
              height={unit / 10}
              patternUnits="userSpaceOnUse"
            >
              <path
                d={`M0 ${unit / 10}V0H${unit / 10}`}
                stroke="#e8e7df"
                strokeWidth="1"
                fill="none"
              />
            </pattern>
            <pattern
              id="metre"
              x={left}
              y={top}
              width={unit}
              height={unit}
              patternUnits="userSpaceOnUse"
            >
              <path
                d={`M0 ${unit}V0H${unit}`}
                stroke="#d2d3c9"
                strokeWidth="1.6"
                fill="none"
              />
            </pattern>
          </defs>
          {unit > 44 && (
            <rect width="100%" height="100%" fill="url(#smallGrid)" />
          )}
          <rect width="100%" height="100%" fill="url(#metre)" />
          {list.map((base) => {
            const b = preview?.id === base.id ? preview : base,
              shape = b.shape!,
              poly = polygon(b),
              screen = poly.map(transform),
              sel = b.id === r.id;
            const [x, y] = labelPosition(screen);
            if (draft?.blank) return null;
            return (
              <g
                key={b.id}
                data-room={b.id}
                opacity={draft?.replace === b.id ? 0.22 : 1}
              >
                <polygon
                  points={screen.join(" ")}
                  fill={sel ? "#f9e8d9cc" : "#fefdfade"}
                  stroke={visible("Стены") ? "#40443f" : "none"}
                  strokeWidth={Math.max(4, Math.min(10, unit * 0.11))}
                  strokeLinejoin="round"
                />
                {b.furn.map((f) => {
                  const wet = plumbing.includes(f.type);
                  if (!visible(wet ? "Сантехника" : "Мебель")) return null;
                  const [cx, cy] = transform([
                      shape.x + b.w * f.x,
                      shape.y + b.h * f.y,
                    ]),
                    [a, d] = dimensions(f).map((v) => v * unit);
                  const color =
                    active === f.id ? "#ce5022" : wet ? "#408199" : "#817762";
                  return (
                    <g
                      key={f.id}
                      data-room={b.id}
                      data-item={f.id}
                      transform={`translate(${cx} ${cy}) rotate(${f.angle})`}
                      stroke={color}
                      fill={wet ? "#e4f3f7" : "#efe5d4"}
                      strokeWidth={active === f.id ? 2 : 1}
                    >
                      {sections(f).map(({ x, y, w, d }, i) => (
                        <rect
                          key={i}
                          x={(x - w / 2) * unit}
                          y={(y - d / 2) * unit}
                          width={w * unit}
                          height={d * unit}
                          rx={Math.min(5, (d * unit) / 4)}
                        />
                      ))}
                      {wet ? (
                        <>
                          <rect
                            x={-a * 0.39}
                            y={-d * 0.32}
                            width={a * 0.78}
                            height={d * 0.69}
                            rx={d * 0.26}
                            fill="white"
                          />
                          <circle cy={-d * 0.18} r={2} fill={color} />
                        </>
                      ) : (
                        <line
                          x1={-a * 0.4}
                          x2={a * 0.4}
                          y1={-d * 0.32}
                          y2={-d * 0.32}
                        />
                      )}
                    </g>
                  );
                })}
                {inside([x, y], screen, false) &&
                  b.w * unit > 72 &&
                  b.h * unit > 45 && (
                    <text
                      x={x}
                      y={y - 3}
                      className="roomLabel"
                      fontSize={Math.min(
                        16,
                        (b.w * unit) / (b.type.length * 0.67),
                      )}
                    >
                      {b.type}
                      <tspan x={x} dy={18} fontSize={12}>
                        {num(area(b), 2)} м²
                      </tspan>
                    </text>
                  )}
              </g>
            );
          })}
          {list.map((base) => {
            const b = preview?.id === base.id ? preview : base,
              walls = edges(polygon(b).map(transform));
            return b.shape!.openings.map((o) => {
              if (!visible(layerFor(o.kind))) return null;
              const { a, b: end } = walls[o.edge],
                len = distance(a, end);
              const span = openingSpan(o, len / unit),
                width = span.width * unit,
                [x, y] = lerp(a, end, (span.start * unit) / len);
              const color =
                active === o.id
                  ? "#e8642b"
                  : o.kind === "Вход"
                    ? "#bf5027"
                    : o.kind === "Окно"
                      ? "#418aaa"
                      : "#6b705f";
              return (
                <g
                  key={o.id}
                  data-room={b.id}
                  data-item={o.id}
                  transform={`translate(${x} ${y}) rotate(${(Math.atan2(end[1] - a[1], end[0] - a[0]) * 180) / Math.PI})`}
                  stroke={color}
                  strokeWidth={2}
                >
                  <rect
                    width={width}
                    y={-5}
                    height={10}
                    fill="white"
                    stroke="none"
                  />
                  {o.kind === "Окно" ? (
                    <rect y={-2.5} width={width} height={5} fill="#c1e4ee" />
                  ) : (
                    <>
                      <path
                        d={`M0 0V${width} A${width} ${width} 0 0 0 ${width} 0`}
                        fill="none"
                        strokeWidth={1.2}
                      />
                      <line y2={width} strokeWidth={3} />
                      {o.kind === "Вход" && (
                        <path
                          d={`M${width / 2 - 5} -17h10l-5 8z`}
                          fill={color}
                        />
                      )}
                    </>
                  )}
                  <rect
                    width={width}
                    y={-10}
                    height={20}
                    fill="transparent"
                    stroke={active === o.id ? color : "none"}
                  />
                </g>
              );
            });
          })}
          {visible("Стены") &&
            !draft &&
            edges(polygon(preview ?? r).map(transform)).map(
              ({ a, b: end, i }) => {
                const len = distance(a, end),
                  [cx, cy] = lerp(a, end, 0.5);
                if (len < 56) return null;
                const angle =
                  (Math.atan2(end[1] - a[1], end[0] - a[0]) * 180) / Math.PI;
                return (
                  <g
                    key={i}
                    transform={`translate(${cx} ${cy}) rotate(${angle})`}
                  >
                    <text
                      transform={`translate(0 -13) rotate(${Math.abs(angle) > 90 ? 180 : 0})`}
                      className="length"
                    >
                      {num(len / unit, 2)} м
                    </text>
                  </g>
                );
              },
            )}
          {visible("Стены") &&
            tool === "Выбрать" &&
            polygon(preview ?? r)
              .map(transform)
              .map(([x, y], i) => (
                <circle
                  data-room={r.id}
                  key={i}
                  data-index={i}
                  cx={x}
                  cy={y}
                  r={6}
                  fill="white"
                  stroke="#d2582c"
                  strokeWidth={2}
                />
              ))}
          {draft && (
            <g stroke="#cf5325" strokeWidth={3} fill="white">
              <polyline
                fill="#ee8e5526"
                points={points.map(transform).join(" ")}
              />
              {cursor && points.length > 0 && (
                <polyline
                  strokeDasharray="5 5"
                  points={[points.at(-1)!, cursor].map(transform).join(" ")}
                />
              )}
              {points.slice(1).map((pt, i) => {
                const [cx, cy] = transform(lerp(points[i], pt, 0.5)),
                  vertical =
                    Math.abs(points[i][1] - pt[1]) >
                    Math.abs(points[i][0] - pt[0]);
                return distance(points[i], pt) * unit >= 42 ? (
                  <text
                    key={i}
                    className="length"
                    x={vertical ? cx + 28 : cx}
                    y={vertical ? cy : cy - 13}
                  >
                    {num(distance(points[i], pt), 2)} м
                  </text>
                ) : null;
              })}
              {cursor && points.length > 0 && tool === "Стены" && (
                <text
                  className="length"
                  x={transform(cursor)[0]}
                  y={transform(cursor)[1] - 20}
                >
                  {num(distance(cursor, points.at(-1)!), 2)} м
                </text>
              )}
              {points.map(transform).map(([x, y], i) => (
                <circle key={i} cx={x} cy={y} r={i ? 4 : 8} />
              ))}
            </g>
          )}
        </svg>
        <div className="drawNote" role="status" data-error={!!message}>
          {message ||
            (draft?.replace && !draft.blank
              ? "Новый контур заменит стены и проёмы этой комнаты. "
              : "") + hints[tool]}
        </div>
        {problem && !message && (
          <small className="warn">
            Проверьте расстановку — есть пересечения или выход за стены.
          </small>
        )}
        <button className="begin proceed" disabled={!!draft} onClick={next}>
          <Armchair />
          Расставить мебель
          <ChevronRight />
        </button>
      </div>
      <aside className="drawRight">
        {dismiss}
        {fields}
        <button className="begin proceed" disabled={!!draft} onClick={next}>
          Расставить мебель
          <ChevronRight />
        </button>
      </aside>
      {panel && (
        <button
          className="drawScrim"
          onClick={() => open("")}
          aria-label="Закрыть панель"
        />
      )}
    </div>
  );
}
function Measure({
  label,
  value,
  onSet,
  min = 0.2,
  max = 100,
}: {
  label: string;
  value: number;
  onSet: (v: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        key={value}
        min={min}
        max={max}
        step=".01"
        defaultValue={round(value)}
        onBlur={(e) => {
          const n = Number(e.target.value);
          if (n >= min && n <= max && n !== value) onSet(round(n));
          e.target.value = String(round(value));
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
    </label>
  );
}
