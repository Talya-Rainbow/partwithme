# Partwithme.exe — Magical Wonderland (v7.0)

Partwithme is a browser-based multiplayer game platform prototype. This update builds on v6 and keeps the existing 3D Villa, Fairy Animation #1, ProStudio editor, library stories, capsule mini-games, Star Catcher and party modes.

## New in v7

- **Host-selected game mode in the lobby.** The room host can change the mode after creating a room. The server checks that only the host can change it, and changing modes clears Ready status so the group confirms the new game.
- **Automatic ready countdown.** Once the room has the minimum number of players and every connected player is Ready, the server starts a 10-second countdown. If someone cancels Ready, the countdown stops. The host can also cancel it.
- **Murder Mystery statement board.** Players now publish a keepsake and alibi statement during discussion. The group can compare each public statement against the two key clues. The optional drawing tool is folded away and is not required to play.
- **Would You Rather.** A new server-synchronized party mode with eight questions, two choices per question, group vote reveals and a recap at the end. It supports 2–12 players.
- **Pip the Owl.** A small in-world Villa guide that offers rotating tips about movement, objects, reading, capsules and parties. Walking near another visitor also gives an E prompt to wave hello.

## What is playable

### The 3D Villa
- A real-time 3D room rendered with Three.js: wooden floor, windows, furniture, plants, library, arcade cabinet, fairy plinth, glowing portal and a ProStudio drawing desk.
- A controllable avatar. Move with **WASD** or **arrow keys**. Hold **Shift** to run. Press **E** or use the on-screen Interact button near an object.
- On phones and tablets, use the on-screen directional pad.
- Interactions: open the fairy menu, sit on the sofa, read the library, use ProStudio, turn the Lucky Capsule Machine, enter Star Catcher, ask Pip the Owl for a tip, and wave hello to a nearby visitor.
- The selected Fairy Animation #1 is included locally at `public/assets/fairy-menu.gif`.

### Shared Villa visitors
- Visitors connected to the same running Partwithme server appear together in the Villa.
- Player movement and preset wave/sparkle emotes are synchronized through Socket.IO.
- The public Villa has no open text chat and no stranger DMs. Visitor presence is temporary; persistent accounts are not included.

### Creative Studio — ProStudio
- The uploaded ProStudio editor is included at `public/prostudio.html` and embedded in Creative Studio.
- During Copycat Sketch or Murder Mystery, ProStudio can send PNG artwork back into the active game.
- Projects are saved by ProStudio in this browser's local storage. This is a local editor, not a shared multiplayer canvas.

### Villa library and capsule machine
- The library contains four original short stories with page turning.
- The Lucky Capsule Machine gives one of ten quick mini-games: Pocket Memory, Color Rush, Word Scramble, Pattern Echo, Quick Maths, Super Snap, Odd One Out, Number Dash, Emoji Count or Tiny Trivia.
- The library remains available while the 10-second lobby countdown runs. When it ends, the game page opens automatically.

### Solo game
- **Star Catcher:** collect 10 stars in 60 seconds. The best score is saved locally on that device.

### Multiplayer party modes
- **Murder Mystery** — search five locations, collect a shared evidence set, compare private keepsakes and alibis, publish public statements, discuss, vote and see the explanation. It is a fictional, non-graphic missing-object mystery.
- **The Missing Chapters** — players write assigned sections of a shared story, then reveal the combined result.
- **Copycat Sketch** — draw assigned avatar references, reveal drawings and vote.
- **Quiz Party** — eight timed multiple-choice rounds, server-checked answers, speed bonus points and a final leaderboard.
- **Would You Rather** — eight timed two-choice questions, synchronized group vote reveals and a recap.

Private party rooms support five-character room codes, up to 12 players, host controls, ready status, 10-second countdown, replay, local avatar editor, local gallery, group/private room chat, rate limits, report-to-host and host mute.

## Run on Windows

You need **Node.js 18 or newer** and an internet connection for the first dependency install.

1. Extract the ZIP.
2. Open the `Partwithme.exe` folder in VS Code or File Explorer.
3. In VS Code, choose **Terminal → New Terminal**. Make sure the terminal is inside the folder containing `server.js` and `package.json`.
4. Run `npm install`.
5. Run `npm start`.
6. Open **http://localhost:3000** in your browser. Keep the terminal open while playing.

The server uses Express, Socket.IO and Three.js. The running game serves Three.js from the local installed package.

## Play with others

- **Same computer:** open `http://localhost:3000` in another browser window/profile for another visitor.
- **Same Wi-Fi:** other devices can open `http://YOUR-COMPUTER-IP:3000` while the server computer is running and reachable on the local network.
- **Different homes:** deploy this Node.js project to a host that supports WebSockets. Everyone must connect to the same running server instance.
- **Private party games:** create a room, share the five-character code, and have friends join on the same deployed site.

## What is not implemented yet

This is a growing playable prototype, not the complete Partwithme universe. These features are **not** included in v7:

- Full first-person escape-room adventures or large walk-through 3D game worlds.
- Persistent accounts, Google sign-in, saved cloud profiles, friend requests or a persistent friends list.
- Private personal Villas, persistent progression or verified account flow.
- Open public text chat or unrestricted stranger DMs.
- Player-made maps, published games or multiplayer co-editing in ProStudio.
- A full discovery page, obbies, racing, cooking, rhythm games or a large original game catalogue.
- A 3D walk-through doorway transition into every game. The current game transition is a visual page transition.

## Testing notes

- JavaScript syntax checks passed for `server.js`, `public/app.js` and `public/villa.js`.
- A repeatable simulated Socket.IO server test is included at `tests/server-smoke-test.js`. Run it with `npm run test:smoke`. It exercises host-only mode changes, automatic ready countdown, all eight Would You Rather rounds, three-player Mystery statements, clue matching, voting and the final reveal.
- The test used simulated sockets and timers. It does **not** prove real internet multiplayer, browser rendering on every device, or the existing GitHub/Render deployment. The dependency install could not be completed in this environment, so I did not claim a live browser/server test.

## Updating an existing GitHub / Render deployment

A downloaded ZIP does not update an existing website by itself. To publish v7, back up the repository, replace its project files with the contents of this ZIP, commit and push to the existing repository, and let the existing Render service redeploy. Keep the start command as `npm start`.

## Main files

- `server.js` — Express, Socket.IO, room creation, shared Villa presence, party rules and server-authoritative game state.
- `public/index.html` — platform pages, Villa HUD, game menu, lobby and game containers.
- `public/style.css` — responsive Magical Wonderland styling.
- `public/app.js` — navigation, lobby, mode selection, party games, chat and client UI.
- `public/villa.js` — Three.js Villa, movement, interactions and synchronized visitors.
- `public/minigame.js` — Star Catcher.
- `public/capsules.js` — capsule mini-games.
- `public/prostudio.html` — the included ProStudio editor.
- `public/assets/fairy-menu.gif` — selected Fairy Animation #1.
