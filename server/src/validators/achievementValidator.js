import { checkInSchema } from "./habitValidator.js";
import { z } from "zod";

export const achievementQuerySchema = z.object({
  timezone: checkInSchema.shape.timezone
});

export const recentAchievementsQuerySchema = z.object({
  timezone: checkInSchema.shape.timezone,
  limit: z.coerce.number().int().min(1).max(10).default(3)
});
