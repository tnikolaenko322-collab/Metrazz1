import { build } from "esbuild";
import { test } from "node:test";
import assert from "node:assert/strict";
import { prices } from "./api.mjs";
const code = await build({
  stdin: {
    contents:
      "export * from './src/model';export * from './src/market';export * from './src/layout'",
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
