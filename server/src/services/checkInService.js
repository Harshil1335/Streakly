import mongoose from "mongoose";
import { Habit } from "../models/Habit.js";
import { HabitCheckIn } from "../models/HabitCheckIn.js";
import { notFound, badRequest, conflict } from "../utils/errors.js";
import { todayCalendarDate, isScheduled } from "../utils/dates.js";
import { habitService, ownedHabit } from "./habitService.js";

export const checkInService = {
  async checkInHabit(userId, habitId, timezone) {
    const checkInDate = todayCalendarDate(timezone);
    try {
      return await mongoose.connection.transaction(async session => {
        // Writing the parent makes concurrent deletion or archival conflict and retry.
        const habit = await Habit.findOneAndUpdate(ownedHabit(userId, habitId),
          { $inc: { __v: 1 } }, { session, timestamps: false });
        if (!habit) throw notFound("Habit not found", "HABIT_NOT_FOUND");
        if (habit.archivedAt) throw badRequest("Cannot check in to an archived habit", "HABIT_ARCHIVED");
        if (!isScheduled(habit, checkInDate)) {
          throw badRequest("Habit is not scheduled for today", "HABIT_NOT_SCHEDULED");
        }
        return new HabitCheckIn({ userId, habitId, checkInDate }).save({ session });
      });
    } catch (error) {
      if (error.code === 11000) throw conflict("Habit is already checked in for today", "DUPLICATE_CHECKIN");
      throw error;
    }
  },

  async undoHabitCheckIn(userId, habitId, timezone) {
    await habitService.getHabitById(userId, habitId);
    const removed = await HabitCheckIn.findOneAndDelete({
      userId, habitId, checkInDate: todayCalendarDate(timezone),
    });
    if (!removed) throw notFound("Check-in not found for today", "CHECKIN_NOT_FOUND");
  },
};
