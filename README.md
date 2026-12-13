# Partwithme.exe — Creative Studio Update v9.0

A browser-based multiplayer game platform prototype. This update is built from the v8 Magical Wonderland project and keeps the existing Villa, multiplayer party modes, Spaceship Escape, capsule mini-games, story shelf and ProStudio editor. It expands Creative Studio into a set of small, usable creation tools.

## New in v9 — Creative Studio

### Project Desk
- A home screen for the creative tools, plus a list of saved projects.
- Projects are stored in local browser storage on the current device.
- **Backup projects** downloads a JSON backup. **Import backup** loads that file on another device or browser. This is manual transfer, not automatic cloud sync.
- Projects can be reopened and edited or deleted from the desk.

### Drawing Studio
- Touch, pen or mouse drawing on a 960 × 600 canvas.
- Brush colour and size, eraser, undo, redo and clear.
- Save locally to the Project Desk and export a PNG.

### Animation Studio
- Draw frame-by-frame on an 800 × 500 canvas.
- Add blank frames, duplicate or delete frames, select frames, undo and preview playback at 2–12 FPS.
- WebM export uses the browser's MediaRecorder API where supported. Export availability depends on browser support.
- Up to 40 frames per project in this starter editor.

### Scratch-style Game Maker
- A visual block palette for Move, Turn, Say, Jump, Change outline colour and Wait.
- Add blocks by tapping or dragging, reorder them, edit their values and run the script against a small preview stage.
- Uses a fixed set of safe built-in actions. It is a starter block-programming toy, not the full Scratch language or a complete 2D/3D game engine yet.

### Comic Studio
- Four-panel comic layout with emoji scene markers, captions and optional speech bubbles.
- Export the complete page as a PNG.
- This is a simple comic starter; freehand panel art can be made in Drawing Studio or ProStudio and imported separately in a future update.

### Story Studio
- Write a story with multiple chapters, preview it like a small book and export a `.txt` file.

### Existing ProStudio
- The previous ProStudio editor remains included and opens from the new hub.
- On phones, Partwithme displays a heads-up that its detailed controls are easier on a computer, but lets the player continue.
- On computers, it confirms that the editor is on its recommended device.
- ProStudio's own saved projects remain separate from the new Project Desk. Export from ProStudio to keep copies.

### Mobile and desktop
- The new Drawing, Animation, Game Maker, Comic and Story tools have responsive layouts and touch-aware drawing surfaces.
- ProStudio remains computer-recommended but is not blocked on phones.
- Device compatibility notices are informational, not restrictions.

## Clearly marked future work

The following are not presented as finished features in this update:
- Music Studio and 3D Studio (shown as coming later).
- Community publishing, creator profiles, following, comments, public remixing, review queues and moderation.
- A Roblox-scale catalogue of community-created games, custom public worlds and a built-in creator marketplace.
- Automatic cloud sync between a phone and computer; current Project Desk transfer uses a backup JSON file.
- Full Scratch-style events, loops, variables, physics and custom game exporting.
- Full freehand comic-panel composition and a 3D model builder.
- Public Game Browse, persistent friend accounts, group chats and voice/video calls.

## Existing v8 features retained

- Walkable 3D Villa with shared visitor presence and wave emotes.
- Host-selected private room modes and an automatic 10-second ready countdown.
- Murder Mystery, The Missing Chapters, Copycat Sketch, Quiz Party and Would You Rather.
- First-person Spaceship Escape with server-checked shared puzzle progress.
- Lucky Capsule Machine with ten quick mini-games and Star Catcher solo mode.
- Four original short stories in the Villa library, readable during lobby countdowns.
- Villa piano, garden, aquarium and animated game gate.
- Room codes, group/private room chat, report-to-host and host mute.

## Run on Windows

Requirements: Node.js 18 or newer. An internet connection is needed for the first `npm install` so npm can download Express, Socket.IO and Three.js.

1. Extract the ZIP.
2. Open the `Partwithme.exe` folder in VS Code or File Explorer.
3. Open a terminal in that folder (the folder containing `server.js` and `package.json`).
4. Run `npm install`.
5. Run `npm start`.
6. Open `http://localhost:3000` and keep the terminal open.

## Play with others

- Same computer: open the local address in another browser window/profile.
- Same Wi-Fi: other devices can visit `http://YOUR-COMPUTER-IP:3000` while the host computer is running and reachable.
- Different homes: deploy this Node.js project to a host that supports WebSockets. All players must connect to the same running server instance.
- A downloaded ZIP does not update an existing GitHub or Render deployment automatically. Publish the extracted project files to the existing repository to update that deployment.

## Tests and verification

Run `npm test` to execute the existing simulated multiplayer server tests and static client-wiring checks. The client checks now also verify that the new Creative Studio tools, project backup controls, device notice and responsive layouts are present. JavaScript syntax checks and `npm test` were run while preparing this ZIP.

A real browser playthrough, dependency installation, a physical phone/tablet test, WebM export in multiple browsers, and live internet multiplayer were not verified in this environment. Multiplayer tests simulate sockets and timers; static client checks are not a substitute for a live browser playtest.

## Main files

- `server.js` — room server, countdown, game rules and server-authoritative Spaceship Escape puzzle validation.
- `public/index.html` — platform pages and Creative Studio hub.
- `public/app.js` — navigation, lobby, Villa integrations and party games.
- `public/creative-studio.js` — Drawing, Animation, Game Maker, Comic, Story and project backup tools.
- `public/style.css` — platform and responsive Creative Studio styles.
- `public/villa.js` — Three.js Villa, movement, shared visitors and interactive objects.
- `public/spaceship.js` — first-person Spaceship Escape world.
- `public/capsules.js` — ten quick capsule mini-games.
- `public/minigame.js` — Star Catcher.
- `public/prostudio.html` — included advanced drawing and animation editor.
- `public/assets/fairy-menu.gif` — selected Fairy Animation #1.
- `tests/server-smoke-test.js` — simulated multiplayer server tests.
- `tests/client-smoke-test.js` — static client-wiring and feature checks.
