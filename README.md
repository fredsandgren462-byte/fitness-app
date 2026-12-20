# Fitness

A private, offline-first fitness app for iPhone. It tracks workouts, food, sleep and body weight
and explains every suggestion it makes. There is no account and no cloud; all data stays on the
phone. It runs in **Expo Go**, so no Apple developer account is needed.

> General guidance, not medical advice. See _More → About and sources_ in the app.

## Run it on your iPhone

You need a computer with [Node.js](https://nodejs.org) 22.13 or newer, on the same Wi-Fi as
the phone.

1. On the iPhone, install **Expo Go** from the App Store.
2. On the computer:
   ```sh
   git clone <this repo> fitness-app
   cd fitness-app
   npm install
   npx expo start
   ```
3. Open the iPhone **Camera**, point it at the QR code in the terminal, and tap the banner.
   Expo Go opens the app. The first load takes about 30 seconds.

If the phone can't connect (for example on guest or office Wi-Fi), run `npx expo start --tunnel`.

To update later: `git pull && npm install && npx expo start`.

## Your data

Everything is stored inside Expo Go on the phone. **Deleting Expo Go deletes it.** To keep a
copy, use _More → Export everything (JSON)_ and save the file to Files or iCloud Drive.

## For development

See [CLAUDE.md](CLAUDE.md) for commands, conventions and architecture rules, and
[PLAN.md](PLAN.md) for the roadmap, data model and the evidence behind each default.

```sh
npm run verify        # typecheck + lint + format check + tests
npm run bundle:check  # the iOS bundle compiles
```
