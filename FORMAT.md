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

Reps writes a due date only when the input says `due` or `by`.

## Inbox

New tasks go to the end of one inbox note (`Inbox.md` by default). The inbox holds tasks that aren't sorted yet. Sorting a task means giving it a date or priority, or moving it into the note it belongs to.

## Tags

Tags are kept in the description where they were typed. Reps doesn't require any particular tags. A suggested set for areas of life:

- `#learn`: things to read, watch or try
- `#study`: courses and exams
- `#work`
- `#gym`

If the Tasks plugin uses a global filter (for example `#task`), every task carries that tag too.
