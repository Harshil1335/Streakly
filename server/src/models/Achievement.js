import { model } from "mongoose";
import { modelSchema } from "./common.js";
const schema = modelSchema({
  name: { type: String, required: true, trim: true, unique: true },
  description: { type: String, required: true },
  icon: { type: String, required: true },
  requirementType: { type: String, required: true,
    enum: ["HABIT_COUNT", "TOTAL_CHECKINS", "HABIT_BEST_STREAK", "OVERALL_BEST_STREAK"] },
  requirementValue: { type: Number, required: true, min: 1, validate: Number.isInteger },
});

export const Achievement = model("Achievement", schema);
