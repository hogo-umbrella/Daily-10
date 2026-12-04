# Daily 10: start here

This folder is everything Claude Code needs to build the Daily 10 app from the designs.

## What to do

1. Unzip this folder somewhere you keep projects, for example `Projects/daily-10`.
2. Open that folder in Claude Code.
3. Paste the first prompt below. Claude Code reads `CLAUDE.md` by itself.
4. Work through `docs/04-build-plan.md` one phase at a time. Each phase ends with something you can open on your phone and check against the screens in `design/screens/`.

## First prompt to paste

> Read CLAUDE.md and everything in docs/. Look at the images in design/screens/ so you know what the app looks like. Then tell me, in plain language, what you are going to build in Phase 0 and what I need to install or sign up for. Do not write code until I say go.

## What is in here

- `CLAUDE.md`: the standing brief Claude Code keeps in mind in every session.
- `docs/01-product-spec.md`: what the app does, screen by screen.
- `docs/02-design-system.md`: colours, type, spacing, components, keyboards, swipes.
- `docs/03-data-model.md`: what the app stores.
- `docs/04-build-plan.md`: the phases, each with a ready prompt and a check.
- `docs/05-open-questions.md`: the owner's decisions on every detail that was still open.
- `docs/06-progress.md`: Progress, exactly: screens, colours, calculations.
- `docs/07-weekly-review-notes.md`: the weekly review design note.
- `design/screens/`: one picture per board of the final design. `design/source/`: the design files with exact styles.
- `design/screens/`: a picture of every screen. This is the reference for how it must look.
- `design/source/`: the design files behind those pictures (HTML with inline styles; exact sizes and colours can be read from them).
- `design/tokens.json`: the colours and sizes as data.

## Things only you can do

- Install the Expo Go app on your phone to see the app while it is being built.
- Later, to put it on your own iPhone permanently or in the App Store: a paid Apple Developer account.
