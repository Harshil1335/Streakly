import bcrypt from "bcryptjs";
import { User } from "../src/models/User.js";
import { Habit } from "../src/models/Habit.js";
import { HabitCheckIn } from "../src/models/HabitCheckIn.js";
import { UserAchievement } from "../src/models/UserAchievement.js";
import { achievementService } from "../src/services/achievementService.js";
import { todayCalendarDate, addDays, isScheduled } from "../src/utils/dates.js";

export async function seedDemo(password, timezone = "Asia/Kolkata") {
  if (process.env.NODE_ENV === "production" || !password || password.length < 12 || Buffer.byteLength(password) > 72) {
    throw new Error("Demo requires a non-production database and a valid DEMO_PASSWORD");
  }
  const today = todayCalendarDate(timezone);
  await Promise.all([User, Habit, HabitCheckIn, UserAchievement].map(model => model.init()));
  const email = "demo@habitforge.example";
  if (await User.exists({ email })) return false;
  const hash = await bcrypt.hash(password, 10);
  await User.db.transaction(async session => {
    const user = await new User({ name: "Demo User", email, password: hash, createdAt: new Date(Date.now() - 89 * 86400000) }).save({ session });
    // Fixed patterns keep demos reproducible. Vary misses by scheduled opportunity.
    const habits = [
      ["Read 10 pages", "DAILY", [], "#10b981", 17, 12, true],
      ["Morning walk", "WEEKDAYS", [], "#3b82f6", 8, 4, false],
      ["Practice guitar", "CUSTOM", [1,3,5,6], "#a855f7", 4, 2, false],
      ["Drink water", "DAILY", [], "#0891b2", 10, 7, true],
      ["Evening journal", "DAILY", [], "#d97706", 5, 1, false],
      ["Strength training", "CUSTOM", [0,2,4,6], "#db2777", 3, 2, false],
    ];
    for (const [name, frequencyType, targetDays, color, period, offset, doneToday] of habits) {
      const habit = await new Habit({ userId: user.id, name, frequencyType, targetDays, color,
        createdAt: new Date(Date.now() - 89 * 86400000) }).save({ session });
      const entries = [];
      let opportunity = 0;
      for (let i = 0; i < 90; i++) {
        const checkInDate = addDays(today, -i);
        if (!isScheduled(habit, checkInDate)) continue;
        const missed = opportunity++ % period === offset;
        if (i === 0 ? doneToday : !missed) {
          entries.push({ habitId: habit.id, userId: user.id, checkInDate,
            createdAt: new Date(Date.now() - i * 86400000) });
        }
      }
      await HabitCheckIn.insertMany(entries, { session });
    }
  });
  const user = await User.findOne({ email });
  await achievementService.evaluateAchievements(user.id, timezone);
  return true;
}
