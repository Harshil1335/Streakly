import mongoose from "mongoose";
import { Habit } from "../models/Habit.js";
import { HabitCheckIn } from "../models/HabitCheckIn.js";
import { notFound, badRequest } from "../utils/errors.js";
import { todayCalendarDate } from "../utils/dates.js";
import { checkInSchema } from "../validators/habitValidator.js";

export function ownedHabit(userId, habitId) {
  if (!mongoose.isObjectIdOrHexString(habitId)) throw badRequest("Invalid habit ID", "INVALID_ID");
  return { _id: habitId, userId };
}

function requireHabit(habit) {
  if (!habit) throw notFound("Habit not found", "HABIT_NOT_FOUND");
  return habit;
}

async function setArchive(userId, habitId, archivedAt) {
  return requireHabit(await Habit.findOneAndUpdate(ownedHabit(userId, habitId),
    { archivedAt }, { returnDocument: "after" }));
}

export const habitService = {
  createHabit(userId, data) {
    return Habit.create({ ...data, userId });
  },

  async getHabits(userId, { status = "active", timezone } = {}) {
    const query = { userId };
    if (status === "active") query.archivedAt = null;
    if (status === "archived") query.archivedAt = { $ne: null };
    const habits = await Habit.find(query).sort({ createdAt: -1 });
    if (timezone === undefined) return habits;
    const parsed = checkInSchema.safeParse({ timezone });
    if (!parsed.success) throw badRequest("Invalid timezone", "VALIDATION_ERROR");
    const ids = await HabitCheckIn.distinct("habitId", {
      userId, checkInDate: todayCalendarDate(parsed.data.timezone),
    });
    const done = new Set(ids.map(String));
    return habits.map(h => ({ ...h.toJSON(), isCheckedInToday: done.has(h.id) }));
  },

  async getHabitById(userId, habitId) {
    return requireHabit(await Habit.findOne(ownedHabit(userId, habitId)));
  },

  async updateHabit(userId, habitId, data) {
    const habit = await this.getHabitById(userId, habitId);
    habit.set(data);
    return habit.save();
  },

  archiveHabit: (userId, habitId) => setArchive(userId, habitId, new Date()),
  restoreHabit: (userId, habitId) => setArchive(userId, habitId, null),

  async deleteHabit(userId, habitId) {
    await mongoose.connection.transaction(async session => {
      requireHabit(await Habit.findOneAndDelete(ownedHabit(userId, habitId), { session }));
      await HabitCheckIn.deleteMany({ userId, habitId }, { session });
    });
  },
};
