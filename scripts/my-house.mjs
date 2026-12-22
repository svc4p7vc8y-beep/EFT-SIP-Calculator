import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { houses } from "../src/site/data.js";
import { layoutInquiry } from "../src/site/studio/inquiry.js";
import { createProjectFromClientBrief } from "../src/react/storage/client-brief.js";
import { createDefaultProject } from "../src/react/state/project-model.js";
import { calculateProject } from "../src/react/calculations/estimate-engine.js";
import { clientProposal } from "../src/react/export/showcase/proposal.js";

// Derive public geometry from exactly the same plan the manager receives.
// Neither the calculator nor its internal prices are shipped to the landing page.
export function houseAssets(house, plan) {
  const brief = layoutInquiry(
    { name: "ЭФТ", project: house.name },
    house,
    plan,
    true,
  );
  if (!brief.siteLayout || brief.siteLayout.projectId !== house.id)
    throw Error("Нет плана " + house.id);
  const project = createProjectFromClientBrief(createDefaultProject(), brief);
  const snapshot = clientProposal(project, calculateProject(project), {
    prices: false,
  });
  const { width, length, area, floors, model } = snapshot;
  const scene = {
    width,
    length,
    area,
    floors,
    model,
    sections: [],
    specs: [],
    date: house.quoteDate,
  };
  const { format, schemaVersion, project: info, scope, siteLayout } = brief;
  const layout = { format, schemaVersion, project: info, scope, siteLayout };
  return { scene, layout };
}

export async function buildLandingCatalog(plans, output) {
  async function asset(id, key, data) {
    const json = JSON.stringify(data);
    // Serve development previews in memory without writing to the production directory.
    if (!output) return "data:application/json;base64," + Buffer.from(json).toString("base64");
    const hash = createHash("sha256").update(json).digest("hex").slice(0, 12);
    const path = "assets/house-" + id + "-" + key + "-" + hash + ".json";
    await writeFile(resolve(output, path), json);
    return "./" + path;
  }
  return Promise.all(
    ["lotos", "oniks", "ladoga", "briz"].map(async (id) => {
      const house = houses.find((item) => item.id === id);
      const plan = plans.find((item) => item.id === id);
      if (!plan || !house?.kitPrice || !house.assembledPrice || !house.interior)
        throw Error("Неполные данные проекта " + id);
      const {
        name,
        image,
        interior,
        dimensions,
        tag,
        meta,
        included,
        description,
        kitPrice,
        assembledPrice,
        quoteDate,
      } = house;
      const { scene, layout } = houseAssets(house, plan);
      return {
        id,
        name,
        image,
        interior,
        dimensions,
        tag,
        area: meta[0].split(" по")[0],
        included,
        description,
        kitPrice,
        assembledPrice,
        quoteDate,
        scene: await asset(id, "model", scene),
        layout: await asset(id, "layout", layout),
      };
    }),
  );
}
