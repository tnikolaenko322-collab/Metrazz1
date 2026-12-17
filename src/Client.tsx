import { useLayoutEffect, useRef, useState } from "react";
import {
  Box,
  Scan,
  LayoutDashboard,
  Square,
  HardDrive,
  ChevronRight,
  Move3d,
  PenTool,
} from "lucide-react";
import { demo, makeRoom, Project, Room, uid } from "./model";
import { emptyShape, Opening } from "./geometry";
import { scene } from "./scene";

export function blankRoom(
  type: string,
  x: number,
  y: number,
  w: number,
  h: number,
): Room {
  return { ...makeRoom(type), w, h, shape: emptyShape(x, y), furn: [] };
}
function sampleApartment() {
  const living = blankRoom("Гостиная", 0, 0, 5, 4);
  const kitchen = blankRoom("Кухня", 5, 0, 3.5, 4);
  const hall = blankRoom("Прихожая", 0, 4, 5, 2);
  const bathroom = blankRoom("Ванная", 5, 4, 3.5, 2);
  function put(
    r: Room,
    edge: number,
    at: number,
    kind: Opening["kind"],
    width: number,
  ) {
    r.shape!.openings.push({ id: uid(), edge, at, kind, width });
  }
  put(living, 0, 0.5, "Окно", 2.4);
  put(kitchen, 0, 0.5, "Окно", 1.6);
  put(kitchen, 3, 0.35, "Дверь", 0.9);
  put(living, 2, 0.65, "Дверь", 0.9);
  put(bathroom, 3, 0.5, "Дверь", 0.8);
  put(hall, 2, 0.35, "Вход", 1);
  bathroom.furn = [
    { id: uid(), type: "Ванна", x: 0.69, y: 0.24, angle: 0 },
    { id: uid(), type: "Раковина", x: 0.85, y: 0.82, angle: 180 },
  ];
  return [living, kitchen, hall, bathroom];
}
export function clientProject(client: string, name: string, preset: number) {
  const project = demo(),
    apartment = preset === 1;
  project.client = client;
  project.name = name || (apartment ? "Квартира" : "Комната") + " · " + client;
  project.rooms = apartment
    ? sampleApartment()
    : [blankRoom("Гостиная", 0, 0, 5, 3.6)];
  if (preset === 2)
    project.draft = { points: [], replace: project.rooms[0].id, blank: true };
  project.view = "Чертёж";
  return project;
}
export function Welcome({
  start,
  example,
  back,
}: {
  start: (p: Project) => void;
  example: () => void;
  back?: () => void;
}) {
  const [preset, choose] = useState(0),
    [top, view] = useState(false),
    [angle, rotate] = useState(32);
  const image = useRef<HTMLCanvasElement>(null),
    drag = useRef<number | null>(null);
  const [sample] = useState(() => demo().rooms[0]);
  useLayoutEffect(() => {
    const canvas = image.current!;
    const draw = () => {
      if (canvas.clientWidth)
        scene(canvas, sample, angle, 32, 1, top, false, "");
    };
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    draw();
    return () => observer.disconnect();
  }, [angle, top, sample]);
  return (
    <div className="intro">
      <div className="introHeader">
        <div className="logo">
          <svg viewBox="0 0 34 31" aria-hidden>
            <path d="M1 28V3h24v7H8v18zm11 0V14h14V3h7v25z" />
          </svg>
          метраж<span>.</span>
        </div>
        <button onClick={back || example}>
          {back ? "К моим проектам" : "Открыть пример"}
          <ChevronRight />
        </button>
      </div>
      <div className="introBody">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            start(
              clientProject(
                String(data.get("client")).trim(),
                String(data.get("name")).trim(),
                preset,
              ),
            );
          }}
        >
          <h1>{back ? "Новый проект" : "Здравствуйте!"}</h1>
          <p>
            Начнём с плана. Затем расставим мебель и посчитаем расходы в
            белорусских рублях.
          </p>
          <label>
            Как вас зовут?
            <input
              name="client"
              required
              pattern=".*\S.*"
              maxLength={48}
              autoComplete="given-name"
              placeholder="Ваше имя"
            />
          </label>
          <label>
            Название проекта
            <input
              name="name"
              maxLength={70}
              placeholder="Квартира на Якуба Коласа"
            />
          </label>
          <fieldset>
            <legend>С чего начнём?</legend>
            <div>
              {["Комната", "Квартира", "С нуля"].map((name, i) => (
                <button
                  type="button"
                  key={i}
                  aria-pressed={preset === i}
                  onClick={() => choose(i)}
                >
                  {i === 2 ? <PenTool /> : i ? <LayoutDashboard /> : <Square />}
                  {name}
                </button>
              ))}
            </div>
            <small>
              {preset === 2
                ? "Нарисуйте первую комнату по точкам на пустой сетке."
                : preset === 1
                  ? "Четыре помещения с окнами, дверями и сантехникой."
                  : "Прямоугольная комната. Размеры можно изменить."}
            </small>
          </fieldset>
          <button className="begin">
            Создать проект <ChevronRight />
          </button>
          <div className="local">
            <HardDrive />
            Автосохранение в этом браузере
          </div>
        </form>
        <div className="sample">
          <div className="views">
            {["2D", "3D"].map((t, i) => (
              <button
                key={t}
                aria-pressed={top === !i}
                onClick={() => view(!i)}
              >
                {i ? <Box /> : <Scan />}
                {t}
              </button>
            ))}
          </div>
          <canvas
            ref={image}
            aria-label="Пример гостиной"
            onPointerDown={(e) => {
              drag.current = e.clientX + angle * 2;
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!top && drag.current !== null)
                rotate((drag.current - e.clientX) / 2);
            }}
            onLostPointerCapture={() => (drag.current = null)}
          />
          <div className="sampleCaption">
            <span>Гостиная · 18 м²</span>
            {!top && (
              <span>
                <Move3d />
                Потяните, чтобы повернуть
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
