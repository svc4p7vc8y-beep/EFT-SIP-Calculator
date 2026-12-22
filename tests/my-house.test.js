import { rafterRun, roofRun, seamPeriod } from "../src/site/river-roof.js";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import { houses } from "../src/site/data.js";
import { estimatePlans } from "../src/site/studio/estimate-plans.js";
import { houseAssets } from "../scripts/my-house.mjs";
import { buildInquiry, selection } from "../src/site/my-house/selection.js";

test("Every rafter spans from the eaves to the ridge, including both ends", () => {
  for (const [view, count, back, front] of [
    ["frame", 14, [740,463,878,393], [1063,433,1303,318]],
    ["drawing", 14, [782,450,920,395], [1092,419,1302,316]],
    ["drawing", 8, [782,450,920,395], [1092,419,1302,316]],
  ]) {
    assert.deepEqual(rafterRun(0, count, view), back);
    assert.deepEqual(rafterRun(count, count, view), front);
    let last = back;
    for (let i=1; i<=count; i++) {
      const current = rafterRun(i, count, view);
      const [x,y,a,b] = current;
      assert.ok(x - last[0] > 15 && a - last[2] > 19);
      assert.ok(a - x >= 138 && y - b >= 55);
      const t = (x-back[0])/(front[0]-back[0]);
      current.forEach((v,j) => assert.ok(Math.abs(v-back[j]-(front[j]-back[j])*t)<.02));
      last = current;
    }
  }
});

test("Metal seams run parallel and terminate exactly at both outlines", () => {
  for (const n of [8, 10, 14, 20]) {
    const { x1, y1, x2, y2 } = seamPeriod(n);
    const dx = x2 - x1, dy = y2 - y1;
    let previous;
    for (let i=0; i<=n; i++) {
      const [x,y,a,b] = roofRun(i/n);
      assert.ok(Math.abs(y - (450 - (x-782)/10)) < .01);
      const ridge = a<920 ? 450-(a-782)*55/138 : 395-(a-920)*79/382;
      assert.ok(Math.abs(b-ridge)<.01);
      // Each seam on the final roof must land on the corresponding drawn line.
      for (const [px,py] of [[x,y],[a,b]]) {
        const period = ((px-x1)*dx+(py-y1)*dy)/(dx*dx+dy*dy);
        assert.ok(Math.abs(period-i)<.002);
      }
      const offset = y + x*103/210;
      assert.ok(Math.abs(offset - b - a*103/210) < .02);
      if (i) assert.ok(offset - previous > 6);
      previous = offset;
    }
  }
});

test("Direct links select a known home and package only", () => {
  const { house, assembly } = selection(
    houses,
    "?project=oniks&kit=materials&price=1",
  );
  assert.equal(house.id, "oniks");
  assert.equal(assembly, false);
  assert.deepEqual(selection(houses, "?project=missing"), {
    house: houses[0],
    assembly: true,
  });
});

test("All landing offers use the same plan for CRM and 3D without exposing internal estimates", () => {
  const plans = estimatePlans();
  for (const id of ["lotos", "oniks", "ladoga", "briz"]) {
    const house = houses.find((h) => h.id === id);
    const { scene, layout } = houseAssets(
      house,
      plans.find((p) => p.id === id),
    );
    assert.equal(layout.siteLayout.projectId, id);
    assert.ok(scene.model.meshes.some((mesh) => mesh[0] === "glass"));
    const cover = scene.model.meshes.filter(([material,,,,finish]) =>
      material === "roof" && ["c21","metalTile","shingle","zinc","st15","copper"].includes(finish));
    assert.ok(cover.length >= 2, id);
    assert.equal(scene.width, layout.project.length);
    assert.equal(scene.length, layout.project.width);
    assert.doesNotMatch(
      JSON.stringify({ scene, layout }),
      /"(?:priceMat|catalogId|customer|total|settings|localPrices)"/,
    );
    const fields = {
      name: "Пример",
      phone: "8 (900) 000-00-00",
      consent: "on",
      place: "Калуга",
    };
    const args = {
      house: { ...house, area: house.meta[0] },
      layout,
      fields,
      search:
        "?utm_source=vk&utm_medium=social&name=Private&price=0&utm_content=bad%0Adata",
      preferences: "Кедр",
    };
    for (const assembly of [true, false]) {
      const lead = buildInquiry({ ...args, assembly });
      assert.equal(
        lead.offer.price,
        assembly ? house.assembledPrice : house.kitPrice,
      );
      assert.equal(lead.offer.assembled, assembly);
      assert.deepEqual(lead.campaign, {
        utm_source: "vk",
        utm_medium: "social",
      });
      assert.match(lead.notes, /Кедр/);
      assert.match(lead.notes, /Калуга/);
      assert.equal(lead.customer.phone, "+7 (900) 000-00-00");
      assert.equal(lead.customer.consent, true);
    }
    assert.throws(
      () => buildInquiry({ ...args, fields: { ...fields, phone: "123" } }),
      /номер/,
    );
    assert.throws(
      () => buildInquiry({ ...args, fields: { ...fields, consent: false } }),
      /согласие/,
    );
    assert.throws(
      () => buildInquiry({ ...args, house: { id: "another" } }),
      /совпал/,
    );
  }
});

test("Accent follows glazing in wall coordinates and skips openings, doors and adjacent walls", () => {
  const source = readFileSync(
    new URL("../src/react/export/showcase/viewer.js", import.meta.url),
    "utf8",
  );
  const { windowBands, overWindow } = new Script(
    source.split("function makeRenderer(")[0] + ";({windowBands,overWindow})",
  ).runInNewContext({});
  const points = [
    ...[-8, -2].flatMap((y) => [
      1060,
      y,
      910,
      2140,
      y,
      910,
      2140,
      y,
      1990,
      1060,
      y,
      1990,
    ]),
  ];
  const bands = windowBands([
    { points, material: "glass" },
    { points, material: "door" },
  ]);
  assert.equal(bands.length, 1);
  assert.equal(overWindow(bands, 1001, 0, 350, 0, 1), true);
  assert.equal(overWindow(bands, 2199, 0, 2300, 0, -1), true);
  assert.equal(overWindow(bands, 999, 0, 350, 0, 1), false);
  assert.equal(overWindow(bands, 1800, 0, 1400, 0, 1), false);
  assert.equal(overWindow(bands, 1800, 4000, 2300, 0, 1), false);
  assert.equal(overWindow(bands, 1800, 0, 2300, 1, 0), false);
  const turned = points.map((v, i) =>
    i % 3 === 2 ? v : points[i % 3 === 0 ? i + 1 : i - 1],
  );
  assert.equal(
    overWindow(
      windowBands([{ material: "glass", points: turned }]),
      0,
      1400,
      2100,
      1,
      0,
    ),
    true,
  );
  assert.match(
    source,
    /showCollection\(0\);\s*\$\('#asBuilt'\).click\(\);\s*$/,
  );
});
