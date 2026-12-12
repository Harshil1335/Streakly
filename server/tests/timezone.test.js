import test from 'node:test';
import assert from 'node:assert/strict';
import {
  toCalendarDate,
  todayCalendarDate,
  weekdayOf,
  isScheduled,
  compareDates,
  sameDay,
  addDays,
  eachPreviousDay,
  dateRange,
} from '../src/utils/dates.js';
import {
  calculateStreakBackward,
  calculateBestStreakForward,
  isHabitActiveOnDate,
} from '../src/utils/analyticsEngine.js';

/**
 * Timezone and calendar date utility tests
 *
 * These tests verify deterministic behavior of date conversions,
 * schedule logic, and streak calculations across timezones,
 * DST transitions, leap years, and year boundaries.
 *
 * All tests use fixed timestamps and explicit IANA timezones.
 * No dependencies on system time or machine timezone.
 */

// ============================================================================
// Test helpers
// ============================================================================

// Fixed timestamps representing specific moments in UTC
// Format: ISO 8601 UTC strings
const FIXED_TIMESTAMPS = {
  // Asia/Kolkata (UTC+5:30) - next calendar day
  // 2024-01-14T18:30:00Z = 2024-01-15 00:00 in Kolkata
  kolkataNextDay: '2024-01-14T18:30:00Z',

  // Asia/Kolkata - before midnight (still same day)
  // 2024-01-14T18:29:00Z = 2024-01-14 23:59 in Kolkata
  kolkataBeforeMidnight: '2024-01-14T18:29:00Z',

  // Asia/Kolkata - after midnight (next day)
  // 2024-01-14T18:31:00Z = 2024-01-15 00:01 in Kolkata
  kolkataAfterMidnight: '2024-01-14T18:31:00Z',

  // America/Los_Angeles (UTC-8 in winter, UTC-7 in summer)
  // 2024-01-15T08:00:00Z = 2024-01-15 00:00 in LA (PST, UTC-8)
  // For "previous day" scenario: 2024-01-15T07:00:00Z -> 2024-01-14 in LA
  laPreviousDay: '2024-01-15T07:00:00Z',

  // America/New_York DST spring forward 2024-03-10
  // Clocks go from 2:00 AM to 3:00 AM
  // 2024-03-10T07:00:00Z = 2024-03-10 02:00 EST -> becomes 03:00 EDT
  // Before spring forward: 2024-03-10T06:59:00Z = 2024-03-10 01:59 EST
  nyBeforeSpringForward: '2024-03-10T06:59:00Z',
  // After spring forward: 2024-03-10T07:01:00Z = 2024-03-10 03:01 EDT
  nyAfterSpringForward: '2024-03-10T07:01:00Z',
  // Day of spring forward (March 10, 2024)
  nySpringForwardDay: '2024-03-10T12:00:00Z',

  // America/New_York DST fall back 2024-11-03
  // Clocks go from 2:00 AM back to 1:00 AM
  // Before fall back (first 1:59 AM EDT): 2024-11-03T05:59:00Z = 2024-11-03 01:59 EDT
  nyBeforeFallBack: '2024-11-03T05:59:00Z',
  // After fall back (second 1:00 AM EST): 2024-11-03T06:00:00Z = 2024-11-03 01:00 EST
  nyAfterFallBack: '2024-11-03T06:00:00Z',
  // Day of fall back (November 3, 2024)
  nyFallBackDay: '2024-11-03T12:00:00Z',

  // Leap year 2024
  // Feb 28, 2024 00:00 UTC = Feb 28 in most timezones
  leapFeb28: '2024-02-28T00:00:00Z',
  // Feb 29, 2024 00:00 UTC
  leapFeb29: '2024-02-29T00:00:00Z',
  // Mar 1, 2024 00:00 UTC
  leapMar1: '2024-03-01T00:00:00Z',

  // Non-leap year 2025
  nonLeapFeb28: '2025-02-28T00:00:00Z',
  nonLeapMar1: '2025-03-01T00:00:00Z',

  // Year boundary
  // Dec 31, 2023 23:00 UTC = Dec 31 in UTC, but Jan 1 in UTC+1
  // For UTC: Dec 31, 2023
  dec31Utc: '2023-12-31T23:00:00Z',
  // Jan 1, 2024 01:00 UTC
  jan1Utc: '2024-01-01T01:00:00Z',

  // UTC midnight boundary for habit creation
  // 2024-01-15T00:00:00Z = midnight UTC
  utcMidnight: '2024-01-15T00:00:00Z',
  // Just before UTC midnight
  utcBeforeMidnight: '2024-01-14T23:59:59Z',
  // Just after UTC midnight
  utcAfterMidnight: '2024-01-15T00:00:01Z',
};

// Habit factory for streak tests
function makeHabit(frequencyType, targetDays = [], createdAt = '2024-01-01T00:00:00Z', archivedAt = null, id = 'habit1') {
  return {
    id,
    frequencyType,
    targetDays,
    createdAt: new Date(createdAt),
    archivedAt: archivedAt ? new Date(archivedAt) : null,
  };
}

// Stats provider factory for streak tests
function makeStatsProvider(entries) {
  // entries: array of { dateStr, scheduled, completed }
  const map = new Map(entries.map(e => [e.dateStr, { scheduled: e.scheduled, completed: e.completed }]));
  return (dateStr) => map.get(dateStr) || { scheduled: 0, completed: 0 };
}

// ============================================================================
// Test Suite
// ============================================================================

test('Timezone and Calendar Date Utilities', async (t) => {

  // -------------------------------------------------------------------------
  // 1. UTC to Asia/Kolkata - next calendar day
  // -------------------------------------------------------------------------
  await t.test('toCalendarDate converts UTC timestamp to next day in Asia/Kolkata', () => {
    // 2024-01-14T18:30:00Z = 2024-01-15 00:00 in Kolkata (UTC+5:30)
    const result = toCalendarDate(FIXED_TIMESTAMPS.kolkataNextDay, 'Asia/Kolkata');
    assert.equal(result, '2024-01-15');
  });

  // -------------------------------------------------------------------------
  // 2. UTC to America/Los_Angeles - previous calendar day
  // -------------------------------------------------------------------------
  await t.test('toCalendarDate converts UTC timestamp to previous day in America/Los_Angeles', () => {
    // 2024-01-15T07:00:00Z = 2024-01-14 23:00 in LA (PST, UTC-8 in January)
    const result = toCalendarDate(FIXED_TIMESTAMPS.laPreviousDay, 'America/Los_Angeles');
    assert.equal(result, '2024-01-14');
  });

  // -------------------------------------------------------------------------
  // 3. Calendar date conversion immediately before and after midnight in Asia/Kolkata
  // -------------------------------------------------------------------------
  await t.test('toCalendarDate handles midnight boundary in Asia/Kolkata - before midnight', () => {
    // 2024-01-14T18:29:00Z = 2024-01-14 23:59 in Kolkata
    const result = toCalendarDate(FIXED_TIMESTAMPS.kolkataBeforeMidnight, 'Asia/Kolkata');
    assert.equal(result, '2024-01-14');
  });

  await t.test('toCalendarDate handles midnight boundary in Asia/Kolkata - after midnight', () => {
    // 2024-01-14T18:31:00Z = 2024-01-15 00:01 in Kolkata
    const result = toCalendarDate(FIXED_TIMESTAMPS.kolkataAfterMidnight, 'Asia/Kolkata');
    assert.equal(result, '2024-01-15');
  });

  // -------------------------------------------------------------------------
  // 4. DST Spring Forward in America/New_York
  // -------------------------------------------------------------------------
  await t.test('toCalendarDate handles DST spring forward in America/New_York - before transition', () => {
    // 2024-03-10T06:59:00Z = 2024-03-10 01:59 EST (before spring forward)
    const result = toCalendarDate(FIXED_TIMESTAMPS.nyBeforeSpringForward, 'America/New_York');
    assert.equal(result, '2024-03-10');
  });

  await t.test('toCalendarDate handles DST spring forward in America/New_York - after transition', () => {
    // 2024-03-10T07:01:00Z = 2024-03-10 03:01 EDT (after spring forward, clock jumped from 2:00 to 3:00)
    const result = toCalendarDate(FIXED_TIMESTAMPS.nyAfterSpringForward, 'America/New_York');
    assert.equal(result, '2024-03-10');
  });

  await t.test('toCalendarDate returns correct date on DST spring forward day', () => {
    // Midday on spring forward day
    const result = toCalendarDate(FIXED_TIMESTAMPS.nySpringForwardDay, 'America/New_York');
    assert.equal(result, '2024-03-10');
  });

  // -------------------------------------------------------------------------
  // 5. DST Fall Back in America/New_York
  // -------------------------------------------------------------------------
  await t.test('toCalendarDate handles DST fall back in America/New_York - before transition (EDT)', () => {
    // 2024-11-03T05:59:00Z = 2024-11-03 01:59 EDT (first occurrence, before fall back)
    const result = toCalendarDate(FIXED_TIMESTAMPS.nyBeforeFallBack, 'America/New_York');
    assert.equal(result, '2024-11-03');
  });

  await t.test('toCalendarDate handles DST fall back in America/New_York - after transition (EST)', () => {
    // 2024-11-03T06:00:00Z = 2024-11-03 01:00 EST (second occurrence, after fall back)
    const result = toCalendarDate(FIXED_TIMESTAMPS.nyAfterFallBack, 'America/New_York');
    assert.equal(result, '2024-11-03');
  });

  await t.test('toCalendarDate returns correct date on DST fall back day', () => {
    // Midday on fall back day
    const result = toCalendarDate(FIXED_TIMESTAMPS.nyFallBackDay, 'America/New_York');
    assert.equal(result, '2024-11-03');
  });

  // -------------------------------------------------------------------------
  // 6. Leap Year Handling (2024)
  // -------------------------------------------------------------------------
  await t.test('toCalendarDate handles leap year Feb 28, 2024', () => {
    const result = toCalendarDate(FIXED_TIMESTAMPS.leapFeb28, 'UTC');
    assert.equal(result, '2024-02-28');
  });

  await t.test('toCalendarDate handles leap year Feb 29, 2024', () => {
    const result = toCalendarDate(FIXED_TIMESTAMPS.leapFeb29, 'UTC');
    assert.equal(result, '2024-02-29');
  });

  await t.test('toCalendarDate handles leap year Mar 1, 2024', () => {
    const result = toCalendarDate(FIXED_TIMESTAMPS.leapMar1, 'UTC');
    assert.equal(result, '2024-03-01');
  });

  // Verify addDays works across Feb 29
  await t.test('addDays correctly advances from Feb 28 to Feb 29 in leap year', () => {
    const result = addDays('2024-02-28', 1);
    assert.equal(result, '2024-02-29');
  });

  await t.test('addDays correctly advances from Feb 29 to Mar 1 in leap year', () => {
    const result = addDays('2024-02-29', 1);
    assert.equal(result, '2024-03-01');
  });

  await t.test('dateRange includes Feb 29 in leap year', () => {
    const range = dateRange('2024-02-28', '2024-03-01');
    assert.deepEqual(range, ['2024-02-28', '2024-02-29', '2024-03-01']);
  });

  // -------------------------------------------------------------------------
  // 7. Non-Leap Year Handling (2025)
  // -------------------------------------------------------------------------
  await t.test('toCalendarDate handles non-leap year Feb 28, 2025', () => {
    const result = toCalendarDate(FIXED_TIMESTAMPS.nonLeapFeb28, 'UTC');
    assert.equal(result, '2025-02-28');
  });

  await t.test('toCalendarDate handles non-leap year Mar 1, 2025', () => {
    const result = toCalendarDate(FIXED_TIMESTAMPS.nonLeapMar1, 'UTC');
    assert.equal(result, '2025-03-01');
  });

  // Verify addDays skips Feb 29 in non-leap year
  await t.test('addDays correctly advances from Feb 28 to Mar 1 in non-leap year', () => {
    const result = addDays('2025-02-28', 1);
    assert.equal(result, '2025-03-01');
  });

  await t.test('dateRange excludes Feb 29 in non-leap year', () => {
    const range = dateRange('2025-02-28', '2025-03-01');
    assert.deepEqual(range, ['2025-02-28', '2025-03-01']);
  });

  // -------------------------------------------------------------------------
  // 8. Calendar Date Arithmetic Across Year Boundary
  // -------------------------------------------------------------------------
  await t.test('addDays crosses year boundary from Dec 31 to Jan 1', () => {
    const result = addDays('2023-12-31', 1);
    assert.equal(result, '2024-01-01');
  });

  await t.test('addDays crosses year boundary backwards from Jan 1 to Dec 31', () => {
    const result = addDays('2024-01-01', -1);
    assert.equal(result, '2023-12-31');
  });

  await t.test('dateRange works across year boundary', () => {
    const range = dateRange('2023-12-30', '2024-01-02');
    assert.deepEqual(range, ['2023-12-30', '2023-12-31', '2024-01-01', '2024-01-02']);
  });

  await t.test('eachPreviousDay works across year boundary', () => {
    const days = [];
    for (const day of eachPreviousDay('2024-01-02', '2023-12-30')) {
      days.push(day);
    }
    assert.deepEqual(days, ['2024-01-02', '2024-01-01', '2023-12-31', '2023-12-30']);
  });

  await t.test('compareDates works across year boundary', () => {
    assert.equal(compareDates('2023-12-31', '2024-01-01'), -1);
    assert.equal(compareDates('2024-01-01', '2023-12-31'), 1);
    assert.equal(compareDates('2024-01-01', '2024-01-01'), 0);
  });

  await t.test('sameDay works across year boundary', () => {
    assert.equal(sameDay('2023-12-31', '2024-01-01'), false);
    assert.equal(sameDay('2024-01-01', '2024-01-01'), true);
  });

  // -------------------------------------------------------------------------
  // 9. WEEKDAYS Schedule Excludes Saturday and Sunday
  // -------------------------------------------------------------------------
  await t.test('isScheduled returns false for Saturday with WEEKDAYS frequency', () => {
    // 2024-01-06 is a Saturday
    const habit = makeHabit('WEEKDAYS');
    assert.equal(isScheduled(habit, '2024-01-06'), false);
  });

  await t.test('isScheduled returns false for Sunday with WEEKDAYS frequency', () => {
    // 2024-01-07 is a Sunday
    const habit = makeHabit('WEEKDAYS');
    assert.equal(isScheduled(habit, '2024-01-07'), false);
  });

  await t.test('isScheduled returns true for Monday through Friday with WEEKDAYS frequency', () => {
    const habit = makeHabit('WEEKDAYS');
    // 2024-01-01 is Monday, 2024-01-05 is Friday
    for (const date of ['2024-01-01', '2024-01-02', '2024-01-03', '2024-01-04', '2024-01-05']) {
      assert.equal(isScheduled(habit, date), true, `Expected ${date} to be scheduled`);
    }
  });

  // -------------------------------------------------------------------------
  // 10. CUSTOM Schedule Accepts Only Selected Weekdays
  // -------------------------------------------------------------------------
  await t.test('isScheduled returns true only for selected weekdays with CUSTOM frequency', () => {
    // Monday=1, Wednesday=3, Friday=5
    const habit = makeHabit('CUSTOM', [1, 3, 5]);

    // 2024-01-01 Monday
    assert.equal(isScheduled(habit, '2024-01-01'), true);
    // 2024-01-02 Tuesday
    assert.equal(isScheduled(habit, '2024-01-02'), false);
    // 2024-01-03 Wednesday
    assert.equal(isScheduled(habit, '2024-01-03'), true);
    // 2024-01-04 Thursday
    assert.equal(isScheduled(habit, '2024-01-04'), false);
    // 2024-01-05 Friday
    assert.equal(isScheduled(habit, '2024-01-05'), true);
    // 2024-01-06 Saturday
    assert.equal(isScheduled(habit, '2024-01-06'), false);
    // 2024-01-07 Sunday
    assert.equal(isScheduled(habit, '2024-01-07'), false);
  });

  await t.test('isScheduled handles empty CUSTOM targetDays as unscheduled', () => {
    const habit = makeHabit('CUSTOM', []);
    assert.equal(isScheduled(habit, '2024-01-01'), false);
  });

  // -------------------------------------------------------------------------
  // 11. Unscheduled Weekend Does Not Break Weekday Habit Streak
  // -------------------------------------------------------------------------
  await t.test('calculateStreakBackward ignores unscheduled weekend days for WEEKDAYS habit', () => {
    // Weekday habit (Mon-Fri), check-ins on Fri, Mon, Tue
    // Weekend (Sat, Sun) should be neutral and not break streak
    const provider = makeStatsProvider([
      { dateStr: '2024-01-09', scheduled: 1, completed: 1 }, // Tue
      { dateStr: '2024-01-08', scheduled: 1, completed: 1 }, // Mon
      { dateStr: '2024-01-07', scheduled: 0, completed: 0 }, // Sun (neutral)
      { dateStr: '2024-01-06', scheduled: 0, completed: 0 }, // Sat (neutral)
      { dateStr: '2024-01-05', scheduled: 1, completed: 1 }, // Fri
      { dateStr: '2024-01-04', scheduled: 1, completed: 1 }, // Thu
    ]);

    // Streak from Tue back to Thu = 4 days (Tue, Mon, Fri, Thu)
    // Weekend days are neutral (scheduled=0) and should be skipped
    const streak = calculateStreakBackward(provider, '2024-01-09', '2024-01-01');
    assert.equal(streak, 4);
  });

  await t.test('calculateBestStreakForward ignores unscheduled weekend days for WEEKDAYS habit', () => {
    // Best streak should count consecutive scheduled days only
    const provider = makeStatsProvider([
      { dateStr: '2024-01-01', scheduled: 1, completed: 1 }, // Mon
      { dateStr: '2024-01-02', scheduled: 1, completed: 1 }, // Tue
      { dateStr: '2024-01-03', scheduled: 1, completed: 1 }, // Wed
      { dateStr: '2024-01-04', scheduled: 1, completed: 1 }, // Thu
      { dateStr: '2024-01-05', scheduled: 1, completed: 1 }, // Fri
      { dateStr: '2024-01-06', scheduled: 0, completed: 0 }, // Sat (neutral)
      { dateStr: '2024-01-07', scheduled: 0, completed: 0 }, // Sun (neutral)
      { dateStr: '2024-01-08', scheduled: 1, completed: 1 }, // Mon
      { dateStr: '2024-01-09', scheduled: 1, completed: 1 }, // Tue
    ]);

    // Mon-Fri = 5 scheduled completions, Sat/Sun are neutral
    // (scheduled=0 does not reset currentStreak), so Mon-Tue
    // extend the same streak to 7.
    // Best = 7
    const bestStreak = calculateBestStreakForward(provider, '2024-01-01', '2024-01-09');
    assert.equal(bestStreak, 7);
  });

  // -------------------------------------------------------------------------
  // 12. Missed Scheduled Day Breaks Streak
  // -------------------------------------------------------------------------
  await t.test('calculateStreakBackward breaks on missed scheduled day (not current day)', () => {
    const provider = makeStatsProvider([
      { dateStr: '2024-01-05', scheduled: 1, completed: 1 }, // Fri - today (lenient)
      { dateStr: '2024-01-04', scheduled: 1, completed: 0 }, // Thu - MISSED!
      { dateStr: '2024-01-03', scheduled: 1, completed: 1 }, // Wed
    ]);

    // Friday counts once. Thursday stops the walk before Wednesday.
    const streak = calculateStreakBackward(provider, '2024-01-05', '2024-01-01');
    assert.equal(streak, 1);
  });

  await t.test('calculateBestStreakForward breaks on missed scheduled day', () => {
    const provider = makeStatsProvider([
      { dateStr: '2024-01-01', scheduled: 1, completed: 1 }, // Mon
      { dateStr: '2024-01-02', scheduled: 1, completed: 1 }, // Tue
      { dateStr: '2024-01-03', scheduled: 1, completed: 0 }, // Wed - MISSED!
      { dateStr: '2024-01-04', scheduled: 1, completed: 1 }, // Thu
      { dateStr: '2024-01-05', scheduled: 1, completed: 1 }, // Fri
    ]);

    // First streak: Mon-Tue = 2 days (breaks on Wed)
    // Second streak: Thu-Fri = 2 days
    // Best = 2
    const bestStreak = calculateBestStreakForward(provider, '2024-01-01', '2024-01-05');
    assert.equal(bestStreak, 2);
  });

  // -------------------------------------------------------------------------
  await t.test('incomplete today cannot bridge a missed scheduled yesterday', () => {
    const provider = makeStatsProvider([
      { dateStr: '2024-01-05', scheduled: 1, completed: 0 },
      { dateStr: '2024-01-04', scheduled: 1, completed: 0 },
      { dateStr: '2024-01-03', scheduled: 1, completed: 1 },
    ]);
    assert.equal(calculateStreakBackward(provider, '2024-01-05', '2024-01-03'), 0);
  });

  // 13. Incomplete Current Day Preserves Streak (Grace Period)
  // -------------------------------------------------------------------------
  await t.test('calculateStreakBackward preserves streak when current day is incomplete (leniency)', () => {
    const provider = makeStatsProvider([
      { dateStr: '2024-01-05', scheduled: 1, completed: 0 }, // Fri - today, incomplete but lenient
      { dateStr: '2024-01-04', scheduled: 1, completed: 1 }, // Thu
      { dateStr: '2024-01-03', scheduled: 1, completed: 1 }, // Wed
      { dateStr: '2024-01-02', scheduled: 1, completed: 1 }, // Tue
    ]);

    // Today (Fri) is incomplete but lenient -> doesn't break
    // Streak = 3 (Thu, Wed, Tue)
    const streak = calculateStreakBackward(provider, '2024-01-05', '2024-01-01');
    assert.equal(streak, 3);
  });

  await t.test('calculateBestStreakForward ignores incomplete current day (leniency)', () => {
    const provider = makeStatsProvider([
      { dateStr: '2024-01-01', scheduled: 1, completed: 1 }, // Mon
      { dateStr: '2024-01-02', scheduled: 1, completed: 1 }, // Tue
      { dateStr: '2024-01-03', scheduled: 1, completed: 1 }, // Wed
      { dateStr: '2024-01-04', scheduled: 1, completed: 1 }, // Thu
      { dateStr: '2024-01-05', scheduled: 1, completed: 0 }, // Fri - today, incomplete but lenient
    ]);

    // Best streak should be 5 (Mon-Fri), today's incomplete doesn't break the ongoing streak
    // Wait - the algorithm has leniency for endDate only when incomplete
    // Let me check: in calculateBestStreakForward, when cur === endDate and incomplete, it doesn't reset currentStreak
    // So the streak continues through endDate even if incomplete
    // But the streak count includes endDate only if it was complete... let me trace:
    // Mon: scheduled=1, completed=1 -> currentStreak=1, bestStreak=1
    // Tue: scheduled=1, completed=1 -> currentStreak=2, bestStreak=2
    // Wed: scheduled=1, completed=1 -> currentStreak=3, bestStreak=3
    // Thu: scheduled=1, completed=1 -> currentStreak=4, bestStreak=4
    // Fri (endDate): scheduled=1, completed=0 -> leniency: doesn't reset, but doesn't increment either
    // After loop: bestStreak=4
    const bestStreak = calculateBestStreakForward(provider, '2024-01-01', '2024-01-05');
    assert.equal(bestStreak, 4);
  });

  // -------------------------------------------------------------------------
  // 14. Habit Created Near UTC Midnight Boundary
  // -------------------------------------------------------------------------
  await t.test('isHabitActiveOnDate handles habit created at UTC midnight for UTC timezone', () => {
    // Habit created at 2024-01-15T00:00:00Z (midnight UTC)
    // Should be active on 2024-01-15 in UTC
    const habit = makeHabit('DAILY', [], '2024-01-15T00:00:00Z');
    assert.equal(isHabitActiveOnDate(habit, '2024-01-15', 'UTC'), true);
    // Not active before creation
    assert.equal(isHabitActiveOnDate(habit, '2024-01-14', 'UTC'), false);
  });

  await t.test('isHabitActiveOnDate handles habit created just before UTC midnight', () => {
    // Habit created at 2024-01-14T23:59:59Z
    // In UTC, this is still 2024-01-14
    const habit = makeHabit('DAILY', [], '2024-01-14T23:59:59Z');
    assert.equal(isHabitActiveOnDate(habit, '2024-01-14', 'UTC'), true);
    assert.equal(isHabitActiveOnDate(habit, '2024-01-13', 'UTC'), false);
  });

  await t.test('isHabitActiveOnDate handles habit created just after UTC midnight', () => {
    // Habit created at 2024-01-15T00:00:01Z
    // In UTC, this is 2024-01-15
    const habit = makeHabit('DAILY', [], '2024-01-15T00:00:01Z');
    assert.equal(isHabitActiveOnDate(habit, '2024-01-15', 'UTC'), true);
    assert.equal(isHabitActiveOnDate(habit, '2024-01-14', 'UTC'), false);
  });

  await t.test('isHabitActiveOnDate handles habit created before UTC midnight on the next Kolkata day', () => {
    const habit = makeHabit('DAILY', [], '2024-01-14T23:59:59Z');
    assert.equal(isHabitActiveOnDate(habit, '2024-01-15', 'Asia/Kolkata'), true);
    // Not active on 2024-01-14 in Kolkata
    assert.equal(isHabitActiveOnDate(habit, '2024-01-14', 'Asia/Kolkata'), false);
  });

  await t.test('isHabitActiveOnDate handles habit created after UTC midnight for America/Los_Angeles (previous day)', () => {
    // Habit created at 2024-01-15T07:00:00Z
    // In LA (PST, UTC-8), this is 2024-01-14 23:00
    // So habit is active on 2024-01-14 in LA
    const habit = makeHabit('DAILY', [], '2024-01-15T07:00:00Z');
    assert.equal(isHabitActiveOnDate(habit, '2024-01-14', 'America/Los_Angeles'), true);
    // Not active on 2024-01-13 in LA
    assert.equal(isHabitActiveOnDate(habit, '2024-01-13', 'America/Los_Angeles'), false);
  });

  // Additional: archived habit boundary
  await t.test('isHabitActiveOnDate respects archivedAt boundary with timezone', () => {
    // Habit archived at 2024-01-15T00:00:00Z (midnight UTC)
    // In UTC, archived on 2024-01-15
    // Should be active on 2024-01-15 but not after
    const habit = makeHabit('DAILY', [], '2024-01-01T00:00:00Z', '2024-01-15T00:00:00Z');
    assert.equal(isHabitActiveOnDate(habit, '2024-01-15', 'UTC'), true);
    assert.equal(isHabitActiveOnDate(habit, '2024-01-16', 'UTC'), false);

    // In Kolkata (UTC+5:30), archived at 2024-01-15 05:30
    // Active on 2024-01-15, not on 2024-01-16
    assert.equal(isHabitActiveOnDate(habit, '2024-01-15', 'Asia/Kolkata'), true);
    assert.equal(isHabitActiveOnDate(habit, '2024-01-16', 'Asia/Kolkata'), false);
  });

  // Verify weekdayOf function works correctly
  await t.test('weekdayOf returns correct day of week for known dates', () => {
    // 2024-01-01 is Monday
    assert.equal(weekdayOf('2024-01-01'), 1);
    // 2024-01-06 is Saturday
    assert.equal(weekdayOf('2024-01-06'), 6);
    // 2024-01-07 is Sunday
    assert.equal(weekdayOf('2024-01-07'), 0);
    // 2024-02-29 (leap day) is Thursday
    assert.equal(weekdayOf('2024-02-29'), 4);
    // 2025-02-28 is Friday
    assert.equal(weekdayOf('2025-02-28'), 5);
  });

  // Verify DAILY schedule always returns true
  await t.test('isScheduled returns true for all days with DAILY frequency', () => {
    const habit = makeHabit('DAILY');
    for (const date of ['2024-01-01', '2024-01-06', '2024-01-07', '2024-02-29', '2024-12-31']) {
      assert.equal(isScheduled(habit, date), true, `Expected ${date} to be scheduled for DAILY`);
    }
  });

  await t.test('todayCalendarDate uses the requested local date', ctx => {
    ctx.mock.timers.enable({ apis: ['Date'], now: Date.parse('2024-01-14T18:30:00Z') });
    assert.equal(todayCalendarDate('UTC'), '2024-01-14');
    assert.equal(todayCalendarDate('Asia/Kolkata'), '2024-01-15');
  });
});
