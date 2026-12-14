# Daily 10

A habit tracker and daily to-do app. Each day is one card with ten lines. Habits from the owner's resolutions fill the first lines by themselves; he adds his own tasks, marks them done, and everything he does not finish waits in a list called Next. Everything happens in the app: there is no scanning of paper cards and no button that closes the day.

The owner is not a programmer. Explain choices in plain language, keep steps small, and say exactly what he must do himself (install, sign up, tap).

## Read first
- `docs/01-product-spec.md` to `docs/07-weekly-review-notes.md` (05 lists the owner's decisions on the details)
- `design/screens/*.png` is the visual truth. `design/source/*.dc.html` holds exact inline styles for each screen. `design/tokens.json` holds the tokens.
- `design/source/App-Prototype.dc.html` is a clickable model of the behaviour. Where it and the spec differ, the spec wins.

## Product rules (do not break)
- A day card always shows ten lines. Ten is the standard, not a limit: more tasks are allowed and the card scrolls.
- Resolution (set once, the why) -> Habits (rhythm) -> today's line. Habits pre-fill the card.
- No "small" or "ideal" versions of a habit. Always the normal version.
- One highlight per day at most. It is an ordinary task with one switch on, shown in bold, on any line. A second one is refused with an error.
- A repeating task is an ordinary task that comes back by itself. It is not a habit: it does not belong to a resolution and does not count in Progress.
- The day ends by itself at midnight. No "Close the day", no "Card is ready", no evening screen.
- Birthdays are a box above the card, only on a day with a birthday, never a line.
- Projects: one front burner (status `active`), the rest on the back burner (`parked`); any number of to-dos, any to-do can go on any day (docs/11-burners.md).
- No gamification: no streak flames, points, confetti, badges, or guilt wording. Progress rewards quietly: rings, levels, a two-second bar after ticking a habit, a milestone card once.
- No suggestions and no coach sentences anywhere. The app never gives advice.
- Weekly review: habit review → tasks not done, one at a time → once "Is this still your front burner?" (only when one project is in front) → the week's ring. No written questions.
- Progress: follow `docs/06-progress.md` exactly (colours, formulas, drawing of the rings).
- Language: English. App name: Daily 10.
- No feature that is not in the spec. If something seems missing, ask before adding.

## Navigation
- Three tabs: Today, Later, Progress. Later holds Next, Someday and Projects; there is no week view. Menu in the top bar on every screen after onboarding.
- Other days: swipe the Today page (right = previous day, left = next day, no limit).
- Flows (onboarding, weekly review, sheets) hide the tab bar.

## Gestures on a task (the same everywhere)
- Tap the text: the task sheet (everything you can do with the task).
- Tap the circle: done / not done.
- Swipe right: done (Today) or move forward (Later). Swipe left: remove.
- Press and hold, then drag: change the order.
- Every swipe has the same action in the task sheet, so nothing depends on swiping.

## Design rules
- Follow `docs/02-design-system.md` exactly: warm paper neutrals, one green, Instrument Sans for UI, Newsreader for titles.
- Touch targets at least 44 pt. Body text at least 15 pt. Sentence case.
- Use the system keyboard, with the right type per field (table in the design system). No custom keys.
- A row that opens another step ends in "…". Destructive actions get Undo (5 seconds) or a confirmation, never both, never neither.
- Support Dynamic Type / font scaling, VoiceOver labels, and reduced motion.
- After building or changing a screen, compare it with its picture in `design/screens/` and fix differences before reporting done.

## Tech (proposed default, confirm in Phase 0)
- Expo (React Native) with TypeScript and Expo Router: one codebase for iPhone and Android, web possible later.
- Local-first: data in SQLite on the phone. The app works fully offline. No server and no API key are needed for version one.
- Accounts and sync (needed for the later website): Supabase. Not before the last phase.
- Recurrence: store the rule as described in `docs/03-data-model.md`; consider a tested library that follows the iCalendar RRULE standard rather than writing date maths by hand.
- Check current documentation for every library before using it; do not rely on memory for versions or APIs.

## Way of working
- One phase at a time from `docs/04-build-plan.md`. Stop at the end of each phase for the owner to check on his phone.
- Small commits with clear messages. Keep a short `docs/CHANGELOG.md`.
- Write tests for the rules (habit scheduling, one highlight, carry-over to Next at midnight, the one-week bundle, every repeat rule including the 31st and leap years, the review bar timing, strength, levels, runs and the progress colours), not for pixels.
- The details are decided in `docs/05-open-questions.md`. If something new is unclear, ask it as one clear question with a recommendation.
