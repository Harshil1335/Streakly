import { model } from "mongoose";
import { modelSchema, reference } from "./common.js";
const schema = modelSchema({
  userId: reference("User"),
  achievementId: reference("Achievement"),
  unlockedAt: { type: Date, required: true, default: Date.now },
});
schema.index({ userId: 1, achievementId: 1 }, { unique: true });
schema.index({ userId: 1, unlockedAt: -1 });

export const UserAchievement = model("UserAchievement", schema);
