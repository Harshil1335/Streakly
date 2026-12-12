import test from "node:test";
import assert from "node:assert/strict";
import { startTestDatabase } from "./helpers/testDatabase.js";
import { seedCatalog } from "../seeds/catalog.js";
import { User } from "../src/models/User.js";
import { Habit } from "../src/models/Habit.js";
import { HabitCheckIn } from "../src/models/HabitCheckIn.js";
import { Achievement } from "../src/models/Achievement.js";
import { UserAchievement } from "../src/models/UserAchievement.js";

async function race(Model, data) {
  const results = await Promise.allSettled([Model.create(data), Model.create(data)]);
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  assert.equal(results.find(r => r.status === "rejected").reason.code, 11000);
  return results.find(r => r.status === "fulfilled").value;
}

test("model constraints, indexes and serialization", async t => {
  await startTestDatabase(t);
  for (const Model of [User, Habit, HabitCheckIn, Achievement, UserAchievement]) {
    await Model.init();
    const indexes = await Model.listIndexes();
    for (const [key, options] of Model.schema.indexes()) {
      assert.ok(indexes.some(i => JSON.stringify(i.key) === JSON.stringify(key)
        && !!i.unique === !!options.unique));
    }
    await assert.rejects(new Model().validate(), { name: "ValidationError" });
  }
  const user = await race(User, { name: "Tester", email: " A@Example.org ", password: "fixture" });
  assert.equal(user.email, "a@example.org");
  assert.equal((await User.findById(user.id)).password, undefined);
  assert.equal(user.toJSON().password, undefined);
  const base = { userId: user.id, name: "Read" };
  const habit = await Habit.create(base);
  assert.equal(habit.icon, "target");
  assert.equal(habit.color, "#10b981");
  assert.equal(habit.toJSON().userId, user.id);
  assert.equal(habit.toJSON().id, habit.id);
  assert.equal(habit.toJSON()._id, undefined);
  assert.deepEqual([...habit.targetDays], [0,1,2,3,4,5,6]);
  for (const invalid of [{color:"red"}, {icon:" "}, {frequencyType:"NEVER"},
    ...[[],[7],[1.5]].map(targetDays => ({frequencyType:"CUSTOM",targetDays}))]) {
    await assert.rejects(Habit.create({...base,...invalid}), {name:"ValidationError"});
  }
  const custom = await Habit.create({...base, frequencyType:"CUSTOM", targetDays:[3,1,3]});
  assert.deepEqual([...custom.targetDays], [1,3]);
  const entry = { userId:user.id, habitId:habit.id, checkInDate:"2024-02-29" };
  await assert.rejects(HabitCheckIn.create({...entry,checkInDate:"2025-02-29"}));
  await assert.rejects(HabitCheckIn.create({...entry,checkInDate:"2024-02-30"}), {name:"ValidationError"});
  const saved = await race(HabitCheckIn, entry);
  assert.equal(saved.toJSON().checkInDate, "2024-02-29T00:00:00.000Z");
  await seedCatalog();
  await seedCatalog();
  assert.equal(await Achievement.countDocuments(), 8);
  await race(UserAchievement, {userId:user.id, achievementId:(await Achievement.findOne()).id});
});
