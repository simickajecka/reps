# Using Reps

Everything Reps can do, in detail. For a quick look at what it is and how to install it, see the [README](../README.md).

- [Getting started](#getting-started)
- [Adding tasks](#adding-tasks) and [writing them in plain words](#writing-tasks)
- [Sorting the inbox](#sorting-the-inbox)
- [Planner](#planner), [deadlines](#deadlines) and [goals for a year](#goals-for-a-year)
- [Habits](#habits)
- [Focus timer](#focus-timer)
- [Quick capture from anywhere](#quick-capture-from-anywhere) and [Home Screen links](#open-habits-or-the-timer-from-your-home-screen)
- [Settings](#settings)
- [Installing on a phone](#installing-on-a-phone)

## Getting started

New to Obsidian or to Reps? These steps take you through your first day.

### 1. Turn it on

[Install Reps](../README.md#install), then turn on **Reps** in Settings → Community plugins.

### 2. Open things

Everything in Reps opens from the command palette. Press **Ctrl+P** (**Cmd+P** on a Mac, or pull down on an open note on a phone), type `reps` and pick one:

| Command | What it does |
|---|---|
| **Reps: Add task** | Opens the box for a new task |
| **Reps: Plan this note** | Opens that box with a link to the open note |
| **Reps: Sort inbox** | Goes through the tasks that don't have a day yet |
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
- Tick the box on a task when it's done. Where a task is too narrow for a box, right-click it (long-press on a phone) and choose **Complete**.
- Click a task to change its text, day, time, deadline or priority, or to delete it.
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

- **Tasks:** the `Inbox` note, and any other note where you write tasks. Tasks you put off are in the `Later` note next to it.
- **Habits:** one note per habit in the `Habits` folder
- **Focus sessions:** the `Focus log` note
- **Goals for a year:** one note per year in the `Years` folder, like `Years/2027`

You can rename the inbox, the habits folder and the focus log in Settings → Reps.

### On iPhone and Android

Reps works the same on a phone or tablet. [Installing on a phone](#installing-on-a-phone) has the steps for putting it there.

- Pull down from the top of an open note and type `reps`. Everything Reps does is in that list.
- For one tap, put the parts you use at the bottom of the screen: **Settings → Interface → Navigation → Add a command...**, then **Reps: Open planner**, **Reps: Add task**, **Reps: Open habits** or **Reps: Open focus timer**. What doesn't fit goes in the **•••** menu there.
- That setting comes with Obsidian's native interface, which is on by default from iOS 26 and Android 12. If you don't have it, look for a **≡** button at the bottom right. Reps is in its menu.
- **iPad and Android tablets:** Reps is in the ribbon on the left, like on a computer.
- The **+** at the bottom right is Obsidian's own and makes a plain note, not a task.
- The timer opens as a panel from the right.
- The planner has buttons for the timer and your habits at the top right. While the timer runs, the time is there instead of its icon.
- [Put habits or the timer on your Home Screen](#open-habits-or-the-timer-from-your-home-screen) to get to them with one tap.
- Long-press a task or habit where desktop uses right-click.
- **iPhone:** iOS pauses Obsidian when you leave it, so the timer can't ring then. [Focus timer](#focus-timer) explains how a Shortcut can set an alarm instead.
- **Android:** Reps can't set an alarm there. If you leave Obsidian during a session, set a timer in your Clock app too.
- To add tasks without opening Obsidian, see [Quick capture from anywhere](#quick-capture-from-anywhere).

## Adding tasks

Type this into the **Add task** box:

```
read GRPO paper tomorrow !high #learn
```

and Reps adds this line to the end of your inbox note:

```markdown
- [ ] read GRPO paper #learn ⏫ ⏳ 2026-12-16
```

While you type, the date chip shows the day and time it found, so you can check before adding. The buttons next to it add a deadline (the alarm clock), a priority (the flag) or a tag.

- **Add task** command and ribbon button, on desktop and mobile
- **A link that adds tasks** (`obsidian://reps-add?text=...`) for shortcuts and launchers on any platform
- **Open inbox** command

### Planning a note

While you read a note you want to come back to, run **Plan this note**. The task box opens with a link to the note, and you add when, and what if you like:

```
[[Neural networks]] tomorrow 10-12
```

It's also in the note's own menu: the **⋮** button at the top right, or a right-click (long-press on a phone) on the note in the file list. On a phone, scroll that menu down a little. It works for PDFs and other files too.

The note then remembers the work you did on it. Run **Backlinks: Toggle backlinks in document**, and below the note you see every task that links to it, open and done. If you start a focus session on such a task, the session is there as well, with its minutes. If you rename the note, Obsidian updates the links.

## Sorting the inbox

A task you add without a day, like `buy creatine`, isn't on the calendar. The planner shows how many of them wait: the inbox icon with a number, at the top left. Click it, or run **Sort inbox**, and decide on them one at a time:

- **Today** or **Tomorrow** puts the task on that day. Each button shows how many tasks the day already has.
- **Later** is for tasks that can wait. It moves them to a `Later` note next to your inbox, out of sight but not deleted.
- **Another day** lets you pick a date.
- **Delete** removes the task. A task with lines under it can only be deleted in its note.
- **Undo** takes back the last decision, as many times as you need.

On a keyboard, press **1**, **2** or **3** for Today, Tomorrow or Later. You can close the box any time and go on later.

When the inbox is empty, **Look through Later** goes through the tasks you put off before, in the same way.

## Planner

**Open planner** shows every dated task in your vault on a calendar, with **Day**, **3 days**, **Week**, **Month** and **Year** views.

- **Day, 3 days and Week** are an hour grid. A task with a time is a block as long as the task. Tasks without a time sit in the **All day** row on top. A line marks the current time.
- **Week** can also be a **grid**: a mini month and one box per day, like a paper week planner. Switch with the button left of the title.
- **Month** shows each day's tasks as bars, as many as there's room for and a count of the rest, or as colored dots on a phone.
- **Year** shows all twelve months at once. Days with tasks are tinted, stronger the more there are. Click a day to open it, or a month's name to open the month. On a phone, tap a month.
- **Double-click Year** to see this year and the next four. The button then says **5-year**; double-click it again to get back to one year. They're on one line, colored as far as today, with an orange ring at the deadline of each goal. Slide up or down along the line to choose a month, and let go to open it. Slide far to the side, or press Esc, to cancel. Click a year to open it. To see the months and the names of your goals, spread two fingers on the line (or pinch on a trackpad). Then scroll through it with one finger, and tap a month to open it. Pinch to get all five years back.
- On a trackpad, swipe sideways with two fingers over the calendar to move **Day, 3 days and Week** by one day per swipe. With a mouse, hold Shift and turn the wheel. In **Month**, swipe up or down, or turn the wheel, to change the month, and in **Year** to change the year. In the week **grid** that goes to the next or previous 7 days. The arrows still move a whole view, and **Today** puts the week back on its usual first day.
- A task sits on the day it's planned for (its scheduled date), or on its deadline if it isn't planned yet.
- The timer and habit buttons at the top right open those. With the habits open, there's one to go back to the planner.
- Drag over empty hours to pick a time from start to end, then write the task for it. A click picks one slot of the default length. In **Week** and **3 days**, drag sideways as well to put the task at the same time on every day you cross.
- To pick whole days, drag through them in **Month**, **Year** or the week **grid**. In the hour view, drag along the day names or the All day row. For days that aren't next to each other, hold Ctrl (Cmd on a Mac) and click them; the task box opens when you let go. Keep holding it while you click the arrows to add days from other weeks or months. Then write a task and it's added once on each day. A time you type, like `gym at 18h`, goes on every day.
- On a phone, hold for a moment and then drag to pick hours or days. While days are picked, tap to add or remove more.
- To cancel, press Esc while you drag. To close the task box, click outside it, press Esc or use its ×. Picked days are cleared by clicking beside the days, with Esc, or with the × in the bar at the bottom.
- On desktop, drag a block to another time or day, or drag its bottom edge to change how long it lasts (15 minute steps). Esc puts it back while you drag. Drag a task into the All day row to remove its time.
- Tick a task's box to finish it. A narrow task has no box, for example in **Week** on a phone. Right-click or long-press it and choose **Complete**, or open the day. With the Tasks plugin installed, Reps uses it to do this, so repeating tasks get their next date and your Tasks settings apply.
- Click a task to edit its text, day, time, deadline and priority, delete it, or open its note. The text is saved as you write it, so a word like `Friday` doesn't move the task. A task with lines under it can only be deleted in its note.
- Right-click or long-press a task for Edit, Complete, Today, Tomorrow, Next week, Make all-day, Remove date, priority, Start focus and Open note.
- Open tasks from past days collect in an **Overdue** box above today, with **Move all to today**. With more than 20 it asks first.
- Filter by tag, and show or hide completed tasks.
- Colors follow your accent color in Settings → Appearance. Tasks are tinted by priority: pink for high, orange for medium, blue for low and gray for none.

### Deadlines

A task can have a day you plan to do it (⏳) and a deadline (📅). Write both, like `write essay tomorrow 10-12 due friday`, or set them when you click a task.

- **Deadlines** at the top of the planner lists what's due in the next seven days, the closest first, with the days left. It's there in Day, 3 days and Week when today is in view.
- **Not planned** means the task has a deadline but no day to do it. Drag it onto a day or some hours, or click it and set a day.
- On the calendar, a task with a close deadline says how many days are left, and comes first among the tasks without a time. Where there's little room it's a dot: orange for the next seven days, red for today, tomorrow and late.
- Moving a task, also with **Move all to today**, only changes the day you do it. The deadline changes only when you edit it.
- If you type an hour for the deadline as well, like `write essay tomorrow due friday 18:00`, it stays in the text as "by 18:00". The time in front of a task is when you do it.

### Goals for a year

Double-click a year in the five-year view (double-tap on a phone) and write up to three things you want to finish that year, each with a tag and a deadline. Each is an orange ring on the line, and its name shows when you slide to that month. When it's done, the ring is filled and gray.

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

Use **New habit**, or make the note yourself. The format is in [FORMAT.md](../FORMAT.md#habits).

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
| `due friday`, `by dec 20`, `deadline jan 5` | 📅 due date |
| `tomorrow 10-12 due friday` | both: the day to do it and the deadline |
| `at 9`, `18h`, `9:30`, `tomorrow 10-12`, `friday from 14 to 16` | start time, or start and end |
| `!highest` `!high` `!medium` `!low` `!lowest` (or `!h` `!m` `!l`) | 🔺 ⏫ 🔼 🔽 ⏬ priority |
| `#learn`, `#gym` | tags, kept where you wrote them |

A date without `due`, `by` or `deadline` becomes a **scheduled** date: the day you plan to do it. Save due dates for real deadlines.

Times go at the start of the task, the way the [Day Planner](https://github.com/ivan-lednev/obsidian-day-planner) plugin writes them, so both plugins read the same tasks:

```markdown
- [ ] 10:00 - 12:00 study PPO #learn ⏳ 2026-12-16
```

Reading dates is rule-based ([chrono-node](https://github.com/wanasit/chrono)) and runs on your device. A few rules keep normal words from turning into dates:

- Short day names (`mon`, `sat`, ...) only count after `on`, `by`, `due`, `next` or `this`, so "SAT exam" and "read sun tzu" stay as written.
- A month on its own ("review March notes") is not a date.
- A bare range like `10-12` only counts as hours right after a date, so "chapters 1-3" stays as written.
- Date words inside `#tags`, `[[links]]` and URLs are ignored.
- Words like `every monday` stay in the text, because Reps doesn't set up repeating tasks yet. To repeat a task, use the Tasks plugin.
- A task ends at midnight at the latest: `tomorrow 22-24` and `tomorrow 23-1` both end at 23:59.

## Quick capture from anywhere

Open this link to add a task without opening the box:

```
obsidian://reps-add?text=buy%20creatine%20tomorrow
```

The text must be URL-encoded. If you have more than one vault, add `&vault=Your%20Vault`. Without `text`, the link opens the **Add task** box.

- **iPhone and iPad:** in the Shortcuts app, use *Ask for Input* → *URL Encode* → *Open URLs* with `obsidian://reps-add?text=` followed by the encoded text. Put the shortcut on your Home Screen, the Action button or Back Tap.
- **Android:** any automation app that can open a URL, such as Tasker or HTTP Shortcuts.
- **Mac, Windows and Linux:** a launcher like Raycast or Alfred, or set a hotkey for *Reps: Add task* in Obsidian's hotkey settings.

### Open habits or the timer from your Home Screen

These links open a part of Reps:

| Link | Opens |
|---|---|
| `obsidian://reps-planner` | the planner |
| `obsidian://reps-habits` | your habits |
| `obsidian://reps-focus` | the focus timer |
| `obsidian://reps-focus?start=pomo` | the timer, and starts a pomo |
| `obsidian://reps-focus?start=stopwatch` | the timer, and starts the stopwatch |

A session that's already running goes on. With more than one vault, add `?vault=Your%20Vault`, or `&vault=Your%20Vault` after `start`.

**On iPhone and iPad:**

1. In the Shortcuts app, tap **+** and add the action **Open URLs**.
2. Enter one of the links, like `obsidian://reps-habits`.
3. Name the shortcut and choose **Add to Home Screen** from its menu.

It also works with the Action button and Back Tap. On Android, a shortcut app that can open a link does the same.

## Settings

- **Inbox note**: where new tasks go. Default `Inbox.md`, created if it doesn't exist.
- **Task tag**: if the Tasks plugin uses a global filter such as `#task`, enter it and every new task gets it.
- **Add created date**: mark each task with the day it was added (➕).
- **Color scheme**: light or dark for Reps only, while the rest of Obsidian stays as it is. Default is the same as Obsidian. Right-click menus and the bars around Reps stay Obsidian's.
- **Default view**: what the planner shows when it opens. Default Week.
- **Default task length**: how long a task with only a start time lasts in the grid, and how long a task added from a clicked slot is. Default 1 hour.
- **Week starts on**: Monday or Sunday.
- **Show habits in planner**: today's habits above the planner. Default on.
- **Habits folder**: where habit notes live. Default `Habits`.
- **Focus log note**: where focus sessions are logged. Default `Focus log.md`.
- **Focus length, Short break, Long break, Long break after**: default 25, 5 and 15 minutes, with a long break after 4 sessions.
- **Sound**: a chime when a phase ends.
- **iPhone and iPad: run a Shortcut**: see [Focus timer](#focus-timer).

## Installing on a phone

Get Obsidian from the [App Store](https://apps.apple.com/us/app/obsidian-connected-notes/id1557175442) on iPhone or from [Google Play](https://play.google.com/store/apps/details?id=md.obsidian) on Android, and create or open a vault. Then follow the steps in the [README](../README.md#install). They're the same on both. Settings is the gear icon in the left sidebar, which opens with the button at the top left.

**If your vault already syncs between devices**, Reps comes along with it, and you don't need BRAT on the phone:

- **Obsidian Sync:** turn on **Installed community plugins** and **Active community plugin list** in Settings → Sync, on both devices.
- **iCloud Drive** (iPhone and iPad): the plugin is in the vault's `.obsidian` folder, which syncs with the rest of the vault.

Then check that Reps is turned on under Community plugins on the phone.

Copying the files over by hand doesn't work well on iOS, because the Files app hides the `.obsidian` folder.

Reps keeps nothing outside your notes. To see the same tasks, habits and focus log on your phone and your computer, the vault itself has to sync, with Obsidian Sync, iCloud Drive or another sync app.
