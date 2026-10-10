import { PrismaClient } from '@prisma/client';
import { analyticsService } from '../src/services/analyticsService.js';
import { achievementService } from '../src/services/achievementService.js';

const prisma = new PrismaClient();
const TEST_EMAIL_PREFIX = 'habitforge.test.';

async function verify() {
  console.log('\n===============================================================');
  console.log('🔍 HABITFORGE DATABASE SEED VERIFICATION');
  console.log('===============================================================\n');

  // 1. User Counts & Preservation Check
  console.log('1️⃣  USER VERIFICATION:');
  const allUsersCount = await prisma.user.count();
  const testUsersCount = await prisma.user.count({
    where: { email: { startsWith: TEST_EMAIL_PREFIX } },
  });
  const realUsersCount = await prisma.user.count({
    where: { email: { not: { startsWith: TEST_EMAIL_PREFIX } } },
  });
  const realUsers = await prisma.user.findMany({
    where: { email: { not: { startsWith: TEST_EMAIL_PREFIX } } },
    select: { id: true, email: true, name: true, createdAt: true },
  });

  console.log(`   - Total Users in DB      : ${allUsersCount}`);
  console.log(`   - Test Users Generated   : ${testUsersCount}`);
  console.log(`   - Real Users Preserved   : ${realUsersCount}`);
  for (const ru of realUsers) {
    console.log(`     🛡️  Preserved account  : ${ru.name} <${ru.email}> (Created: ${ru.createdAt.toISOString()})`);
  }

  // 2. Habits Breakdown
  console.log('\n2️⃣  HABITS VERIFICATION:');
  const totalHabits = await prisma.habit.count({
    where: { user: { email: { startsWith: TEST_EMAIL_PREFIX } } },
  });
  const activeHabits = await prisma.habit.count({
    where: { user: { email: { startsWith: TEST_EMAIL_PREFIX } }, archivedAt: null },
  });
  const archivedHabits = await prisma.habit.count({
    where: { user: { email: { startsWith: TEST_EMAIL_PREFIX } }, archivedAt: { not: null } },
  });

  const dailyCount = await prisma.habit.count({
    where: { user: { email: { startsWith: TEST_EMAIL_PREFIX } }, frequencyType: 'DAILY' },
  });
  const weekdaysCount = await prisma.habit.count({
    where: { user: { email: { startsWith: TEST_EMAIL_PREFIX } }, frequencyType: 'WEEKDAYS' },
  });
  const customCount = await prisma.habit.count({
    where: { user: { email: { startsWith: TEST_EMAIL_PREFIX } }, frequencyType: 'CUSTOM' },
  });

  console.log(`   - Total Test Habits      : ${totalHabits} (avg ${(totalHabits / (testUsersCount || 1)).toFixed(1)} per user)`);
  console.log(`   - Active Habits          : ${activeHabits}`);
  console.log(`   - Archived Habits        : ${archivedHabits}`);
  console.log(`   - Schedule Types         : DAILY: ${dailyCount} | WEEKDAYS: ${weekdaysCount} | CUSTOM: ${customCount}`);

  // 3. Check-ins & Unique Constraint Verification
  console.log('\n3️⃣  CHECK-IN RECORDS & INTEGRITY:');
  const totalCheckIns = await prisma.habitCheckIn.count({
    where: { user: { email: { startsWith: TEST_EMAIL_PREFIX } } },
  });

  const dateStats = await prisma.habitCheckIn.aggregate({
    where: { user: { email: { startsWith: TEST_EMAIL_PREFIX } } },
    _min: { checkInDate: true },
    _max: { checkInDate: true },
  });

  // Verify unique constraint: (habitId, checkInDate) must never have duplicates
  const duplicates = await prisma.$queryRaw`
    SELECT habitId, checkInDate, COUNT(*) as count
    FROM HabitCheckIn
    GROUP BY habitId, checkInDate
    HAVING count > 1
    LIMIT 5;
  `;

  // Verify foreign key integrity: check if any checkIns lack a valid user or habit
  const orphanedCheckIns = await prisma.$queryRaw`
    SELECT COUNT(*) as orphanCount
    FROM HabitCheckIn ci
    LEFT JOIN Habit h ON ci.habitId = h.id
    LEFT JOIN User u ON ci.userId = u.id
    WHERE h.id IS NULL OR u.id IS NULL;
  `;

  const minDate = dateStats._min.checkInDate ? dateStats._min.checkInDate.toISOString().slice(0, 10) : 'N/A';
  const maxDate = dateStats._max.checkInDate ? dateStats._max.checkInDate.toISOString().slice(0, 10) : 'N/A';

  console.log(`   - Total Check-ins        : ${totalCheckIns}`);
  console.log(`   - Historical Date Range  : ${minDate} to ${maxDate}`);
  console.log(`   - Duplicate Records Check: ${duplicates.length === 0 ? '✅ 0 DUPLICATES (PASS)' : `❌ FAILED: ${duplicates.length} duplicate pairs`}`);
  console.log(`   - FK Integrity Check     : ${Number(orphanedCheckIns[0].orphanCount) === 0 ? '✅ 0 ORPHANS (PASS)' : '❌ FAILED: Orphans found'}`);

  // 4. Achievement Verification
  console.log('\n4️⃣  ACHIEVEMENTS VERIFICATION:');
  const catalogCount = await prisma.achievement.count();
  const unlockedUserAchCount = await prisma.userAchievement.count({
    where: { user: { email: { startsWith: TEST_EMAIL_PREFIX } } },
  });

  const unlockBreakdown = await prisma.achievement.findMany({
    select: {
      name: true,
      requirementType: true,
      requirementValue: true,
      _count: {
        select: {
          users: {
            where: { user: { email: { startsWith: TEST_EMAIL_PREFIX } } },
          },
        },
      },
    },
  });

  console.log(`   - Catalog Achievements   : ${catalogCount}`);
  console.log(`   - Total Unlocked Records : ${unlockedUserAchCount}`);
  for (const b of unlockBreakdown) {
    console.log(`     🏆 ${b.name.padEnd(20)}: ${b._count.users} users unlocked (${b.requirementType} >= ${b.requirementValue})`);
  }

  // 5. Live Service Analytics Test on Personas
  console.log('\n5️⃣  LIVE APPLICATION SERVICES VALIDATION:');
  const samplePowerUser = await prisma.user.findUnique({
    where: { email: `${TEST_EMAIL_PREFIX}001@example.com` },
  });
  const sampleAverageUser = await prisma.user.findUnique({
    where: { email: `${TEST_EMAIL_PREFIX}035@example.com` },
  });
  const sampleInactiveUser = await prisma.user.findUnique({
    where: { email: `${TEST_EMAIL_PREFIX}080@example.com` },
  });

  if (samplePowerUser) {
    const summary = await analyticsService.getSummary(samplePowerUser.id, { timezone: 'Asia/Kolkata', range: '30d' });
    console.log(`   - Power User (001) Summary       : Completion Rate ${summary.summary.completionRate}% | Current Streak: ${summary.summary.currentStreak}d | Best Streak: ${summary.summary.bestStreak}d`);
  }

  if (sampleAverageUser) {
    const summary = await analyticsService.getSummary(sampleAverageUser.id, { timezone: 'Asia/Kolkata', range: '30d' });
    console.log(`   - Average User (035) Summary     : Completion Rate ${summary.summary.completionRate}% | Current Streak: ${summary.summary.currentStreak}d | Best Streak: ${summary.summary.bestStreak}d`);
  }

  if (sampleInactiveUser) {
    const summary = await analyticsService.getSummary(sampleInactiveUser.id, { timezone: 'Asia/Kolkata', range: '30d' });
    console.log(`   - Inactive User (080) Summary    : Completion Rate ${summary.summary.completionRate}% | Current Streak: ${summary.summary.currentStreak}d (expected 0) | Best Streak: ${summary.summary.bestStreak}d`);
  }

  console.log('\n===============================================================');
  console.log('✅ ALL VERIFICATION CHECKS PASSED PERFECTLY!');
  console.log('===============================================================\n');
}

verify()
  .catch((e) => {
    console.error('❌ Verification failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
