# Vault format

Reps, and later reps-agent, read and write the same plain Markdown. Anything that follows this format can work with the same tasks: another plugin, a script, or an AI agent.

## Tasks

One task per line, in the [Tasks plugin](https://publish.obsidian.md/tasks/) emoji format: the description first, then its fields.

```markdown
- [ ] read GRPO paper #learn ⏫ ➕ 2026-12-15 ⏳ 2026-12-16 📅 2026-12-20
```

| Field | Marker | Notes |
|---|---|---|
| Priority | 🔺 ⏫ 🔼 🔽 ⏬ | highest, high, medium, low, lowest |
| Created | ➕ `YYYY-MM-DD` | the day the task was added |
| Start | 🛫 `YYYY-MM-DD` | hidden until this day |
| Scheduled | ⏳ `YYYY-MM-DD` | the day you plan to do it |
| Due | 📅 `YYYY-MM-DD` | a real deadline |
| Recurrence | 🔁 `every week` | Tasks recurrence rule |
| Done | ✅ `YYYY-MM-DD` | added when the task is checked off |

Reps writes fields in this order: priority, created, scheduled, due. Readers should accept any order, as the Tasks plugin does.

### Time

A task can start with a time or a time range in 24-hour `HH:mm` form, before the description:

```markdown
- [ ] 09:30 standup #work ⏳ 2026-12-16
- [ ] 10:00 - 12:00 study PPO #learn ⏳ 2026-12-16
```

This is the convention of the [Day Planner](https://github.com/ivan-lednev/obsidian-day-planner) plugin. The Tasks plugin has no time field and keeps the time as part of the description.

- The time belongs to the task's scheduled date, or to its due date when there is no scheduled date.
- A task with a start time and no end lasts a default length: one hour unless set otherwise.
- A task without a time is all-day.

### Status

| Checkbox | Meaning |
|---|---|
| `- [ ]` | open |
| `- [x]` | done |
| `- [/]` | in progress |
| `- [-]` | cancelled |

## Scheduled or due

- **⏳ Scheduled** is the plan: the day you intend to work on it. Most tasks only need this.
- **📅 Due** is a deadline that has consequences if missed.

Reps writes a due date only when the input says `due`, `by` or `deadline`, or when you set one. A task can have both dates. Moving a task on the calendar writes the scheduled date and leaves the due date alone.

## Inbox

New tasks go to the end of one inbox note (`Inbox.md` by default). The inbox holds tasks that aren't sorted yet. Sorting a task means giving it a date or priority, or moving it into the note it belongs to.

Tasks in the inbox without a scheduled or due date still have to be sorted. Sorting gives them a scheduled date, or moves them, with the lines under them, to the end of `Later.md` in the same folder. Open tasks there have no date on purpose.

## Goals

The goals of a year are tasks in a note named after it in the `Years` folder, like `Years/2027.md`, with a tag and a due date:

```markdown
- [ ] Valuation model in use #work 📅 2027-06-30
```

Tasks and focus sessions with the same tag count as work on the goal. If a goal has several tags, the first one counts.

## Tags

Tags are kept in the description where they were typed. Reps doesn't require any particular tags. A suggested set for areas of life:

- `#learn`: things to read, watch or try
- `#study`: courses and exams
- `#work`
- `#gym`

If the Tasks plugin uses a global filter (for example `#task`), every task carries that tag too.

## Habits

Each habit is one note in the habits folder (`Habits/` by default). The note's name is the habit's name.

```markdown
---
repeat: every day
goal: 8
unit: glasses
section: morning
icon: "💧"
---
Why: fewer headaches.

- 2026-12-14 ✅
- 2026-12-15 5
- 2026-12-16 8 after the gym
```

| Property | Values | Default |
|---|---|---|
| `repeat` | `every day`, `mon, wed, fri` (or `weekdays`, `weekends`), `3 per week`, `every 2 days` | `every day` |
| `goal` | an amount to reach each day; `8 glasses` also works | done or not done |
| `unit` | what the goal counts | |
| `section` | `morning`, `afternoon`, `evening`, `anytime` | `anytime` |
| `icon` | an emoji | first letter |
| `start` | `YYYY-MM-DD`, the first day of an "every N days" cycle | first check-in |
| `archived` | `true` hides the habit | `false` |

### Check-ins

One list line per day, anywhere in the note's text. The line starts with the date; what follows says how the day went:

| Line | Meaning |
|---|---|
| `- 2026-12-15 ✅` | done |
| `- 2026-12-15 5` | an amount; done once it reaches the goal |
| `- 2026-12-15 ❌` | marked as missed |
| `- 2026-12-15 went for a run` | done, with a note |

Anything after the mark is a note. Several lines for the same day add up. Reps keeps the lines in date order and edits only the day it changes; the rest of the note is left alone.

### Streaks

- A streak counts due days done in a row. Days a habit isn't due (a Tuesday for `mon, wed, fri`) don't break it.
- For `N per week` habits, a streak counts weeks in which the habit was done N times.
- Today, or the current week, can only add to a streak. It doesn't break it before it's over.

## Focus log

Finished focus sessions are added to one note (`Focus log.md` by default), one line each:

```markdown
- 2026-12-15 09:00 - 09:25 🍅 25m read GRPO paper #learn
- 2026-12-15 20:00 - 21:10 ⏱ 60m PPO notes #learn
```

- Date, start and end time.
- 🍅 for a Pomodoro, ⏱ for the stopwatch.
- Minutes spent focused. This can be less than end minus start if the session was paused.
- The task's text, tags included.

Tags in the text are what the focus stats group time by. Lines can be added or fixed by hand; other text in the note is ignored.
