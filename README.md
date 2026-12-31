# Reps

**An [Obsidian](https://obsidian.md) plugin to plan your days, keep your habits and time your focus.**

Small, repeated steps for studying, working and training.

Obsidian is a free app for notes. Reps is a plugin you add to it, and it turns the tasks in your notes into a calendar. Write `read chapter 4 tomorrow at 18h` and it's on tomorrow's page at 18:00. Your habits and a focus timer are right there with it, so you don't need a separate app for each.

![A week in Reps, with today's habits on top and tasks in the hours below](images/planner.png)

- **Your notes stay yours.** Everything is saved as plain Markdown in your vault. If you stop using Reps, your tasks, habits and focus log are still there to read.
- **Free and offline.** No account, no subscription, no AI. Reps never connects to the internet.
- **Works with what you have.** Tasks use the format of the popular [Tasks](https://github.com/obsidian-tasks-group/obsidian-tasks) plugin, so tasks you already have with a date show up and your queries keep working. You don't need that plugin to use Reps.

## What you can do

### Add tasks in plain words

Type a task the way you'd say it. Reps finds the day, the time, the priority and the tags, and shows what it understood before you add it.

![The box for a new task, showing that it read tomorrow from 10:00 to 12:00, with the deadline on Friday](images/add-task.png)

### Sort your inbox with one tap

No time to think about the day? Add the task without one. When you're ready, go through those tasks one at a time and put each on **Today**, **Tomorrow** or **Later**. You see how much is already on each day before you choose.

![Sorting the inbox, one task at a time, with buttons for Today, Tomorrow and Later](images/inbox.png)

### Keep an eye on deadlines

The day you do something and the day it's due are two different things. Write `write essay tomorrow 10-12 due friday` and it's planned for tomorrow, with the deadline on Friday. What's due in the next seven days is at the top of the planner, with the days left and whether you've planned it yet. Moving a task never moves its deadline.

### See your days, weeks and months

The planner has **Day**, **3 days**, **Week**, **Month** and **Year** views. Drag over empty hours to plan something there, drag a task to move it, and tick it when it's done. Tasks you didn't get to wait in an **Overdue** box, and one click moves them all to today.

For the long run, look five years ahead and give a year up to three goals. Each week then shows what you've planned for them.

### Build habits

Every day, on some weekdays, a few times a week or every few days. Count things like pages or glasses of water, keep your streak going, and fill in a day you forgot to check in.

![Habits for today, with the streak and calendar of one habit](images/habits.png)

### Focus

A Pomodoro timer and a stopwatch. Tie a session to a task and you'll see how long you worked each day and on each tag.

![The focus timer, with the last seven days and time per tag](images/focus.png)

### Plan the note you're reading

Want to come back to a note? Choose **Plan this note** and add when, like `tomorrow 10-12`. The task links to the note, so Obsidian's backlinks show what you've planned and done on that topic, and each focus session you spent on it.

### Take it with you

Reps is made for phones and tablets too. The timer and your habits are one tap away in the planner. You can also put them on your Home Screen, or add a task from outside Obsidian with a shortcut or a launcher.

<img src="images/phone.png" alt="A day in Reps on a phone" width="280">

The pictures use a rose accent color. Reps follows yours, from Settings → Appearance.

## Install

Reps isn't in Obsidian's plugin list yet. Until it is, a plugin called [BRAT](https://github.com/TfTHacker/obsidian42-brat) installs it and keeps it up to date, on a computer and on a phone. You need Obsidian 1.5.7 or newer.

1. In Obsidian, open **Settings → Community plugins**. If they're off, choose **Exit Restricted mode** (**Turn on community plugins** in older versions).
2. Choose **Browse**, search for **BRAT**, then **Install** and **Enable** it.
3. Open **BRAT** in Settings and choose the **+** next to **Beta plugin list**.
4. Enter `simickajecka/reps`, choose **Latest version** in the list below it, then **Add plugin**.
5. Reps is on now. If you can't find it, check that it's turned on under Community plugins.

BRAT looks for new versions each time Obsidian starts, as long as **Auto-update plugins at startup** is on in its settings.

**Without BRAT**, on a computer: download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/simickajecka/reps/releases/latest) into `<your vault>/.obsidian/plugins/reps/`, restart Obsidian and turn on Reps under Community plugins.

### On iPhone and Android

Reps isn't an app of its own. It runs inside Obsidian, so get that first:

- **iPhone:** [Obsidian in the App Store](https://apps.apple.com/us/app/obsidian-connected-notes/id1557175442)
- **Android:** [Obsidian on Google Play](https://play.google.com/store/apps/details?id=md.obsidian)

From here it's the same on both:

1. Open Obsidian and create a vault, or open the one you have. Plugins are installed per vault.
2. Tap the sidebar button at the top left, then the gear icon. That's **Settings**. Follow the five steps above.
3. Go back to a note and pull down from the top of it. Type `reps` and pick **Reps: Add task** or **Reps: Open planner**.
4. To have them one tap away, open **Settings → Interface → Navigation**, choose **Add a command...** and add both. They're now at the bottom of the screen.

No **Navigation** there? Look for a **≡** button at the bottom right instead. Reps is in its menu.

Does your vault already sync to your phone? See [Installing on a phone](docs/guide.md#installing-on-a-phone).

## Your first five minutes

1. Press **Ctrl+P** (**Cmd+P** on a Mac, or pull down on an open note on a phone) and type `reps`. Everything Reps does is in that list. On a phone, you can also [put Reps at the bottom of the screen](#on-iphone-and-android).
2. Pick **Add task**, write `buy milk tomorrow at 17h` and press Enter.
3. Pick **Open planner**. Your task is on tomorrow. Drag over a few empty hours to plan something else (on a phone, hold first, then drag).
4. Add a task without a day, like `buy a notebook`. An inbox icon with a number shows up at the top left of the planner. Click it and choose a day.
5. Pick **New habit** and add one small thing you want to do every day.

The [guide](docs/guide.md) covers the rest: every view, habit goals, timer lengths, shortcuts and settings.

## Good to know

- Reps is new, so you may run into rough edges. If something doesn't work, [open an issue](https://github.com/simickajecka/reps/issues) and say what you did and which device you're on.
- The phone version has only been tested in Obsidian's phone mode on a computer so far. If something looks wrong on your phone, please [tell me](https://github.com/simickajecka/reps/issues).
- Reps doesn't send reminders. You see what's due when you open the planner.
- Reps doesn't sync by itself. Your tasks and habits are notes, so they sync with whatever syncs your vault.
- iOS pauses Obsidian when you leave it, so the focus timer can't ring then. The guide shows [how to set an alarm with a Shortcut](docs/guide.md#focus-timer).
- [FORMAT.md](FORMAT.md) describes exactly what Reps writes in your notes.

## What's next

- [ ] Sending tasks to a note by tag, like `#learn` to a learning note
- [ ] Repeating tasks from plain words (`every monday`)
- [ ] A place in Obsidian's plugin list
- [ ] **reps-agent**, a separate and optional set of skills for AI agents that plan your week from these tasks. Reps itself will never need AI.

## Development

```sh
npm install
npm run dev            # rebuild on every change
npm test               # dates, words, repeats and layout, in seconds
npm run test:obsidian  # Reps in a real Obsidian, in about a minute
npm run build          # typecheck + production bundle
npm run preview        # views in the browser with sample data, no Obsidian needed
```

The preview runs on http://localhost:5178 and fills the window; `?w=390&h=780` sets a size. Add `?view=habits` or `?view=focus` to see the other views.

Set `REPS_PLUGIN_DIR` to `<test vault>/.obsidian/plugins/reps` and every build is copied there. Reload the plugin in Obsidian to pick it up.

GitHub runs `npm test` on every push. `npm run test:obsidian` runs on your computer and needs Obsidian installed. It opens a separate copy with made-up notes in a temporary folder, uses Reps there with real clicks, and deletes the folder afterwards, so your own vaults aren't touched. Set `OBSIDIAN_PATH` if Obsidian isn't in its usual place. A test that fails leaves a picture in `tests/obsidian/failed`. So far these tests have only run on Windows.

When you fix a bug, add a test that fails without the fix.

To release, run both kinds of tests, then write what's new in [CHANGELOG.md](CHANGELOG.md) under the next version number and commit it. Then run `npm version patch` (or `minor`) and `git push --follow-tags`. The release workflow builds the plugin and creates a draft GitHub release with those notes and the files Obsidian needs. Publish the draft to make it available.

## License

[MIT](LICENSE). Reps includes [chrono-node](https://github.com/wanasit/chrono), also under the MIT license, to read dates.
