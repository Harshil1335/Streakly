import "dotenv/config";
import { connectDatabase, disconnectDatabase } from "../src/config/database.js";
import { Achievement } from "../src/models/Achievement.js";
import { ACHIEVEMENTS_CATALOG } from "./achievementsData.js";
import { seedCatalog } from "./catalog.js";
import { seedDemo } from "./demo.js";

try {
  const demo = process.argv.includes("--demo");
  const verify = process.argv.includes("--verify");
  if (demo && process.env.NODE_ENV !== "development") throw new Error("Development only");
  await connectDatabase(process.env.MONGODB_URI);
  if (!verify) {
    await seedCatalog();
    if (demo) {
      const created = await seedDemo(process.env.DEMO_PASSWORD, process.env.SEED_TIMEZONE);
      console.log(created ? "Created demo@habitforge.example" : "Demo account already exists");
    }
  }
  const names = ACHIEVEMENTS_CATALOG.map(item => item.name);
  const count = await Achievement.countDocuments({ name: { $in: names } });
  console.log("Catalog entries present:", count);
  if (count !== names.length) process.exitCode = 1;
} catch (error) {
  console.error("Seed failed. Check database configuration and demo settings.", error.name);
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
