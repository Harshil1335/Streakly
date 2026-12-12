import { UserAchievement } from "../models/UserAchievement.js";
import { Achievement } from "../models/Achievement.js";
import { loadData, analyticsService } from "./analyticsService.js";
import { todayCalendarDate, toCalendarDate } from "../utils/dates.js";
import { getDayStats, calculateBestStreakForward } from "../utils/analyticsEngine.js";
import { achievementEngine } from "../utils/achievementEngine.js";

export const achievementService = {
  /**
   * Evaluate all achievements for a user and return the complete catalog.
   */
  async evaluateAchievements(userId, timezone) {
    const snapshot = await loadData(userId);
    const { habits, checkInSet } = snapshot;
    const totalCheckIns = checkInSet.size;
    const today = todayCalendarDate(timezone);
    const first = habits.map(h => toCalendarDate(h.createdAt, timezone)).sort()[0] ?? today;
    const overallBestStreak = calculateBestStreakForward(
      day => getDayStats(habits, checkInSet, day, timezone), first, today);
    const summary = await analyticsService.getSummary(userId, { timezone }, snapshot);
    const catalog = await Achievement.find().sort({ _id: 1 });
    const awards = await UserAchievement.find({ userId });
    const unlockDateMap = new Map(awards.map(a => [String(a.achievementId), a.unlockedAt]));
    const newlyUnlockedIds = [];
    const responseAchievements = [];

    // 3. Evaluate each achievement
    for (const achievement of catalog) {
      let progress = { current: 0, target: achievement.requirementValue, percentage: 0 };

      switch (achievement.requirementType) {
        case 'HABIT_COUNT':
          progress = achievementEngine.evaluateHabitCount(habits, achievement.requirementValue);
          break;
        case 'TOTAL_CHECKINS':
          progress = achievementEngine.evaluateTotalCheckIns(totalCheckIns, achievement.requirementValue);
          break;
        case 'HABIT_BEST_STREAK':
          progress = achievementEngine.evaluateHabitBestStreak([summary.summary], achievement.requirementValue);
          break;
        case 'OVERALL_BEST_STREAK':
          progress = achievementEngine.evaluateOverallBestStreak(overallBestStreak, achievement.requirementValue);
          break;
      }

      let unlockedAt = unlockDateMap.get(achievement.id);
      if (!unlockedAt && progress.current >= progress.target) {
        const key = { userId, achievementId: achievement.id };
        try {
          const result = await UserAchievement.updateOne(key, { $setOnInsert: key }, { upsert: true });
          if (result.upsertedCount) newlyUnlockedIds.push(achievement.id);
        } catch (error) {
          if (error.code !== 11000) throw error;
        }
        unlockedAt = (await UserAchievement.findOne(key).orFail()).unlockedAt;
      }
      const isUnlocked = Boolean(unlockedAt);
      if (isUnlocked) {
        progress.percentage = 100;
        progress.current = Math.max(progress.current, progress.target);
      }
      responseAchievements.push({
        id: achievement.id,
        name: achievement.name,
        description: achievement.description,
        icon: achievement.icon,
        requirementType: achievement.requirementType,
        requirementValue: achievement.requirementValue,
        isUnlocked,
        unlockedAt: unlockedAt ? unlockedAt.toISOString() : null,
        progress
      });
    }

    // 4. Idempotently persist new unlocks
    const newlyUnlocked = responseAchievements.filter(a => newlyUnlockedIds.includes(a.id));

    // Summary calculations
    const total = responseAchievements.length;
    const unlockedCount = responseAchievements.filter(a => a.isUnlocked).length;

    // Sort unlocked to find latest
    const unlockedResponse = responseAchievements.filter(a => a.isUnlocked).sort((a, b) => new Date(b.unlockedAt) - new Date(a.unlockedAt));
    const latestAchievement = unlockedResponse.length > 0 ? {
      id: unlockedResponse[0].id,
      name: unlockedResponse[0].name,
      icon: unlockedResponse[0].icon,
      unlockedAt: unlockedResponse[0].unlockedAt
    } : null;

    return {
      summary: {
        total,
        unlocked: unlockedCount,
        locked: total - unlockedCount,
        completionPercentage: total === 0 ? 0 : Math.round((unlockedCount / total) * 1000) / 10,
        latestAchievement
      },
      achievements: responseAchievements,
      newlyUnlocked
    };
  },

  /**
   * Fetch recent unlocked achievements for the dashboard.
   */
  async getRecentAchievements(userId, limit = 3) {
    const recent = await UserAchievement.find({ userId }).sort({ unlockedAt: -1 })
      .limit(limit).populate("achievementId");
    return {
      achievements: recent.map(r => ({
        id: r.achievementId.id,
        name: r.achievementId.name,
        description: r.achievementId.description,
        icon: r.achievementId.icon,
        unlockedAt: r.unlockedAt.toISOString()
      }))
    };
  }
};
