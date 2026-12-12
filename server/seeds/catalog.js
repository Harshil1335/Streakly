import { Achievement } from "../src/models/Achievement.js";
import { ACHIEVEMENTS_CATALOG } from "./achievementsData.js";

export async function seedCatalog() {
  await Achievement.init();
  for (const item of ACHIEVEMENTS_CATALOG) {
    await Achievement.updateOne({ name: item.name }, { $set: item }, { upsert: true, runValidators: true });
  }
}
