# Reps

Small, repeated steps for studying, working and training.

Add tasks in plain words on any device or from a shortcut link, and plan them in day, 3-day, week and month views. Keep habits with streaks, and track focus time with a Pomodoro timer. Reps saves tasks in the standard [Tasks](https://github.com/obsidian-tasks-group/obsidian-tasks) plugin format, so your queries, dashboards and other task plugins pick them up as usual.

No AI, no account, no network. Your tasks stay as plain Markdown in your vault.

## Getting started

New to Obsidian or to Reps? These steps take you through your first day.

### 1. Turn it on

Install Reps (see [Install](#install)), then turn on **Reps** in Settings → Community plugins.

### 2. Open things

Everything in Reps opens from the command palette. Press **Ctrl+P** (**Cmd+P** on a Mac, or pull down on an open note on a phone), type `reps` and pick one:

| Command | What it does |
|---|---|
| **Reps: Add task** | Opens the box for a new task |
| **Reps: Open planner** | Opens your calendar |
| **Reps: Open habits** | Opens today's habits |
| **Reps: New habit** | Opens the form for a new habit |
| **Reps: Open focus timer** | Opens the Pomodoro timer |
| **Reps: Start, pause or resume focus** | Controls the timer without opening it |
| **Reps: End focus session** | Stops the timer |
| **Reps: Open inbox** | Opens the note new tasks go to |

The **ribbon** has buttons for the most used ones. That's the strip of icons on the left edge of the window: a calendar for the planner, a list with a + for a new task, a target for habits and a timer for focus. If you don't see it, turn on Settings → Appearance → **Show ribbon**.

To open something with one key, give its command a hotkey in Settings → Hotkeys.

### 3. Add a task

Run **Add task** and write the task the way you'd say it:

```
read chapter 3 tomorrow at 18h #learn
```

Press Enter. Reps adds it to your `Inbox` note with the date and time filled in. The date chip in the box shows the day and time it read, so you can fix the words before you press Enter. There are more examples in [Writing tasks](#writing-tasks).

### 4. Plan your day

Run **Open planner**. Your task is on tomorrow at 18:00.

- Switch between **Day**, **3 days**, **Week**, **Month** and **Year** with the buttons on top.
- Drag over empty hours, say from 10 to 12, and write what you'll do then. Drag sideways too and it goes on each of those days. On a phone, hold first and then drag.
- In **Week** and **Month**, drag through days to put the same task on all of them. Or hold Ctrl (Cmd on a Mac), click the days you want and let go.
- On desktop, drag a task to move it, or drag its bottom edge to make it longer.
- Tick the box on a task when it's done.
- Click a task to change its text, day, time or priority, or to delete it.
- Right-click a task (long-press on a phone) to move it to today or tomorrow, change its priority or start a focus session on it.

### 5. Start a habit

Run **Open habits** and press **+**. Give the habit a name and an icon, and say how often: every day, on some weekdays, a few times a week or every few days. If you count something, like glasses of water or pages, set a goal too.

Each day, tap the circle next to a habit to check it in. With a goal, each tap adds one. The 🔥 number is your streak: the due days you did in a row. Tap a habit to see its calendar, where you can fill in or fix past days.

### 6. Focus with the timer

Run **Open focus timer**.

1. Press **Pick a task** if you want to tie the session to a task. You can skip this.
2. Press **Start**. You get 25 minutes of focus.
3. When it ends, press **Start break** for a 5 minute break, then **Start focus** for the next round. After 4 rounds the break is longer. The dots under the timer count the rounds.
4. For other lengths, like 50 minutes of focus and 10 of rest, click the small round button at the top right of the timer.

Choose **Stopwatch** instead of **Pomo** when you don't want a set length. Each session is saved in your `Focus log` note. The stats next to the timer show your focus time today, over the last 7 days and per tag.

### Where your things are saved

Reps keeps everything as plain notes in your vault, so you can read and edit them yourself, and they sync like any other note.

- **Tasks:** the `Inbox` note, and any other note where you write tasks
- **Habits:** one note per habit in the `Habits` folder
- **Focus sessions:** the `Focus log` note
- **Goals for a year:** one note per year in the `Years` folder, like `Years/2027`

You can rename the first three in Settings → Reps.

### On iPhone and iPad

Reps works the same on a phone or tablet. [Install](#iphone-and-ipad) has the steps for putting it there.

- Pull down on an open note to get the command palette.
- Long-press a task or habit where desktop uses right-click.
- iOS pauses Obsidian when you leave it, so the timer can't ring then. [Focus timer](#focus-timer) explains how a Shortcut can set an alarm instead.
- To add tasks without opening Obsidian, see [Quick capture from anywhere](#quick-capture-from-anywhere).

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

**Open planner** shows every dated task in your vault on a calendar, with **Day**, **3 days**, **Week**, **Month** and **Year** views.

- **Day, 3 days and Week** are an hour grid. A task with a time is a block as long as the task. Tasks without a time sit in the **All day** row on top. A line marks the current time.
- **Week** can also be a **grid**: a mini month and one box per day, like a paper week planner. Switch with the button left of the title.
- **Month** shows each day's tasks as bars, as many as there's room for and a count of the rest, or as colored dots on a phone.
- **Year** shows all twelve months at once. Days with tasks are tinted, stronger the more there are. Click a day to open it, or a month's name to open the month. On a phone, tap a month.
- **Double-click Year** to see this year and the next four. The button then says **5-year**; double-click it again to get back to one year. Click a year to open it. Or press and hold a year to choose a month: a wheel appears that you drag left or right, with a tick for each month. Let go to open it. Slide far up or down, or press Esc, to cancel.
- On a trackpad, swipe sideways with two fingers over the calendar to move **Day, 3 days and Week** by one day per swipe. With a mouse, hold Shift and turn the wheel. In **Month**, swipe up or down, or turn the wheel, to change the month, and in **Year** to change the year. In the week **grid** that goes to the next or previous 7 days. The arrows still move a whole view, and **Today** puts the week back on its usual first day.
- A task sits on its scheduled date, or on its due date if it has no scheduled date.
- Drag over empty hours to pick a time from start to end, then write the task for it. A click picks one slot of the default length. In **Week** and **3 days**, drag sideways as well to put the task at the same time on every day you cross.
- To pick whole days, drag through them in **Month**, **Year** or the week **grid**. In the hour view, drag along the day names or the All day row. For days that aren't next to each other, hold Ctrl (Cmd on a Mac) and click them; the task box opens when you let go. Keep holding it while you click the arrows to add days from other weeks or months. Then write a task and it's added once on each day. A time you type, like `gym at 18h`, goes on every day.
- On a phone, hold for a moment and then drag to pick hours or days. While days are picked, tap to add or remove more.
- To cancel, press Esc while you drag. To close the task box, click outside it, press Esc or use its ×. Picked days are cleared by clicking beside the days, with Esc, or with the × in the bar at the bottom.
- On desktop, drag a block to another time or day, or drag its bottom edge to change how long it lasts (15 minute steps). Drag a task into the All day row to remove its time.
- Check tasks off on the bar. With the Tasks plugin installed, Reps uses it to do this, so repeating tasks get their next date and your Tasks settings apply.
- Click a task to edit its text, day, time and priority, delete it, or open its note. The text is saved as you write it, so a word like `Friday` doesn't move the task. A task with lines under it can only be deleted in its note.
- Right-click or long-press a task for Edit, Today, Tomorrow, Next week, Make all-day, priority and Open note.
- Open tasks from past days collect in an **Overdue** box above today, with **Move all to today**.
- Filter by tag, and show or hide completed tasks.
- Colors follow your accent color in Settings → Appearance. Tasks are tinted by priority: pink for high, orange for medium, blue for low and gray for none.

### Goals for a year

Double-click a year in the five-year view (double-tap on a phone) and write up to three things you want to finish that year, each with a tag and a deadline. They show under the year.

**Week** then shows them on top, with the time left and what that week does for each: its tasks and focus time with the same tag. A goal nothing is planned for comes first. Press its **+** to add a task for it, or click the goal to edit it. Tick it when you've reached it. Once a year has no open goals, Week shows the next year's.

The deadlines are on the calendar too, marked with a flag.

## Habits

**Open habits** lists what's due today, grouped by morning, afternoon, evening and anytime. Tap the circle to check in.

- **Repeat:** every day, on set weekdays, a number of times a week (any days), or every few days.
- **Goals:** a habit can have an amount, like 8 glasses or 30 pages. Each tap adds one, and a ring fills toward the goal. Right-click or long-press to set the amount directly or add a note.
- **Streaks:** due days done in a row, or weeks for weekly habits. Today doesn't break a streak before the day is over.
- **Details:** current and best streak, days done, this month's rate, a calendar to fill in or fix past days, and your notes.
- The week strip on top shows how much of each day you did. Pick a past day to check in late.
- Today's habits also show above the planner, so you can check them off there.

Each habit is a note in the `Habits` folder, with its check-ins as plain lines:

```markdown
---
repeat: 3 per week
icon: "🏋️"
---
- 2026-12-14 ✅ legs
- 2026-12-15 ✅
```

Use **New habit**, or make the note yourself. The format is in [FORMAT.md](FORMAT.md#habits).

## Focus timer

**Open focus timer** shows a Pomodoro timer, with a stopwatch for open-ended work.

- **Pomo:** 25 minutes of focus, then a 5 minute break, and a 15 minute long break after every fourth. Change them with the small round button beside the timer, which has 25/5, 45/15 and 50/10, long breaks of 15 to 30 minutes, and how many sessions come before one. Settings has more lengths.
- Pick a task to focus on, or right-click a task in the planner and choose **Start focus**. Habits have it too.
- Each session is added as one line to a **Focus log** note:

  ```markdown
  - 2026-12-15 09:00 - 09:25 🍅 25m read GRPO paper #learn
  ```

  Sessions you end before 5 minutes aren't logged.
- **Stats:** pomos and focus time today, the last 7 days as bars, and time per tag. Tag your tasks and you'll see where your study hours go.
- On desktop the time left shows in the status bar, and a notification and chime mark the end of each phase.
- The timer keeps wall-clock time. If you close Obsidian mid-session, it catches up when you come back, and a session that ended meanwhile is logged at its real end time.

**On iPhone and iPad**, iOS pauses Obsidian when you switch apps or lock the phone, so Reps can't ring when a pomo ends. The timer is still right when you come back. To get an alarm while the phone is locked, let a Shortcut start the system timer:

1. In the Shortcuts app, make a shortcut named **Focus timer** with one action: *Start Timer* for *Shortcut Input* minutes.
2. In Reps settings, enter `Focus timer` under **iPhone and iPad: run a Shortcut**.

Each time a pomo or break starts, Reps runs the shortcut with the minutes left. Pausing in Reps doesn't pause the system timer.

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
- **Show habits in planner**: today's habits above the planner. Default on.
- **Habits folder**: where habit notes live. Default `Habits`.
- **Focus log note**: where focus sessions are logged. Default `Focus log.md`.
- **Focus length, Short break, Long break, Long break after**: default 25, 5 and 15 minutes, with a long break after 4 sessions.
- **Sound**: a chime when a phase ends.
- **iPhone and iPad: run a Shortcut**: see [Focus timer](#focus-timer).

## Install

Reps isn't in the community plugin list yet. Until it is, install it with [BRAT](https://github.com/TfTHacker/obsidian42-brat), a plugin that installs other plugins from their latest release on GitHub and keeps them up to date. The steps are the same on a phone and a computer.

### iPhone and iPad

1. In Obsidian, open the vault you want Reps in.
2. Open **Settings**, the gear icon in the left sidebar.
3. Go to **Community plugins** and tap **Turn on community plugins**.
4. Tap **Browse**, search for **BRAT**, tap **Install**, then **Enable**.
5. Back in Settings, open **BRAT**. It's listed under Community plugins at the bottom. Tap **Add beta plugin**.
6. Enter `simickajecka/reps` and tap **Add plugin**. Leave **Enable after installing** on.
7. Check that **Reps** is turned on under Community plugins → Installed plugins.

Pull down on an open note, type `reps`, and pick a command. [Getting started](#getting-started) shows what to do first.

To get new versions without asking, turn on **Auto-update plugins at startup** in BRAT's settings.

**If your vault already syncs between devices**, Reps comes along with it, and you don't need BRAT on the phone:

- **Obsidian Sync:** turn on **Installed community plugins** and **Active community plugin list** in Settings → Sync, on both devices.
- **iCloud Drive:** the plugin is in the vault's `.obsidian` folder, which syncs with the rest of the vault.

Then check that Reps is turned on under Community plugins on the phone.

Copying the files over by hand doesn't work well on iOS, because the Files app hides the `.obsidian` folder.

Reps keeps nothing outside your notes. To see the same tasks, habits and focus log on your phone and your computer, the vault itself has to sync, with Obsidian Sync, iCloud Drive or another sync app.

### Windows, Mac and Linux

- **With BRAT:** follow the same steps as on the iPhone.
- **By hand:** download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/simickajecka/reps/releases) into `<your vault>/.obsidian/plugins/reps/`, then turn on Reps under Settings → Community plugins.

The vault format Reps writes is described in [FORMAT.md](FORMAT.md).

## Roadmap

- [x] Planner with day, 3-day, week and month views
- [x] Habits with streaks
- [x] Focus timer with a focus log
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
npm run preview  # views in the browser with sample data, no Obsidian needed
```

The preview runs on http://localhost:5178 and fills the window; `?w=390&h=780` sets a size. Add `?view=habits` or `?view=focus` to see the other views.

Set `REPS_PLUGIN_DIR` to `<test vault>/.obsidian/plugins/reps` and every build is copied there. Reload the plugin in Obsidian to pick it up.

To release: `npm version patch` (or `minor`), then `git push --follow-tags`. The release workflow builds the plugin and creates a draft GitHub release with the files Obsidian needs.

## Optional: AI companion

Reps never needs AI. If you want it, **reps-agent** (planned) will be a set of agent skills that plan your week from these tasks and quiz you on your notes. It will use the open SKILL.md format, so it works with cloud or local AI agents.

## License

[MIT](LICENSE)
