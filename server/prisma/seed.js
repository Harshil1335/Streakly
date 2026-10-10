import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { faker } from '@faker-js/faker';
import { ACHIEVEMENTS_CATALOG } from './achievementsData.js';
import { HABIT_TEMPLATES } from './habitTemplates.js';
import { todayCalendarDate, addDays, isScheduled, weekdayOf } from '../src/utils/dates.js';

const prisma = new PrismaClient();

// ============================================================================
// CONSTANTS & CONFIGURATION DEFAULTS
// ============================================================================
const TEST_EMAIL_PREFIX = 'habitforge.test.';
const TEST_EMAIL_DOMAIN = '@example.com';
const TEST_USER_PASSWORD = 'TestPass123!';

// Archetype persona distribution weights
// 1. Consistent Power Users (25%): 85-98% completion, long current & best streaks
// 2. Steady Average Users (35%): 55-75% completion, occasional misses
// 3. Broken Streak Users (15%): 35-50% completion, wave/spurt pattern
// 4. Inactive/Churned Users (15%): Active initially, dormant for last 20-40 days
// 5. Brand New Users (10%): Account created 3-14 days ago, short history

// ============================================================================
// PRODUCTION SAFETY SAFEGUARD
// ============================================================================
export function assertSafeEnvironment() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      '❌ SAFETY ERROR: Seeding dummy data is strictly forbidden when NODE_ENV is "production".'
    );
  }

  const dbUrl = (process.env.DATABASE_URL || '').toLowerCase();
  const prodKeywords = [
    'prod',
    'production',
    'amazonaws.com',
    'rds.amazonaws',
    'azure.com',
    'railway.app',
    'render.com',
    'cleardb',
    'planetscale',
  ];

  const matchedKeyword = prodKeywords.find((kw) => dbUrl.includes(kw));
  if (matchedKeyword && !process.env.ALLOW_PRODUCTION_TEST_SEED) {
    throw new Error(
      `❌ SAFETY ERROR: DATABASE_URL appears to reference an external/production host ("${matchedKeyword}"). Seeding blocked.`
    );
  }
}

// ============================================================================
// CLI & ENVIRONMENT ARGUMENT PARSER
// ============================================================================
export function parseConfig(args = process.argv.slice(2)) {
  const config = {
    users: parseInt(process.env.SEED_USERS || '100', 10),
    habitsPerUser: parseInt(process.env.SEED_HABITS || '7', 10),
    historyDays: parseInt(process.env.SEED_DAYS || '120', 10),
    clean: process.env.SEED_CLEAN === 'true',
    cleanOnly: process.env.SEED_CLEAN_ONLY === 'true',
    achievementsOnly: false,
    timezone: process.env.SEED_TIMEZONE || 'Asia/Kolkata',
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    if (arg === '--help' || arg === '-h') {
      config.help = true;
      return config;
    }

    if (arg === '--clean' || arg === '--overwrite') {
      config.clean = true;
    } else if (arg === '--clean-only') {
      config.cleanOnly = true;
    } else if (arg === '--achievements-only') {
      config.achievementsOnly = true;
    } else if (arg.startsWith('--users=')) {
      config.users = parseInt(arg.split('=')[1], 10);
    } else if (arg === '-u' && args[i + 1]) {
      config.users = parseInt(args[++i], 10);
    } else if (arg.startsWith('--habits=') || arg.startsWith('--habits-per-user=')) {
      config.habitsPerUser = parseInt(arg.split('=')[1], 10);
    } else if (arg.startsWith('--days=') || arg.startsWith('--history-days=')) {
      config.historyDays = parseInt(arg.split('=')[1], 10);
    } else if (arg === '-d' && args[i + 1]) {
      config.historyDays = parseInt(args[++i], 10);
    } else if (arg.startsWith('--timezone=')) {
      config.timezone = arg.split('=')[1];
    }
  }

  // Validations
  if (isNaN(config.users) || config.users < 1 || config.users > 1000) {
    throw new Error('❌ Invalid --users: must be an integer between 1 and 1000.');
  }
  if (isNaN(config.habitsPerUser) || config.habitsPerUser < 2 || config.habitsPerUser > 20) {
    throw new Error('❌ Invalid --habits: must be an integer between 2 and 20.');
  }
  if (isNaN(config.historyDays) || config.historyDays < 7 || config.historyDays > 365) {
    throw new Error('❌ Invalid --days: must be an integer between 7 and 365.');
  }

  return config;
}

// ============================================================================
// SAFE TEST DATA CLEANUP (RESTRICTED EXCLUSIVELY TO habitforge.test.*)
// ============================================================================
export async function cleanTestData() {
  console.log('🧹 Purging existing test users (prefix: habitforge.test.*)...');
  
  // Since MySQL schema has onDelete: Cascade on Habit, HabitCheckIn, and UserAchievement,
  // deleting the matching User rows cleanly cascades without touching any other user!
  const deleteResult = await prisma.user.deleteMany({
    where: {
      email: {
        startsWith: TEST_EMAIL_PREFIX,
      },
    },
  });

  console.log(`✅ Cleaned up ${deleteResult.count} existing test user(s) and cascaded child records.`);
  return deleteResult.count;
}

// ============================================================================
// SEED ACHIEVEMENT CATALOG
// ============================================================================
export async function seedAchievementCatalog() {
  console.log('🏆 Ensuring system achievement catalog is populated...');
  let upsertedCount = 0;

  for (const ach of ACHIEVEMENTS_CATALOG) {
    await prisma.achievement.upsert({
      where: { name: ach.name },
      update: {
        description: ach.description,
        icon: ach.icon,
        requirementType: ach.requirementType,
        requirementValue: ach.requirementValue,
      },
      create: ach,
    });
    upsertedCount++;
  }

  console.log(`✅ Upserted ${upsertedCount} achievements in catalog.`);
}

// ============================================================================
// CHUNK UTILITY FOR BATCH INSERTS
// ============================================================================
function chunkArray(array, chunkSize) {
  const chunks = [];
  for (let i = 0; i < array.length; i += chunkSize) {
    chunks.push(array.slice(i, i + chunkSize));
  }
  return chunks;
}

// ============================================================================
// PERSONA PROFILING & BEHAVIOR SIMULATOR
// ============================================================================
function assignPersona(userIndex, totalUsers) {
  const fraction = userIndex / totalUsers;
  if (fraction < 0.25) {
    return {
      type: 'CONSISTENT_POWER',
      label: 'Consistent Power User',
      completionRate: 0.92,
      guaranteedRecentStreakDays: 35,
      isNewUser: false,
      isInactive: false,
    };
  } else if (fraction < 0.60) {
    return {
      type: 'STEADY_AVERAGE',
      label: 'Steady Average User',
      completionRate: 0.68,
      guaranteedRecentStreakDays: 4,
      isNewUser: false,
      isInactive: false,
    };
  } else if (fraction < 0.75) {
    return {
      type: 'BROKEN_STREAK',
      label: 'Broken Streak / Sporadic User',
      completionRate: 0.42,
      guaranteedRecentStreakDays: 1,
      isNewUser: false,
      isInactive: false,
    };
  } else if (fraction < 0.90) {
    return {
      type: 'INACTIVE_CHURN',
      label: 'Inactive / Churned User',
      completionRate: 0.55,
      dormantDays: 28,
      isNewUser: false,
      isInactive: true,
    };
  } else {
    return {
      type: 'NEW_USER',
      label: 'Brand New User',
      completionRate: 0.80,
      activeDays: 3 + (userIndex % 10), // 3 to 12 days old
      isNewUser: true,
      isInactive: false,
    };
  }
}

// ============================================================================
// MAIN GENERATOR PIPELINE
// ============================================================================
export async function seedRealisticData(config) {
  const startTime = Date.now();
  const today = todayCalendarDate(config.timezone);

  console.log('\n===============================================================');
  console.log('🚀 HABITFORGE REALISTIC DATA GENERATOR');
  console.log('===============================================================');
  console.log(`Target Users        : ${config.users}`);
  console.log(`Habits per User     : ~${config.habitsPerUser} (varied between ${Math.max(3, config.habitsPerUser - 2)}-${config.habitsPerUser + 2})`);
  console.log(`History Horizon     : ${config.historyDays} days (ending today: ${today})`);
  console.log(`Timezone            : ${config.timezone}`);
  console.log('===============================================================\n');

  // Step 1: Pre-hash test password once
  console.log('🔑 Pre-hashing standard test password for lightning performance...');
  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash(TEST_USER_PASSWORD, salt);

  // Step 2: Build and insert users
  console.log(`👤 Generating ${config.users} test users...`);
  const usersToInsert = [];
  const userMetadataList = [];

  for (let i = 1; i <= config.users; i++) {
    const paddedIndex = String(i).padStart(3, '0');
    const email = `${TEST_EMAIL_PREFIX}${paddedIndex}${TEST_EMAIL_DOMAIN}`;
    const persona = assignPersona(i - 1, config.users);

    const firstName = faker.person.firstName();
    const lastName = faker.person.lastName();
    const name = `${firstName} ${lastName}`;
    const avatar = faker.image.avatar();

    // Determine account creation date based on persona
    let daysSinceCreation = config.historyDays;
    if (persona.isNewUser) {
      daysSinceCreation = persona.activeDays;
    }
    const createdDateStr = addDays(today, -daysSinceCreation);
    const createdAt = new Date(`${createdDateStr}T08:00:00Z`);

    usersToInsert.push({
      name,
      email,
      password: passwordHash,
      profilePicture: avatar,
      createdAt,
      updatedAt: createdAt,
    });

    userMetadataList.push({
      index: i,
      email,
      name,
      persona,
      createdAt,
      daysSinceCreation,
    });
  }

  // Insert users in batches
  await prisma.user.createMany({
    data: usersToInsert,
    skipDuplicates: true,
  });

  // Query back inserted users to get their IDs
  const dbUsers = await prisma.user.findMany({
    where: {
      email: {
        startsWith: TEST_EMAIL_PREFIX,
      },
    },
    select: { id: true, email: true, createdAt: true },
  });

  const dbUserMap = new Map(dbUsers.map((u) => [u.email, u]));
  console.log(`✅ Successfully stored ${dbUsers.length} test users in database.`);

  // Step 3: Generate habits for each user
  console.log('🌱 Generating diverse habits across Daily, Weekdays, and Custom schedules...');
  const habitsToInsert = [];
  const habitMetadataList = [];

  for (const userMeta of userMetadataList) {
    const dbUser = dbUserMap.get(userMeta.email);
    if (!dbUser) continue;

    // Pick 5 to 10 distinct habit templates (around config.habitsPerUser)
    const habitCount = Math.min(
      HABIT_TEMPLATES.length,
      Math.max(3, config.habitsPerUser - 1 + (userMeta.index % 4))
    );

    // Deterministically shuffle templates per user for variety
    const userSeed = userMeta.index * 9973;
    const shuffledTemplates = [...HABIT_TEMPLATES].sort((a, b) => {
      const hashA = Math.sin(userSeed + a.name.length) * 10000;
      const hashB = Math.sin(userSeed + b.name.length) * 10000;
      return (hashA - Math.floor(hashA)) - (hashB - Math.floor(hashB));
    });

    const selectedTemplates = shuffledTemplates.slice(0, habitCount);

    for (let hIdx = 0; hIdx < selectedTemplates.length; hIdx++) {
      const template = selectedTemplates[hIdx];

      // If inactive user, archive 1-2 habits to test archived habits filter
      let archivedAt = null;
      if (userMeta.persona.isInactive && hIdx < 2) {
        archivedAt = new Date(`${addDays(today, -userMeta.persona.dormantDays)}T18:00:00Z`);
      }

      const habitCreatedAt = dbUser.createdAt;

      habitsToInsert.push({
        userId: dbUser.id,
        name: template.name,
        description: template.description,
        icon: template.icon,
        color: template.color,
        frequencyType: template.frequencyType,
        targetDays: template.targetDays ? template.targetDays : null,
        createdAt: habitCreatedAt,
        updatedAt: habitCreatedAt,
        archivedAt,
      });

      habitMetadataList.push({
        userEmail: userMeta.email,
        userId: dbUser.id,
        template,
        persona: userMeta.persona,
        archivedAt,
        createdAt: habitCreatedAt,
      });
    }
  }

  // Insert habits in batches
  const habitBatches = chunkArray(habitsToInsert, 500);
  for (const batch of habitBatches) {
    await prisma.habit.createMany({ data: batch });
  }

  // Fetch back generated habits with IDs
  const dbHabits = await prisma.habit.findMany({
    where: {
      user: {
        email: {
          startsWith: TEST_EMAIL_PREFIX,
        },
      },
    },
    select: {
      id: true,
      userId: true,
      name: true,
      frequencyType: true,
      targetDays: true,
      archivedAt: true,
      createdAt: true,
      user: { select: { email: true } },
    },
  });

  console.log(`✅ Inserted ${dbHabits.length} habits across all test users.`);

  // Step 4: Generate relationally valid historical check-in records
  console.log('📅 Simulating realistic daily completion records...');
  const checkInsToInsert = [];
  const userCheckInStats = new Map(); // userId -> { count, maxHabitStreak, overallStreak }

  // Index habits by user
  const userHabitsMap = new Map();
  for (const h of dbHabits) {
    if (!userHabitsMap.has(h.userId)) {
      userHabitsMap.set(h.userId, []);
    }
    userHabitsMap.get(h.userId).push(h);
  }

  // Generate check-ins per user
  for (const userMeta of userMetadataList) {
    const dbUser = dbUserMap.get(userMeta.email);
    if (!dbUser) continue;

    const habits = userHabitsMap.get(dbUser.id) || [];
    const persona = userMeta.persona;
    const historyDays = userMeta.daysSinceCreation;

    // Track user totals
    let totalUserCheckIns = 0;
    let maxBestStreakAcrossHabits = 0;
    let overallBestStreak = 0;

    // Track overall daily completion for "Perfect Week" evaluation
    const dailyScheduledCount = new Map();
    const dailyCompletedCount = new Map();

    for (let hIdx = 0; hIdx < habits.length; hIdx++) {
      const habit = habits[hIdx];
      const template = HABIT_TEMPLATES.find((t) => t.name === habit.name) || { baseProbability: 0.75 };
      let habitCurrentStreak = 0;
      let habitBestStreak = 0;

      // Walk forward from (today - historyDays) up to today
      for (let dayOffset = historyDays; dayOffset >= 0; dayOffset--) {
        const dateStr = addDays(today, -dayOffset);

        // Check if habit is scheduled on this calendar day
        if (!isScheduled(habit, dateStr)) {
          continue;
        }

        // Initialize day tracker
        dailyScheduledCount.set(dateStr, (dailyScheduledCount.get(dateStr) || 0) + 1);

        // Determine if checked in based on user persona & template
        let checkedIn = false;

        if (persona.type === 'CONSISTENT_POWER') {
          // Extremely high consistency, guaranteed recent streak
          if (dayOffset <= persona.guaranteedRecentStreakDays) {
            checkedIn = true;
          } else {
            // Pseudo-random based on day and habit
            const hash = Math.sin((userMeta.index * 31 + hIdx * 17 + dayOffset * 7)) * 10000;
            const rand = hash - Math.floor(hash);
            checkedIn = rand < persona.completionRate;
          }
        } else if (persona.type === 'STEADY_AVERAGE') {
          // Normal human pattern: slightly lower on weekends (0, 6)
          const dow = weekdayOf(dateStr);
          const weekendPenalty = (dow === 0 || dow === 6) ? 0.20 : 0.0;
          const targetProb = Math.max(0.3, template.baseProbability * persona.completionRate - weekendPenalty);
          
          if (dayOffset < persona.guaranteedRecentStreakDays) {
            checkedIn = true;
          } else {
            const hash = Math.sin((userMeta.index * 43 + hIdx * 19 + dayOffset * 11)) * 10000;
            const rand = hash - Math.floor(hash);
            checkedIn = rand < targetProb;
          }
        } else if (persona.type === 'BROKEN_STREAK') {
          // Alternating waves: active 10 days, slumping 7 days
          const cycle = Math.floor(dayOffset / 10) % 2 === 0;
          if (cycle) {
            const hash = Math.sin((userMeta.index * 13 + hIdx * 29 + dayOffset * 5)) * 10000;
            const rand = hash - Math.floor(hash);
            checkedIn = rand < 0.70;
          } else {
            checkedIn = false; // slumping period breaks streaks
          }
        } else if (persona.type === 'INACTIVE_CHURN') {
          // Dormant in the last X days
          if (dayOffset <= persona.dormantDays) {
            checkedIn = false; // Stopped logging
          } else {
            const hash = Math.sin((userMeta.index * 23 + hIdx * 37 + dayOffset * 13)) * 10000;
            const rand = hash - Math.floor(hash);
            checkedIn = rand < persona.completionRate;
          }
        } else if (persona.type === 'NEW_USER') {
          // Recently signed up, excited
          const hash = Math.sin((userMeta.index * 59 + hIdx * 11 + dayOffset * 3)) * 10000;
          const rand = hash - Math.floor(hash);
          checkedIn = rand < persona.completionRate;
        }

        if (checkedIn) {
          checkInsToInsert.push({
            userId: dbUser.id,
            habitId: habit.id,
            checkInDate: new Date(`${dateStr}T00:00:00Z`),
          });

          totalUserCheckIns++;
          habitCurrentStreak++;
          if (habitCurrentStreak > habitBestStreak) {
            habitBestStreak = habitCurrentStreak;
          }

          dailyCompletedCount.set(dateStr, (dailyCompletedCount.get(dateStr) || 0) + 1);
        } else {
          habitCurrentStreak = 0;
        }
      }

      if (habitBestStreak > maxBestStreakAcrossHabits) {
        maxBestStreakAcrossHabits = habitBestStreak;
      }
    }

    // Calculate overall best streak (consecutive days where all scheduled habits completed)
    let curOverall = 0;
    for (let dayOffset = historyDays; dayOffset >= 0; dayOffset--) {
      const dateStr = addDays(today, -dayOffset);
      const sched = dailyScheduledCount.get(dateStr) || 0;
      const comp = dailyCompletedCount.get(dateStr) || 0;
      if (sched > 0 && comp === sched) {
        curOverall++;
        if (curOverall > overallBestStreak) overallBestStreak = curOverall;
      } else if (sched > 0) {
        curOverall = 0;
      }
    }

    userCheckInStats.set(dbUser.id, {
      habitCount: habits.length,
      totalCheckIns: totalUserCheckIns,
      maxHabitStreak: maxBestStreakAcrossHabits,
      overallBestStreak,
    });
  }

  // Insert check-ins in chunks of 5000 to maximize throughput and avoid MySQL packet limits
  console.log(`💾 Bulk inserting ${checkInsToInsert.length} check-in records in batches...`);
  const checkInBatches = chunkArray(checkInsToInsert, 5000);
  let insertedCheckInCount = 0;

  for (let b = 0; b < checkInBatches.length; b++) {
    const res = await prisma.habitCheckIn.createMany({
      data: checkInBatches[b],
      skipDuplicates: true,
    });
    insertedCheckInCount += res.count;
    process.stdout.write(`   Batch ${b + 1}/${checkInBatches.length} complete (${insertedCheckInCount} records)...\r`);
  }
  console.log(`\n✅ Stored ${insertedCheckInCount} total historical check-in records.`);

  // Step 5: Evaluate and unlock achievements
  console.log('🏅 Evaluating and unlocking realistic user achievements...');
  const catalogAchievements = await prisma.achievement.findMany();
  const userAchievementsToInsert = [];

  for (const [userId, stats] of userCheckInStats.entries()) {
    for (const ach of catalogAchievements) {
      let isUnlocked = false;

      switch (ach.requirementType) {
        case 'HABIT_COUNT':
          isUnlocked = stats.habitCount >= ach.requirementValue;
          break;
        case 'TOTAL_CHECKINS':
          isUnlocked = stats.totalCheckIns >= ach.requirementValue;
          break;
        case 'HABIT_BEST_STREAK':
          isUnlocked = stats.maxHabitStreak >= ach.requirementValue;
          break;
        case 'OVERALL_BEST_STREAK':
          isUnlocked = stats.overallBestStreak >= ach.requirementValue;
          break;
      }

      if (isUnlocked) {
        userAchievementsToInsert.push({
          userId,
          achievementId: ach.id,
          unlockedAt: new Date(),
        });
      }
    }
  }

  const userAchBatches = chunkArray(userAchievementsToInsert, 1000);
  let insertedUserAchCount = 0;
  for (const batch of userAchBatches) {
    const res = await prisma.userAchievement.createMany({
      data: batch,
      skipDuplicates: true,
    });
    insertedUserAchCount += res.count;
  }

  console.log(`✅ Unlocked and persisted ${insertedUserAchCount} user achievements.`);

  // Step 6: Summary Report
  const durationSec = ((Date.now() - startTime) / 1000).toFixed(1);
  const realUsers = await prisma.user.count({
    where: {
      email: {
        not: {
          startsWith: TEST_EMAIL_PREFIX,
        },
      },
    },
  });

  console.log('\n===============================================================');
  console.log('🎉 SEEDING COMPLETED SUCCESSFULLY');
  console.log('===============================================================');
  console.log(`⏱️  Elapsed Time          : ${durationSec}s`);
  console.log(`👥 Test Users Created    : ${dbUsers.length}`);
  console.log(`🛡️  Real Users Preserved  : ${realUsers}`);
  console.log(`📋 Total Habits          : ${dbHabits.length}`);
  console.log(`📊 Total Check-ins       : ${insertedCheckInCount}`);
  console.log(`🏆 Achievements Unlocked : ${insertedUserAchCount}`);
  console.log(`🔑 Test User Password    : ${TEST_USER_PASSWORD}`);
  console.log('---------------------------------------------------------------');
  console.log('📌 SAMPLE TEST ACCOUNTS (Ready for UI / API Login):');
  console.log('   1. Power User (Long Streaks, 85-98%):');
  console.log(`      Email: ${TEST_EMAIL_PREFIX}001${TEST_EMAIL_DOMAIN}  |  Password: ${TEST_USER_PASSWORD}`);
  console.log('   2. Steady User (Average Consistency, 55-75%):');
  console.log(`      Email: ${TEST_EMAIL_PREFIX}035${TEST_EMAIL_DOMAIN}  |  Password: ${TEST_USER_PASSWORD}`);
  console.log('   3. Broken Streak User (Fluctuating Waves):');
  console.log(`      Email: ${TEST_EMAIL_PREFIX}065${TEST_EMAIL_DOMAIN}  |  Password: ${TEST_USER_PASSWORD}`);
  console.log('   4. Inactive User (Dormant past 4 weeks, archived habits):');
  console.log(`      Email: ${TEST_EMAIL_PREFIX}080${TEST_EMAIL_DOMAIN}  |  Password: ${TEST_USER_PASSWORD}`);
  console.log('   5. Brand New User (3-12 days of history):');
  console.log(`      Email: ${TEST_EMAIL_PREFIX}095${TEST_EMAIL_DOMAIN}  |  Password: ${TEST_USER_PASSWORD}`);
  console.log('===============================================================\n');

  return {
    testUsersCount: dbUsers.length,
    habitsCount: dbHabits.length,
    checkInsCount: insertedCheckInCount,
    userAchievementsCount: insertedUserAchCount,
    realUsersCount: realUsers,
  };
}

// ============================================================================
// MAIN RUNNER
// ============================================================================
async function main() {
  const config = parseConfig();

  if (config.help) {
    console.log(`
HabitForge Seed Script Usage:
  node prisma/seed.js [OPTIONS]

Options:
  --users=N, -u N        Number of test users to generate (default: 100)
  --habits=N             Average habits per user (default: 7)
  --days=N, -d N         History horizon in days (default: 120)
  --clean, --overwrite   Purge existing generated test data before seeding
  --clean-only           Only remove test data and exit
  --achievements-only    Only seed the system achievements catalog
  --timezone=TZ          Reference timezone (default: Asia/Kolkata)
  --help, -h             Display this help message

Environment Variables:
  SEED_USERS, SEED_HABITS, SEED_DAYS, SEED_CLEAN, SEED_CLEAN_ONLY, SEED_TIMEZONE

Examples:
  npm run seed                       # Default 100 users, safe idempotent run
  npm run seed -- --clean            # Clean test data and generate fresh 100 users
  npm run seed -- --users=50 --days=90
  npm run seed:clean                 # Wipes only habitforge.test.* records
`);
    return;
  }

  // 1. Safety check
  assertSafeEnvironment();

  // 2. Ensure catalog achievements exist
  await seedAchievementCatalog();

  if (config.achievementsOnly) {
    console.log('Achievements catalog seeded. Exiting as requested.');
    return;
  }

  // 3. Clean-only mode
  if (config.cleanOnly) {
    await cleanTestData();
    return;
  }

  // 4. Idempotency Check: Check if test users already exist
  const existingTestUsers = await prisma.user.count({
    where: { email: { startsWith: TEST_EMAIL_PREFIX } },
  });

  if (existingTestUsers > 0) {
    if (config.clean) {
      console.log(`Existing test data detected (${existingTestUsers} test users). --clean flag provided.`);
      await cleanTestData();
    } else {
      console.log(`\nℹ️  IDEMPOTENT NOTICE:`);
      console.log(`   Found ${existingTestUsers} test users already present in database.`);
      console.log(`   To recreate test data fresh, run with --clean:`);
      console.log(`   npm run seed -- --clean\n`);
      return;
    }
  }

  // 5. Run full seed pipeline
  await seedRealisticData(config);
}

main()
  .catch((e) => {
    console.error('❌ Seeding failed:', e.message);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
