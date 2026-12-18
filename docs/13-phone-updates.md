# Getting changes onto the phone

There are two ways. Use the first whenever it is possible: the free Expo plan has 15 iPhone builds a month.

## 1. Over the air (no TestFlight)
For changes to texts, screens, rules, pictures and fixes: everything in `src/` and `assets/` that does not touch the native app.

`npx eas-cli@latest update --channel production --environment production --platform ios --message "What changed"`

- Works from the first build that contains `expo-updates` (the build after 6). Builds 2–6 cannot receive it.
- The phone looks for an update when the app starts cold and uses it the next time it starts. So: close the app fully, open it, wait a moment, close it fully and open it again.
- Publishing puts a change on the owner's phone: ask the owner first. Run all checks first.
- Undo: `npx eas-cli@latest update:rollback`.
- A database migration may go over the air, but rolling back does not undo it.

## 2. A new TestFlight build
Needed when the native app changes: a package with native code is added or upgraded (also an Expo SDK upgrade), or `app.json` changes an icon, the splash screen, a permission, a plugin or the app's name.

**Raise `version` in `app.json` for such a build** (1.0.0 → 1.1.0). `runtimeVersion` follows `version`, and that is what stops an update from landing on a build that cannot run it.

`npx eas-cli@latest build --platform ios --profile production --auto-submit`

Builds used this month: `npx eas-cli@latest account:usage rindert.dalstra`
