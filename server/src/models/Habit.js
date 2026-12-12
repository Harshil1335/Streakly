import { model } from "mongoose";
import { modelSchema, reference } from "./common.js";
const schema = modelSchema({
  userId: reference("User"),
  name: { type: String, required: true, trim: true, maxlength: 100 },
  description: { type: String, default: null, trim: true, maxlength: 1000 },
  icon: { type: String, required: true, trim: true, maxlength: 50, default: "target" },
  color: { type: String, required: true, match: /^#[0-9a-f]{6}$/i, default: "#10b981" },
  frequencyType: { type: String, required: true, enum: ["DAILY", "WEEKDAYS", "CUSTOM"], default: "DAILY" },
  targetDays: { type: [Number], required: true, validate: days =>
    days.length > 0 && days.every(day => Number.isInteger(day) && day >= 0 && day <= 6) },
  archivedAt: { type: Date, default: null },
}, true);

schema.pre("validate", function () {
  if (this.frequencyType === "DAILY") this.targetDays = [0,1,2,3,4,5,6];
  if (this.frequencyType === "WEEKDAYS") this.targetDays = [1,2,3,4,5];
  if (this.frequencyType === "CUSTOM" && this.targetDays) {
    this.targetDays = [...new Set(this.targetDays)].sort();
  }
});
schema.index({ userId: 1, archivedAt: 1, createdAt: -1 });

export const Habit = model("Habit", schema);
