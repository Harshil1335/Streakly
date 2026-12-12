import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { startTestDatabase } from "./helpers/testDatabase.js";
import { seedCatalog } from "../seeds/catalog.js";
import { seedDemo } from "../seeds/demo.js";
import { User } from "../src/models/User.js";
import { Habit } from "../src/models/Habit.js";
import { HabitCheckIn } from "../src/models/HabitCheckIn.js";
import { UserAchievement } from "../src/models/UserAchievement.js";
import { achievementService } from "../src/services/achievementService.js";
import { todayCalendarDate, addDays } from "../src/utils/dates.js";

test("demo is repeatable and Perfect Week requires every scheduled habit", async t => {
  process.env.NODE_ENV = "test";
  await startTestDatabase(t);
  await seedCatalog();
  assert.equal(await seedDemo(randomUUID()), true);
  assert.equal(await seedDemo(randomUUID()), false);
  assert.equal(await Habit.countDocuments(), 6);
  assert.equal((await HabitCheckIn.distinct("checkInDate")).length, 90);
  const demo = await User.findOne({ email: "demo@habitforge.example" });
  const badges = await achievementService.evaluateAchievements(demo.id, "Asia/Kolkata");
  assert.ok(badges.summary.locked > 0 && badges.summary.unlocked > 0);
  assert.equal(await HabitCheckIn.countDocuments({
    userId: demo.id, checkInDate: todayCalendarDate("Asia/Kolkata"),
  }), 2);
  const userId = (await User.create({name:"Test", email:"test@example.org", password:"fixture"})).id;
  const today = todayCalendarDate("UTC");
  const createdAt = new Date(addDays(today,-6) + "T00:00:00Z");
  const habits = await Habit.create([{name:"Read", userId, createdAt},{name:"Walk", userId, createdAt}]);
  const complete = habit => HabitCheckIn.insertMany(Array.from({length:7}, (_,i) => ({
    userId, habitId:habit.id, checkInDate:addDays(today,-i),
  })));
  const evaluate = () => achievementService.evaluateAchievements(userId,"UTC");
  await complete(habits[0]);
  const first = (await evaluate()).achievements;
  assert.ok(first.find(a => a.name === "7 Day Streak").isUnlocked);
  assert.equal(first.find(a => a.name === "Perfect Week").isUnlocked,false);
  await complete(habits[1]);
  const results = await Promise.all([evaluate(),evaluate()]);
  const perfect = results.flatMap(r => r.newlyUnlocked).filter(a => a.name === "Perfect Week");
  assert.equal(perfect.length,1);
  assert.equal(await UserAchievement.countDocuments({userId,achievementId:perfect[0].id}),1);
});
