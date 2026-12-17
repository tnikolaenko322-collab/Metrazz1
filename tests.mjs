import { build } from "esbuild";
import { test } from "node:test";
import assert from "node:assert/strict";
import { prices } from "./api.mjs";
const code = await build({
  stdin: {
    contents:
      "export * from './src/model';export * from './src/market';export * from './src/layout';export * from './src/geometry'",
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: "esm",
  write: false,
});
const m = await import(
  "data:text/javascript;base64," +
    Buffer.from(code.outputFiles[0].contents).toString("base64")
);
test("cost, quantity and roundoff", () => {
  const r = m.makeRoom();
  assert.equal(m.demo().currency, "BYN");
  for (const mode of ["Ремонт", "Переезд"]) {
    r.chosen = m.defs(mode).map((d) => d[0]);
    for (const i of m.items(r, mode, "BYN")) assert.ok(m.amount(i) > 0);
  }
  r.chosen = m.defs("Ремонт").map((d) => d[0]);
  const laminate = () =>
    m.items(r, "Ремонт", "BYN").find((i) => i.name === "Ламинат");
  assert.equal(laminate().qty, 19.44);
  assert.equal(laminate().price, 26.27);
  r.w = 6;
  r.h = 4;
  assert.equal(laminate().qty, 25.92);
  r.edits[laminate().id] = { price: 20 };
  assert.equal(m.amount(laminate()), 518.4);
});
test("currency migration retains manual prices and furniture", () => {
  const p = m.demo(),
    r = p.rooms[0];
  p.budget = 100;
  p.currency = "$";
  r.edits.old = { price: 10 };
  r.furn = [{ id: "desk", type: "Стол", x: 0.5, y: 0.6 }];
  global.localStorage = {
    getItem: (k) => (k.endsWith("v2") ? JSON.stringify([p]) : null),
  };
  const n = m.restore()[0];
  assert.equal(n.budget, 302.28);
  assert.equal(n.rooms[0].edits.old.price, 30.23);
  assert.equal(n.rooms[0].furn.at(-1).angle, 0);
  n.rooms[0].furn.at(-1).angle = 359;
  global.localStorage = {
    getItem: (k) => (k === m.storage ? JSON.stringify([n]) : null),
  };
  assert.deepEqual(m.restore()[0], n);
});
test("initial layouts, overlap, rotation and wall bounds", () => {
  for (const t of m.rooms) {
    const r = m.makeRoom(t);
    for (const f of r.furn) {
      assert.ok(!m.overlaps(f, r));
      assert.ok(m.overlaps({ ...f, id: "copy" }, r));
    }
  }
  const r = m.makeRoom();
  for (const type of Object.keys(m.sizes))
    for (let angle = 0; angle <= 360; angle++) {
      const g = m.fit({ type, angle, x: -1, y: 2 }, r),
        [w, d] = m.sizes[type];
      assert.equal(g.angle, angle);
      assert.ok(m.fits(g, r));
      assert.ok(
        g.x * r.w >=
          (w * Math.abs(Math.cos(m.rad(angle))) +
            d * Math.abs(Math.sin(m.rad(angle)))) /
            2 -
            1e-8,
      );
      assert.ok(
        (1 - g.y) * r.h >=
          (d * Math.abs(Math.cos(m.rad(angle))) +
            w * Math.abs(Math.sin(m.rad(angle)))) /
            2 -
            1e-8,
      );
    }
});
test("price normalization", () => {
  assert.equal(
    m.units({ name: "Краска 2,5 л", schema: "paints", price: 55 }).value,
    22,
  );
  assert.equal(
    m.units({ name: "Краска 500 мл", schema: "paints", price: 30 }).value,
    60,
  );
  assert.equal(
    m.units({ name: "Кабель 100 м", schema: "power_cables", price: 445 }).value,
    4.45,
  );
  assert.equal(m.mean([1, 1, 3]), 1.67);
  assert.ok(m.localOffers("ЛАМИНАТ").length > 1);
});
test("filter by currency, stock and link", async () => {
  const fetch = global.fetch;
  try {
    const product = {
      html_url: "https://catalog.onliner.by/test",
      extended_name: "Model",
      schema: { key: "test" },
      prices: { price_min: { amount: "15", currency: "BYN" } },
    };
    global.fetch = async () =>
      Response.json({
        products: [
          product,
          product,
          { ...product, html_url: "https://example.com" },
          { ...product, prices: null },
          {
            ...product,
            html_url: product.html_url + "2",
            prices: { price_min: { currency: "USD", amount: "88" } },
          },
        ],
      });
    const res = await prices(
      new Request("https://example.com/api/prices?q=test"),
    );
    assert.equal((await res.json()).offers.length, 1);
    assert.equal(
      (await prices(new Request("https://example.com/api/prices"))).status,
      400,
    );
  } finally {
    global.fetch = fetch;
  }
});
test("Concave contour determines costs and placement", () => {
  const points = [
    [0, 0],
    [4, 0],
    [4, 3],
    [2, 3],
    [2, 1.5],
    [0, 1.5],
  ];
  assert.ok(m.valid(points));
  assert.ok(
    !m.valid([
      [0, 0],
      [4, 3],
      [4, 0],
      [0, 4],
    ]),
  );
  const r = { ...m.makeRoom(), ...m.geometry(points), furn: [] };
  assert.equal(m.area(r), 9);
  assert.equal(
    m.items(r, "Ремонт", "BYN").find((i) => i.name === "Ламинат").qty,
    9.72,
  );
  const f = { id: "test", x: 0.2, y: 0.7, type: "Стул", angle: 40 };
  assert.equal(m.fits(f, r), false);
  assert.equal(m.fits({ ...f, x: 0.8 }, r), true);
});
test("Opening is projected to the adjoining wall without duplicating its record", () => {
  const r = { ...m.makeRoom(), shape: m.emptyShape() };
  const door = { kind: "Дверь", edge: 1, at: 0.25, width: 0.8, id: "door" };
  r.shape.openings.push(door);
  const neighbor = { ...m.makeRoom(), shape: m.emptyShape(r.w, 0) };
  assert.equal(m.invalidPlan([r, neighbor]), "");
  const shared = m.withNeighbors(neighbor, [r, neighbor]).shape.openings;
  assert.equal(shared.length, 1);
  assert.equal(shared[0].edge, 3);
  assert.ok(Math.abs(shared[0].at - 0.75) < 1e-6);
  assert.equal(neighbor.shape.openings.length, 0);
  neighbor.shape.openings.push({
    ...door,
    id: "window",
    kind: "Окно",
    edge: 3,
    at: 0.75,
  });
  assert.match(m.invalidPlan([r, neighbor]), /Проёмы/);
  neighbor.shape.x -= 1;
  assert.match(m.invalidPlan([r, neighbor]), /Комнаты/);
});
test("Resized sofa and chaise orientation determine occupied space", () => {
  const r = m.makeRoom();
  const sofa = {
    type: "Диван",
    id: "sofa",
    x: 0.5,
    y: 0.5,
    angle: 0,
    width: 3,
    corner: "left",
  };
  const small = {
    type: "Стул",
    id: "chair",
    x: 0.68,
    y: 0.64,
    angle: 0,
    width: 0.35,
    depth: 0.35,
  };
  r.furn = [sofa, small];
  assert.deepEqual(m.dimensions(sofa), [3, 1.65]);
  assert.equal(m.overlaps(sofa, r), false);
  assert.equal(m.overlaps({ ...sofa, corner: "right" }, r), true);
  assert.equal(m.fits({ ...sofa, width: 6 }, r), false);
});
test("Recovery retains project, client, unfinished walls and legacy v3", () => {
  const old = m.demo();
  const next = {
    ...old,
    client: "Тест",
    view: "Чертёж",
    draft: {
      points: [
        [0, 1],
        [4, 1],
      ],
      replace: old.rooms[0].id,
    },
  };
  const entries = new Map();
  global.localStorage = { getItem: (key) => entries.get(key) ?? null };
  assert.ok(m.firstVisit());
  entries.set("metrazh-projects-v3", JSON.stringify([old]));
  assert.ok(!m.firstVisit());
  assert.deepEqual(m.restore(), [old]);
  entries.set(m.storage + "-backup", JSON.stringify([next]));
  entries.set(m.storage, "{");
  assert.deepEqual(m.restore(), [next]);
  entries.set(m.storage, JSON.stringify([next, old]));
  assert.deepEqual(m.restore(), [next, old]);
});
