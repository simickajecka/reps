# Reps

Small, repeated steps for studying, working and training.

Add tasks in plain words on any device or from a shortcut link, and plan them in day, 3-day, week and month views. Reps saves them in the standard [Tasks](https://github.com/obsidian-tasks-group/obsidian-tasks) plugin format, so your queries, dashboards and other task plugins pick them up as usual.

No AI, no account, no network. Your tasks stay as plain Markdown in your vault.

## What it does

Type this into the **Add task** box:

```
read GRPO paper tomorrow !high #learn
```

and Reps adds this line to the end of your inbox note:

```markdown
- [ ] read GRPO paper #learn ⏫ ⏳ 2026-12-16
```

While you type, the date chip shows the day and time it found, so you can check before adding. The flag and tag buttons add a priority or a tag.

- **Add task** command and ribbon button, on desktop and mobile
- **A link that adds tasks** (`obsidian://reps-add?text=...`) for shortcuts and launchers on any platform
- **Open inbox** command

## Planner

**Open planner** shows every dated task in your vault on a calendar, with **Day**, **3 days**, **Week** and **Month** views.

- **Day, 3 days and Week** are an hour grid. A task with a time is a block as long as the task. Tasks without a time sit in the **All day** row on top. A line marks the current time.
- **Week** can also be a **grid**: a mini month and one box per day, like a paper week planner. Switch with the button left of the title.
- **Month** shows each day's tasks as bars, or as colored dots on a phone.
- A task sits on its scheduled date, or on its due date if it has no scheduled date.
- Click an empty slot to add a task at that time.
- On desktop, drag a block to another time or day, or drag its bottom edge to change how long it lasts (15 minute steps). Drag a task into the All day row to remove its time.
- Check tasks off on the bar. With the Tasks plugin installed, Reps uses it to do this, so repeating tasks get their next date and your Tasks settings apply.
- Right-click or long-press a task for Today, Tomorrow, Next week, Make all-day, priority and Open note.
- Open tasks from past days collect in an **Overdue** box above today, with **Move all to today**.
- Filter by tag, and show or hide completed tasks.
- Colors follow your accent color in Settings → Appearance. Tasks are tinted by priority: pink for high, orange for medium, blue for low and gray for none.

## Writing tasks

| You type | You get |
|---|---|
| `tomorrow`, `friday`, `in 3 days`, `next week`, `dec 20` | ⏳ scheduled date |
| `due friday`, `by dec 20` | 📅 due date |
| `at 9`, `18h`, `9:30`, `tomorrow 10-12`, `friday from 14 to 16` | start time, or start and end |
| `!highest` `!high` `!medium` `!low` `!lowest` (or `!h` `!m` `!l`) | 🔺 ⏫ 🔼 🔽 ⏬ priority |
| `#learn`, `#gym` | tags, kept where you wrote them |

A date without `due` or `by` becomes a **scheduled** date: the day you plan to do it. Save due dates for real deadlines.

Times go at the start of the task, the way the [Day Planner](https://github.com/ivan-lednev/obsidian-day-planner) plugin writes them, so both plugins read the same tasks:

```markdown
- [ ] 10:00 - 12:00 study PPO #learn ⏳ 2026-12-16
```

Reading dates is rule-based ([chrono-node](https://github.com/wanasit/chrono)) and runs on your device. A few rules keep normal words from turning into dates:

- Short day names (`mon`, `sat`, ...) only count after `on`, `by`, `due`, `next` or `this`, so "SAT exam" and "read sun tzu" stay as written.
- A month on its own ("review March notes") is not a date.
- A bare range like `10-12` only counts as hours right after a date, so "chapters 1-3" stays as written.
- Date words inside `#tags`, `[[links]]` and URLs are ignored.

## Quick capture from anywhere

Open this link to add a task without opening the box:

```
obsidian://reps-add?text=buy%20creatine%20tomorrow
```

The text must be URL-encoded. If you have more than one vault, add `&vault=Your%20Vault`. Without `text`, the link opens the **Add task** box.

- **iPhone and iPad:** in the Shortcuts app, use *Ask for Input* → *URL Encode* → *Open URLs* with `obsidian://reps-add?text=` followed by the encoded text. Put the shortcut on your Home Screen, the Action button or Back Tap.
- **Android:** any automation app that can open a URL, such as Tasker or HTTP Shortcuts.
- **Mac, Windows and Linux:** a launcher like Raycast or Alfred, or set a hotkey for *Reps: Add task* in Obsidian's hotkey settings.

## Settings

- **Inbox note**: where new tasks go. Default `Inbox.md`, created if it doesn't exist.
- **Task tag**: if the Tasks plugin uses a global filter such as `#task`, enter it and every new task gets it.
- **Add created date**: mark each task with the day it was added (➕).
- **Default view**: what the planner shows when it opens. Default Week.
- **Default task length**: how long a task with only a start time lasts in the grid, and how long a task added from a clicked slot is. Default 1 hour.
- **Week starts on**: Monday or Sunday.

## Install

Reps isn't in the community plugin list yet. Until it is:

- **With BRAT:** install the [BRAT](https://github.com/TfTHacker/obsidian42-brat) plugin and add `simickajecka/reps`.
- **By hand:** download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/simickajecka/reps/releases) into `<your vault>/.obsidian/plugins/reps/`, then turn on Reps under Settings → Community plugins.

The vault format Reps writes is described in [FORMAT.md](FORMAT.md).

## Roadmap

- [x] Planner with day, 3-day, week and month views
- [ ] Inbox view: sort new tasks with one tap (today, tomorrow, later)
- [ ] Send tasks to a note by tag, e.g. `#learn` to a learning note
- [ ] Recurring tasks from plain words (`every monday`)
- [ ] Submit to the community plugin list

## Development

```sh
npm install
npm run dev      # rebuild on every change
npm test
npm run build    # typecheck + production bundle
```

Set `REPS_PLUGIN_DIR` to `<test vault>/.obsidian/plugins/reps` and every build is copied there. Reload the plugin in Obsidian to pick it up.

To release: `npm version patch` (or `minor`), then `git push --follow-tags`. The release workflow builds the plugin and creates a draft GitHub release with the files Obsidian needs.

## Optional: AI companion

Reps never needs AI. If you want it, **reps-agent** (planned) will be a set of agent skills that plan your week from these tasks and quiz you on your notes. It will use the open SKILL.md format, so it works with cloud or local AI agents.

## License

[MIT](LICENSE)
