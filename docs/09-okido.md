<!-- Kept from okido-package/INSTRUCTIONS.md (owner's package, 12 Dec 2026). The line list, tokens and
reference images are in design/okido/. Owner's decisions on 12 Dec 2026:
- Build step by step: one phase at a time, owner checks each before the next.
- A3 ("due tomorrow") is skipped: tasks have no due date. Items 13, 14 and 15 get the data they need
  recorded from now on (step last ticked, date into Someday, times moved to tomorrow).
- A1 ("{n} lines are still free today.") is dropped (owner, 12 Dec 2026): Okido never shows it. With
  nothing else to say, Today shows no Okido line.
- The Claude connection is renamed to Okido too (server texts and connector name).
- The web, laptop and tablet designs get Okido as well (design only for now).
Places where "Daily 10" stays on purpose: the bundle identifier (com.rindertdalstra.daily10), the Expo
slug and project (daily-10), the link scheme (daily10://), the database file (daily10.db), the server
address (daily-10-kg7j.onrender.com), the app's sign-in client id (daily-10-app), and code comments. -->

# Okido: implementation instructions for Claude Code

This package adds **Okido**, a small helper character, to the existing to-do app that is currently called Daily 10, and renames the app to Okido. Everything in it was designed and approved by the owner, Rindert. Build what is described here and nothing more.

Read this whole file before you change anything.

## What is in this package

| Path | What it is |
|---|---|
| `INSTRUCTIONS.md` | This file |
| `okido-lines.json` | Every place Okido appears: trigger, mood, text, action, phase and a pointer to its reference image. This is the source of truth for copy and triggers |
| `design-tokens.json` | Colours, sizes, fonts and spacing as values |
| `assets/app-icon/okido-app-icon-1024.png` | The app icon, 1024 × 1024, square corners |
| `assets/3d/master-2048/` | Six 3D characters, 2048 × 2048, transparent background |
| `assets/3d/app-600/` | The same six at 600 × 600, sized for use in the app |
| `assets/flat/svg/` | Six flat characters and the dark calm tile, as vectors |
| `assets/flat/png/` | The same as 432 × 432 PNGs, in case vectors are awkward in this stack |
| `reference/` | Eight images of the approved design. Match these |

The design canvas, for the owner: https://claude.ai/artifact/7RuVjqYzasTTD9teqJERkQ

## How to work

1. **Look first.** Explore the repository before writing code. Find the stack, the Today card, the tick toast, the task sheet, the Later screens (Next, Someday, Projects), the project card, the weekly review, the milestone card, the delete dialog for repeating tasks and the welcome screen.
2. **Report, then wait.** Tell the owner in plain language what you found, which items in `okido-lines.json` map cleanly onto existing code, and which ones need data that does not exist yet (see "Data some items need"). Wait for his go before phase 1.
3. **One phase at a time.** After each phase, stop, say what changed and how to see it in the app, and wait for his go. Commit per phase.
4. **Reuse.** Use the app's existing components, fonts, colours and spacing. The values in `design-tokens.json` were read from the app's own design, so they should match what is already in the code. If the code differs, the code's existing values win and you tell the owner.
5. **Plain language.** The owner does not code. Explain choices and problems without jargon.

## Hard rules

These come straight from the owner. Do not bend them.

1. **The Today card stays exactly as it is.** Okido never appears inside the card and never changes its rows, spacing or behaviour.
2. **One line, never two.** An Okido line is a single line of text that never wraps. Limits: 32 characters with an action, 44 without, 12 for an action label. If a filled-in text is too long, shorten the task name with an ellipsis.
3. **One message at a time.** At most one Okido line is visible on a screen. On Today, pick it with the priority order in `okido-lines.json` (`today_line_priority`).
4. **Okido speaks only when the app is open.** No push notifications, no badges, no lock-screen text, no widgets.
5. **No interruptions.** No pop-ups or modals of Okido's own. Okido lives in a line, in a toast that follows the user's own action, or inside a sheet or dialog the user already opened.
6. **About the task, never about the person.** Use the copy in `okido-lines.json` as written. Do not add streak pressure, guilt, exclamation marks or emoji.
7. **Size decides the version.** Below 96 points use the flat character. At 96 points and above use the 3D character.
8. **Do not change the bundle identifier, the signing setup or the data.** The rename changes the display name and the texts only, so the TestFlight build and the user's tasks carry on.
9. **A long card is fine.** There is no message about having more than ten lines.

## The six moods

| Mood | Colour | Meaning | Flat file | 3D file |
|---|---|---|---|---|
| calm | `#FFFDF8` | Here to help | `okido-flat-calm.svg` | `okido-3d-calm.png` |
| happy | `#E9BC4E` | Going to plan | `okido-flat-happy.svg` | `okido-3d-happy.png` |
| alert | `#A994C8` | Watch out | `okido-flat-alert.svg` | `okido-3d-alert.png` |
| fedup | `#D4674F` | Parked or not moving, needs picking up | `okido-flat-fedup.svg` | `okido-3d-fedup.png` |
| unimpressed | `#A9AE62` | You keep avoiding it | `okido-flat-unimpressed.svg` | `okido-3d-unimpressed.png` |
| sad | `#8DAECB` | Something slipped | `okido-flat-sad.svg` | `okido-3d-sad.png` |

The calm flat character is card white, so it disappears on the app's cream background. On light surfaces use `okido-flat-calm-tile.svg` (the same character on a dark rounded tile). On dark surfaces, such as the toast, use `okido-flat-calm.svg`.

When several messages apply on Today, the order is alert, then sad, then calm, as listed in `today_line_priority`. Happy only ever follows something the user just did.

## The four forms

Every appearance of Okido is one of these. Build each once as a reusable component.

### 1. The line

One row under the Today card, or above a list on Later. See `reference/03-today-four-moments.png`.

- Layout, left to right: the flat character, the sentence, an optional action.
- The row starts flush with the card's left edge and ends flush with its right edge.
- The character sits in a 30 point column. The sentence starts 43 points from the card's left edge, which is exactly where the task text in the card starts.
- Sentence: Newsreader, 16 points, colour `#3A352E`, one line, no wrapping.
- Action: Instrument Sans, 14 points, semibold, colour `#34503A`, tap target at least 44 points high.
- Row height at least 44 points. 12 points of space between the card and the row.
- The line appears and disappears without animation beyond the app's standard fade. It goes away by itself when its trigger is no longer true.
- Tapping the action does what `okido-lines.json` says for that item.

### 2. The toast

The existing tick toast, with Okido in place of the green circle. See `reference/03-today-four-moments.png`, phone 2.

- Keep the toast's existing size, position, timing and text styles.
- Flat character at 40 points, on the left, vertically centred on the two text lines.

### 3. The panel

A small box inside a sheet or dialog the user already opened. See `reference/07-alert-and-fedup-11-to-14.png`, phone 1.

- Background `#FFFDF8`, corner radius 10, padding 14.
- Row 1: flat character at 34 points and the sentence (Newsreader, 17 points, one line), centred on each other.
- Row 2: the buttons, side by side, equal width, spanning the full width of the box, 48 points high, 8 points apart. The primary one is filled `#25221D` with `#FFFDF8` text; the other is outlined.

### 4. Large, in 3D

For empty lists and finished things. See `reference/06-happy-6-to-9.png`.

- Use the files in `assets/3d/app-600/`. They have transparent backgrounds and identical framing, so they can be swapped without anything moving.
- Sizes are in `okido-lines.json` (`size_pt`).
- Title: Newsreader, 22 to 28 points as in the reference. Subtext: Instrument Sans, 15 points, `#4B453C`.
- In an empty list, the next step comes first: if the item has an action, show its button.

## Using the image files

- **Flat files have built-in margin.** The body is centred in the image and the tick on the head sticks out above it, so centring the image centres the body on the text next to it. Because of the margin, draw the image 1.2 times the size named in this file: a "30 point" character is a 36 point image, 34 becomes 41, 40 becomes 48.
- **The tile file has no margin.** Draw `okido-flat-calm-tile.svg` at the named size (28 points in a line).
- **3D files** are drawn at the size named, with no correction.
- **App icon:** use `okido-app-icon-1024.png` for every icon size the platform asks for. Do not round the corners yourself.
- Give every Okido image an accessibility label from the mood, for example "Okido, happy". Where Okido sits next to a sentence that already says everything, hide the image from screen readers.

## Phases

Each item in `okido-lines.json` has a `phase`. Build in this order.

| Phase | What | Items |
|---|---|---|
| 1 | Foundation: add the assets, build the four components, set the new app icon, change the display name to Okido, update the welcome screen | A9 |
| 2 | Today: the line with its priority order, and the toasts | A2, A3, A4, 1, 2, 3, 4, 6, 17, 18 |
| 3 | Later and projects | A5, A6, 7, 8, 9, 13, 14 |
| 4 | Sheets and dialogs | 11, 12, 15 |
| 5 | Weekly review and milestone | A7, A8, 16 |
| 6 | Optional: first-days tips | 5 |

### The rename, in phase 1

- Change the name shown under the icon and in the app to **Okido**.
- Replace "Daily 10" with "Okido" in all user-facing text, including the welcome screen title.
- Keep the bundle identifier, the project and target names, the database, and the name of the Claude connection as they are, unless the owner asks otherwise. List for him any place where "Daily 10" remains on purpose.

## Data some items need

Check whether the app already stores these. If not, tell the owner what would need adding before you build the item, and let him decide.

| Item | Needs |
|---|---|
| A3 | A due date on a task |
| 2 | A mark on tasks added through the Claude connection, and when the app was last opened |
| 4 | When the app was last opened |
| 13 | When a project step was last ticked |
| 14 | When an item entered Someday |
| 15 | How many times a task was moved to tomorrow |
| 16 | Planned days per week for a habit |
| 18 | The result of the last sync |

## Checking your work

Before you call a phase done, check each of these in the running app and say that you did:

- [ ] The Today card looks and behaves exactly as before.
- [ ] No Okido line wraps to a second line, also with a long task name and with larger system text size.
- [ ] Never more than one Okido line on a screen.
- [ ] The line's sentence starts at the same horizontal position as the task text in the card.
- [ ] Okido's body is vertically centred on the text beside it.
- [ ] Panel buttons span the full width of the panel.
- [ ] Each action does what `okido-lines.json` says, and the line disappears afterwards.
- [ ] Every screen matches its image in `reference/`.
- [ ] No new notifications, badges or pop-ups.
- [ ] The app still opens with the user's existing tasks.

## Not included, on purpose

- Any message about having more than ten lines.
- Animation of the character.
- A website version. The app comes first.
