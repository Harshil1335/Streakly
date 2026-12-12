import { seedCatalog } from "../seeds/catalog.js";
import { UserAchievement } from "../src/models/UserAchievement.js";
import { Habit } from "../src/models/Habit.js";
import { HabitCheckIn } from "../src/models/HabitCheckIn.js";
import { weekdayOf, todayCalendarDate } from "../src/utils/dates.js";
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { startTestDatabase } from "./helpers/testDatabase.js";
import { User } from "../src/models/User.js";

test("HTTP habit ownership, schedules, check-ins and deletion races", async t => {
  process.env.NODE_ENV = "test";
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  process.env.MONGODB_URI = "mongodb://127.0.0.1/habitforge_test";
  await startTestDatabase(t);
  await Promise.all([User.init(), Habit.init(), HabitCheckIn.init()]);
  const { app } = await import("../src/app.js");
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise(resolve => server.close(resolve)));

  async function request(method, path, body, status, token) {
    const res = await fetch("http://127.0.0.1:" + server.address().port + "/api/" + path, {
      method, body: JSON.stringify(body),
      headers: { "Content-Type": "application/json", ...(token && { Authorization: "Bearer " + token }) },
    });
    if (status === null) return res.status;
    assert.equal(res.status, status, path);
    const { data } = await res.json();
    if (data?.user) {
      assert.equal(data.user._id, undefined);
      assert.equal(data.user.password, undefined);
      assert.equal(data.user.tokenVersion, undefined);
      assert.match(data.user.id, /^[a-f0-9]{24}$/);
    }
    return data;
  }
  async function login(email) {
    const account = {email, password:"example-test", name:"Tester"};
    await request("POST","auth/register",account,201);
    return (await request("POST","auth/login",account,200)).token;
  }
  await UserAchievement.init();
  await seedCatalog();
  const owner = await login("owner@example.org");
  const other = await login("other@example.org");
  const day = {timezone:"Asia/Kolkata"};
  const today = weekdayOf(todayCalendarDate(day.timezone));
  const create = body => request("POST","habits",body,201,owner);
  await request("POST","habits",{name:""},400,owner);
  await request("GET","habits/bad",undefined,400,owner);
  const {habit} = await create({name:"Read", frequencyType:"CUSTOM", targetDays:[(today+1)%7]});
  const path = "habits/" + habit.id;
  const check = path + "/checkin";
  await request("DELETE",path,undefined,404,other);
  await request("POST",check,day,404,other);
  await request("PUT",path,{},400,owner);
  const edit = await request("PUT",path,{name:"Books"},200,owner);
  assert.deepEqual(edit.habit.targetDays, habit.targetDays);
  await request("POST",check,day,400,owner);
  const daily = await request("PUT",path,{frequencyType:"DAILY"},200,owner);
  assert.deepEqual(daily.habit.targetDays,[0,1,2,3,4,5,6]);
  const complete = () => request("POST",check,day,null,owner);
  assert.deepEqual((await Promise.all(Array.from({length:4}, complete))).sort(),[201,409,409,409]);
  const get = path => request("GET", path + "?timezone=Asia%2FKolkata", undefined, 200, owner);
  const dashboard = await get("analytics/dashboard");
  assert.equal(dashboard.summary.completedToday, 1);
  assert.equal(dashboard.summary.bestStreak, 1);
  assert.equal(dashboard.habitPerformances[0].completionRate, 100);
  for (const route of ["weekly","contributions","habits","trend","summary","insights"]) {
    await get("analytics/" + route);
  }
  await request("GET","analytics/summary?timezone=Invalid",undefined,400,owner);
  assert.equal((await get("achievements/recent")).achievements.length, 2);
  assert.equal((await get("achievements")).summary.unlocked, 2);
  assert.equal(await UserAchievement.countDocuments(), 2);
  const list = await request("GET","habits?timezone=Asia%2FKolkata",undefined,200,owner);
  assert.equal(list.habits[0].isCheckedInToday,true);
  await request("PATCH",path+"/archive",{},200,owner);
  await request("POST",check,day,400,owner);
  assert.equal(await HabitCheckIn.countDocuments(),1);
  await request("PATCH",path+"/restore",{},200,owner);
  await request("DELETE",check,day,200,owner);
  await request("DELETE",check,day,404,owner);
  const [status] = await Promise.all([complete(),request("DELETE",path,undefined,200,owner)]);
  assert.ok([201,404].includes(status));
  assert.equal(await HabitCheckIn.countDocuments(),0);
  assert.equal(await Habit.countDocuments(),0);
});
