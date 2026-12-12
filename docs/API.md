# Streakly API

Base URL `http://localhost:5000/api`. Use JSON. All endpoints except health, registration and login require `Authorization: Bearer <token>`. Success responses contain `success: true` and `data`, with optional meta. Failures contain `success: false` and an error object with code and message.

| Method | Path | Input or result |
| --- | --- | --- |
| GET | /health | Process health and environment |
| POST | /auth/register | name, email, password. Returns user, 201 |
| POST | /auth/login | email, password. Returns user and token |
| GET | /auth/me | Current user |
| PUT | /auth/profile | name |
| PUT | /auth/change-password | currentPassword, newPassword, confirmPassword. Invalidates previous tokens |
| POST | /habits | Habit body, optional timezone query. Returns habit, 201 |
| GET | /habits | status active, archived or all. Include timezone for isCheckedInToday |
| GET | /habits/:id | Owned habit |
| PUT | /habits/:id | One or more editable fields |
| PATCH | /habits/:id/archive | Preserve history |
| PATCH | /habits/:id/restore | Restore habit |
| DELETE | /habits/:id | Delete habit and check-ins |
| POST | /habits/:id/checkin | JSON timezone. Returns checkIn, 201 |
| DELETE | /habits/:id/checkin | JSON timezone. Undo today |
| GET | /analytics/dashboard | Summary, contributions, weekly overview and streaks |
| GET | /analytics/summary | Completion and streak totals |
| GET | /analytics/contributions | Daily heatmap, optional four-digit year |
| GET | /analytics/weekly | Monday through Sunday |
| GET | /analytics/habits | Habit performance, optional sort |
| GET | /analytics/trend | Daily, weekly or monthly buckets |
| GET | /analytics/insights | Insights for selected range |
| GET | /achievements | Evaluate and return catalog, progress and new awards |
| GET | /achievements/recent | Recent persisted awards, limit 1–10, default 3 |

All analytics and achievement queries require an IANA timezone such as `?timezone=Asia%2FKolkata`. Ranges are 7d, 30d (default), 90d and year to date. Sort options are highestCompletion, lowestCompletion and longestStreak.

Example habit body

```json
{"name":"Read","description":"Ten pages","frequencyType":"CUSTOM","targetDays":[1,3,5],"color":"#5146b8","icon":"target"}
```

DAILY is the default. WEEKDAYS covers Monday–Friday. CUSTOM requires weekday numbers from Sunday (0) to Saturday (6). Example check-in body is `{"timezone":"Asia/Kolkata"}`.

Successful reads and updates return 200. Invalid IDs, schedules or requests return 400, invalid credentials or sessions 401, missing or unowned habits 404, duplicate email or daily check-in 409, oversized payloads 413 and rate limits 429.
