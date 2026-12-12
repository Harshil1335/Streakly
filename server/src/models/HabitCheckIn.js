import { model } from "mongoose";
import { modelSchema, reference } from "./common.js";
const schema = modelSchema({
  habitId: reference("Habit"),
  userId: reference("User"),
  checkInDate: { type: String, required: true, validate(value) {
    const date = new Date(value + "T00:00:00Z");
    return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(date.getTime())
      && date.toISOString().slice(0, 10) === value;
  }},
  createdAt: { type: Date, required: true, default: Date.now },
});
schema.index({ habitId: 1, checkInDate: 1 }, { unique: true });
schema.index({ userId: 1, checkInDate: 1 });

export const HabitCheckIn = model("HabitCheckIn", schema);
