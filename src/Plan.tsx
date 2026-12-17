import { useLayoutEffect, useRef, useState, useEffect } from "react";
import {
  Armchair,
  Expand,
  Minus,
  Plus,
  X,
  Grid2X2,
  Box,
  RotateCcw,
  RotateCw,
  Trash2,
  Undo2,
  Search,
  ChevronLeft,
  ChevronRight,
  Scan,
  ChevronDown,
  Camera,
} from "lucide-react";
import { Room, Furniture, area, num, uid } from "./model";
import { dimensions, sizes, fit, fits, place, overlaps } from "./layout";
import { scene } from "./scene";
const heights: Record<string, number> = {
  Торшер: 1.75,
  Растение: 1.52,
  Телевизор: 1.37,
  Шкаф: 2.1,
  Стол: 0.58,
  Ванна: 0.65,
};
function Preview({ type }: { type: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const [w, h] = sizes[type];
    const draw = () => {
      if (el.clientWidth)
        scene(
          el,
          {
            type: "",
            w,
            h,
            furn: [{ type, id: "model", x: 0.5, y: 0.5, angle: 0 }],
          },
          25,
          24,
          1,
          false,
          false,
          "",
          heights[type] ?? 0.95,
        );
    };
    const resize = new ResizeObserver(draw);
    resize.observe(el);
    return () => resize.disconnect();
  }, [type]);
  return <canvas aria-hidden ref={ref} />;
}
export function Plan({
  r,
  update,
  search,
}: {
  r: Room;
  update: (s: Partial<Room>) => void;
  search: (q: string) => void;
}) {
  const [zoom, Z] = useState(1),
    [full, F] = useState(false),
    [grid, G] = useState(false),
    [id, select] = useState(""),
    [top, view] = useState(false),
    [angle, A] = useState(32),
    [pitch, P] = useState(32);
  const shelf = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null),
    projection = useRef<ReturnType<typeof scene> | null>(null);
  const drag = useRef<{
    x: number;
    y: number;
    a: number;
    p: number;
    f?: Furniture;
    moved: boolean;
  } | null>(null);
  const [history, H] = useState<Furniture[][]>([]);
  const remember = () => H((h) => [...h.slice(-29), r.furn]);
  const setFurniture = (f: Furniture) =>
    update({
      furn: r.furn.map((g) =>
        g.id === f.id ? fit({ ...f, example: false }, r) : g,
      ),
    });
  const resize = (f: Furniture) => {
    const next = fit(f, r);
    setFurniture(fits(next, r) ? next : place(next, r));
  };
  const selected = r.furn.find((f) => f.id === id);
  const turn = (angle: number) => {
    if (selected) setFurniture({ ...selected, angle });
  };
  const reset = () => {
    Z(1);
    A(32);
    P(32);
  };
  const remove = () => {
    remember();
    update({ furn: r.furn.filter((f) => f.id !== id) });
    select("");
  };
  useLayoutEffect(() => {
    const el = canvas.current!;
    const draw = () => {
      if (!el.clientWidth || !el.clientHeight) return;
      projection.current = scene(el, r, angle, pitch, zoom, top, grid, id);
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(el);
    return () => observer.disconnect();
  }, [r, angle, pitch, zoom, top, grid, id]);
  useEffect(() => {
    function esc(e: KeyboardEvent) {
      if (e.key === "Escape" && !document.querySelector("dialog, .scrim")) {
        if (full) F(false);
        else select("");
      }
    }
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [full]);
  function hit(e: React.PointerEvent<HTMLCanvasElement>) {
    const b = e.currentTarget.getBoundingClientRect();
    return projection.current?.hit(e.clientX - b.left, e.clientY - b.top) || "";
  }
  return (
    <div className={"planblock " + (full ? "full" : "")}>
      <div className="cardhead">
        <h2>
          {r.type}
          <span>{num(area(r), 2)} м²</span>
        </h2>
        <div className="actions">
          <div className="views">
            {["2D", "3D"].map((v, i) => (
              <button
                key={v}
                aria-pressed={top === (i === 0)}
                onClick={() => {
                  view(!i);
                  Z(1);
                }}
              >
                {i ? <Box /> : <Scan />}
                {v}
              </button>
            ))}
          </div>
          <button
            title="Сетка 50 см"
            aria-pressed={grid}
            onClick={() => G(!grid)}
          >
            <Grid2X2 />
          </button>
          <button
            title="Скачать вид комнаты"
            onClick={() => {
              const el = canvas.current!,
                img = document.createElement("canvas");
              img.width = el.width;
              img.height = el.height;
              const c = img.getContext("2d")!;
              c.fillStyle = "#f0f1ed";
              c.fillRect(0, 0, img.width, img.height);
              c.drawImage(el, 0, 0);
              const a = document.createElement("a");
              a.href = img.toDataURL();
              a.download = r.type + ".png";
              a.click();
            }}
          >
            <Camera />
          </button>
          <button
            title={full ? "Свернуть" : "Развернуть план"}
            onClick={() => F(!full)}
          >
            {full ? <X /> : <Expand />}
          </button>
        </div>
      </div>
      <div className="stage">
        <canvas
          ref={canvas}
          tabIndex={0}
          aria-label="План комнаты. Перетащите мебель или фон для поворота камеры. Стрелки перемещают выбранный предмет."
          onKeyDown={(e) => {
            if (!selected) return;
            if (e.key === "Delete") remove();
            if (e.key.startsWith("Arrow")) {
              e.preventDefault();
              remember();
              const d = e.shiftKey ? 0.1 : 0.01;
              setFurniture({
                ...selected,
                x:
                  selected.x +
                  ((Number(e.key === "ArrowRight") -
                    Number(e.key === "ArrowLeft")) *
                    d) /
                    r.w,
                y:
                  selected.y +
                  ((Number(e.key === "ArrowDown") -
                    Number(e.key === "ArrowUp")) *
                    d) /
                    r.h,
              });
            }
          }}
          onPointerDown={(e) => {
            if (!e.isPrimary) return;

            e.currentTarget.setPointerCapture(e.pointerId);
            const key = hit(e);
            select(key);
            drag.current = {
              x: e.clientX,
              y: e.clientY,
              a: angle,
              p: pitch,
              f: r.furn.find((f) => f.id === key),
              moved: false,
            };
          }}
          onPointerMove={(e) => {
            if (!e.isPrimary) return;
            const d = drag.current;
            if (!d) {
              e.currentTarget.style.cursor = hit(e)
                ? "move"
                : top
                  ? "default"
                  : "grab";
              return;
            }
            const x = e.clientX - d.x,
              y = e.clientY - d.y;
            if (Math.hypot(x, y) < 2 && !d.moved) return;
            if (d.f) {
              if (!d.moved) remember();
              const [dx, dy] = projection.current!.unproject(x, y);
              setFurniture({
                ...d.f,
                x: d.f.x + dx / r.w,
                y: d.f.y + dy / r.h,
              });
            } else if (!top) {
              A(d.a - x * 0.53);
              P(Math.min(78, Math.max(14, d.p + y * 0.28)));
            }
            d.moved = true;
          }}
          onLostPointerCapture={() => (drag.current = null)}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        />
        <div className="plan-bottom">
          <div className="zooms">
            <button
              title="Отменить действие"
              disabled={!history.length}
              onClick={() => {
                update({ furn: history.at(-1)!.map((f) => fit(f, r)) });
                H(history.slice(0, -1));
                select("");
              }}
            >
              <Undo2 />
            </button>
            {!top && (
              <>
                <button
                  title="Повернуть комнату влево"
                  onClick={() => A(angle - 30)}
                >
                  <RotateCcw />
                </button>
                <button
                  title="Повернуть комнату вправо"
                  onClick={() => A(angle + 30)}
                >
                  <RotateCw />
                </button>
              </>
            )}
          </div>
          <span className="rotateHint">
            {top ? "Вид сверху" : "Тяните за фон, чтобы вращать комнату"}
          </span>
          <div className="zooms">
            <button
              title="Уменьшить"
              disabled={zoom <= 0.5}
              onClick={() => Z(Math.max(0.5, zoom - 0.1))}
            >
              <Minus />
            </button>
            <button title="Сбросить вид" onClick={reset}>
              {Math.round(zoom * 100)}%
            </button>
            <button
              title="Увеличить"
              disabled={zoom >= 2}
              onClick={() => Z(Math.min(2, zoom + 0.1))}
            >
              <Plus />
            </button>
          </div>
        </div>
      </div>
      <div className="tools">
        <div className="toolrow">
          <h3>{selected ? "Параметры" : "Добавить мебель"}</h3>
          <div className="objectSelect">
            <Armchair />
            <select
              aria-label="Выбрать предмет"
              value={selected?.id || ""}
              onChange={(e) => select(e.target.value)}
            >
              <option value="">На плане · {r.furn.length}</option>
              {r.furn.map((f, i) => (
                <option value={f.id} key={f.id}>
                  {f.type} · {i + 1}
                </option>
              ))}
            </select>
            <ChevronDown />
          </div>
          {selected ? (
            <button title="Снять выделение" onClick={() => select("")}>
              <X />
            </button>
          ) : (
            <>
              <button
                className="paging"
                title="Предыдущие предметы"
                onClick={() =>
                  shelf.current?.scrollBy({ left: -330, behavior: "smooth" })
                }
              >
                <ChevronLeft />
              </button>
              <button
                className="paging"
                title="Следующие предметы"
                onClick={() =>
                  shelf.current?.scrollBy({ left: 330, behavior: "smooth" })
                }
              >
                <ChevronRight />
              </button>
            </>
          )}
        </div>
        {!selected && (
          <div className="palette" ref={shelf}>
            {Object.keys(sizes).map((type) => (
              <button
                title={"Добавить · " + type}
                key={type}
                onClick={() => {
                  remember();
                  const f = place(
                    { id: uid(), type, x: 0.5, y: 0.5, angle: 0 },
                    r,
                  );
                  update({ furn: [...r.furn, f] });
                  select(f.id);
                }}
              >
                <Preview type={type} />
                <span>{type}</span>
                <Plus />
              </button>
            ))}
          </div>
        )}
        {selected ? (
          <>
            <div className="turn">
              <button
                title="Повернуть на −15°"
                onClick={() => {
                  remember();
                  turn((selected.angle + 345) % 360);
                }}
              >
                <RotateCcw />
              </button>
              <input
                type="range"
                min="0"
                max="360"
                step="1"
                value={selected.angle}
                aria-label="Поворот мебели"
                onPointerDown={remember}
                onKeyDown={(e) => {
                  if (!e.repeat) remember();
                }}
                onChange={(e) => turn(+e.target.value)}
              />
              <button
                title="Повернуть на 15°"
                onClick={() => {
                  remember();
                  turn((selected.angle + 15) % 360);
                }}
              >
                <RotateCw />
              </button>
              <label key={selected.id + "-" + selected.angle}>
                <input
                  type="number"
                  aria-label="Угол в градусах"
                  min={0}
                  max={360}
                  defaultValue={selected.angle}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                  }}
                  onBlur={(e) => {
                    const n = Math.round(+e.target.value);
                    if (n !== selected.angle && n >= 0 && n <= 360) {
                      remember();
                      turn(n);
                    } else e.target.value = String(selected.angle);
                  }}
                />
                °
              </label>
              <button
                title="Найти цену в Беларуси"
                onClick={() => {
                  F(false);
                  search(selected.type);
                }}
              >
                <Search />
              </button>
              <button title="Удалить предмет" onClick={remove}>
                <Trash2 />
              </button>
            </div>
            <div className="objmeta">
              <div className="sizeEdit">
                {(["width", "depth"] as const).map((key, i) => (
                  <label key={selected.id + key + dimensions(selected)[i]}>
                    {i ? "Глубина" : "Ширина"}{" "}
                    <input
                      aria-label={(i ? "Глубина" : "Ширина") + " предмета, см"}
                      type="number"
                      min="10"
                      max="800"
                      defaultValue={Math.round(dimensions(selected)[i] * 100)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") e.currentTarget.blur();
                      }}
                      onBlur={(e) => {
                        const value = Math.round(+e.target.value);
                        if (
                          value >= 10 &&
                          value <= 800 &&
                          value !== Math.round(dimensions(selected)[i] * 100)
                        ) {
                          remember();
                          resize({ ...selected, [key]: value / 100 });
                        } else
                          e.target.value = String(
                            Math.round(dimensions(selected)[i] * 100),
                          );
                      }}
                    />{" "}
                    см
                  </label>
                ))}
                {selected.type === "Диван" && (
                  <select
                    aria-label="Форма дивана"
                    value={selected.corner || ""}
                    onChange={(e) => {
                      remember();
                      const corner = e.target.value as Furniture["corner"];
                      resize({
                        ...selected,
                        corner: corner || undefined,
                        depth:
                          !!selected.corner === !!corner
                            ? selected.depth
                            : undefined,
                      });
                    }}
                  >
                    <option value="">Прямой</option>
                    <option value="left">Угол слева</option>
                    <option value="right">Угол справа</option>
                  </select>
                )}
              </div>
              <b role="status">
                {!fits(selected, r)
                  ? "Выходит за контур"
                  : overlaps(selected, r)
                    ? "Предметы пересекаются"
                    : ""}
              </b>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
