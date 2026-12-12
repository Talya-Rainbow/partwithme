# Partwithme.exe — Magical Wonderland (v6.0)

Partwithme is a browser-based game platform prototype. Version 6 keeps the walkable Villa and adds the uploaded ProStudio drawing/animation editor, readable library books, a capsule mini-game machine with ten random mini-games and a server-controlled 10-second lobby countdown. The previous build introduced the **walkable 3D Villa**, a shared live visitor space and server-backed party modes; this edition keeps those features and rebuilds Murder Mystery around real investigation gameplay.

## What's actually playable in this build

### The 3D Villa
- A real-time 3D room rendered with Three.js: wooden floor, windows, furniture, plants, library, arcade cabinet, fairy plinth and a glowing game portal.
- A controllable 3D player character whose display name, avatar and color come from the local profile.
- Move with **WASD** or **arrow keys**. Hold **Shift** to run. Press **E** or use the on-screen Interact button near an object.
- On phones and tablets, use the on-screen directional pad.
- Interactions: visit the fairy to open the magical menu; sit on the sofa; open the readable story library; use the ProStudio drawing desk; turn the Lucky Capsule Machine; or enter the Star Garden through the portal / arcade cabinet.
- The selected Fairy Animation #1 is included locally at `public/assets/fairy-menu.gif` and used by the Villa and magical menu.

### Shared Villa visitors
- Visitors connected to the same running Partwithme server appear together in the Villa.
- Player movement and preset wave/sparkle emotes are synchronized through Socket.IO.
- The public Villa has **no open text chat and no stranger DMs**. This keeps the shared hangout lightweight while safety and account systems are still being developed.
- Visitor presence is temporary. There are no persistent online accounts in this version.

### Creative Studio — ProStudio
- The exact uploaded `ProStudio (5)(3).html` editor is included at `public/prostudio.html` and embedded in the Creative Studio page.
- During a Copycat Sketch or Murder Mystery round, players can open ProStudio and use its **Send to Partwithme** button to bring their PNG artwork back into the active game.
- Drawing and animation projects remain saved by ProStudio in this browser's local storage. This is a local editor, not a shared multiplayer canvas.
- Use ProStudio's own PNG, GIF and Video export controls to export artwork.

### Villa library and capsule machine
- Walk to the library shelves and press **E** to open four original short stories. Choose a book and turn pages.
- The book reader is also available from the party lobby while the 10-second countdown runs. The game automatically opens when the server countdown reaches zero.
- Walk to the capsule dispenser or choose Lucky Capsules from the fairy menu. Each turn picks one of ten playable quick games: Pocket Memory, Color Rush, Word Scramble, Pattern Echo, Quick Maths, Super Snap, Odd One Out, Number Dash, Emoji Count or Tiny Trivia.

### Playable solo game: Star Catcher
- Reach the mini-game from the Star Garden portal, the arcade cabinet or the fairy menu.
- Move around the Star Garden and collect **10 stars in 60 seconds**.
- Keyboard controls: WASD / arrow keys. Mobile: on-screen direction pad.
- The best score is saved locally on that device.
- Finish or return to the Villa using the on-screen buttons.

### Existing multiplayer party games
These use the Socket.IO room server. Murder Mystery, The Missing Chapters and Copycat Sketch need at least 3 players; Quiz Party supports 2–12.

1. **Murder Mystery** — explore five searchable rooms, find shared evidence, compare private keepsakes and alibis, optionally draw a theory, discuss, accuse and see a clue-by-clue reveal.
2. **The Missing Chapters** — players write their assigned story sections, then reveal the group's results.
3. **Copycat Sketch** — draw assigned avatar references, reveal drawings and vote.
4. **Quiz Party** — eight timed multiple-choice rounds, server-checked answers, speed bonus points and a final leaderboard.

Also included: five-character private room codes checked by the server before assignment, up to 12 players, host controls, ready status, server-controlled 10-second start countdown, replay, local avatar editor, local gallery, group/private chat inside private game rooms, chat rate limits, report-to-host and host mute.

## Run on Windows

**You need Node.js 18 or newer and an internet connection for the first `npm install`** so npm can download the project dependencies (Express, Socket.IO and Three.js).

1. Extract the ZIP.
2. Open the `Partwithme.exe` folder in VS Code or File Explorer.
3. In VS Code, choose **Terminal → New Terminal**. Make sure the terminal is inside the folder containing `server.js` and `package.json`.
4. Run:

   ```bash
   npm install
   ```

5. When it finishes, run:

   ```bash
   npm start
   ```

6. Open **http://localhost:3000** in your browser. Keep the terminal open while playing.

The 3D renderer is served from the installed Three.js package by the local server; the running game does not fetch Three.js from a remote CDN.

## Play with other people

- **Same computer:** open `http://localhost:3000` in another browser window/profile to test a second visitor.
- **Same Wi-Fi:** other devices can open `http://YOUR-COMPUTER-IP:3000` while the server computer is running and reachable on the local network.
- **Different homes:** deploy the Node.js project to a host that supports WebSockets. The Villa is shared by players connected to the same server instance.
- **Private party games:** open the fairy menu, choose one of the four multiplayer games, create a party and share the five-character room code. Friends enter that code on the same deployed site.

## Current boundaries — not pretending these are done

This is the first playable Villa foundation, not yet the complete Partwithme universe. The following are **not implemented yet**:
- First-person escape-room adventures and larger 3D worlds. The current door transition is a 2D visual effect, not yet a walk-through 3D doorway.
- Full avatar customization with separate clothing/body parts, animations and emotes beyond the current preset wave/sparkle.
- Persistent accounts, Google sign-in, verified age/account flow, online friends list, friend requests and saved cloud profiles.
- Private personal villas, friend-group invites into a private Villa, and persistent progression.
- Player-made maps, stories and publishable games. The ProStudio drawing/animation editor is available now, but multiplayer co-editing and publishing are not.
- Additional mini-games beyond the ten capsule games, large adventures, obbies and the full discovery/recommendation system.

The shared public Villa currently supports anonymous display-name/avatar presence and preset emotes only. Private room chat remains confined to code-based party rooms. Do not treat Google sign-in or stranger messaging as available yet.

## Existing GitHub / Render deployment

If the earlier `partwithme` repository and Render service are still being used, update that same repository/service rather than creating a duplicate. Back up the existing folder first, replace the project files with this build, commit/push the changes, and let the existing Render service redeploy. Keep the start command `npm start`. No OAuth secrets or environment variables are required for this build.

## Main files

- `server.js` — Express, Socket.IO, shared Villa presence and existing private party rooms.
- `package.json` — dependencies and start script.
- `public/index.html` — platform pages, Villa HUD, game menu and mini-game UI.
- `public/style.css` — responsive layout and Magical Wonderland styling.
- `public/app.js` — navigation, profiles, multiplayer rooms, party modes and chat.
- `public/villa.js` — Three.js Villa scene, movement, interactions and synchronized visitors.
- `public/minigame.js` — Star Catcher game logic.
- `public/capsules.js` — ten playable capsule mini-games.
- `public/prostudio.html` — the original uploaded ProStudio editor, embedded in Creative Studio.
- `public/assets/fairy-menu.gif` — selected Fairy Animation #1.



## v6 gameplay updates

- **Murder Mystery:** five searchable investigation locations, a shared evidence board, unique private keepsakes and alibis, detective/witness role notes, a discussion phase, a final accusation and a clue-by-clue reveal. Each player gets two searches; the group can split up, and the game moves to discussion when all evidence is found or the timer ends.
- **In-game drawing:** players can sketch and share a theory while a Mystery case is active. The in-game sketch pad supports mouse, touch and stylus. ProStudio can send artwork into the active Mystery sketch board or Copycat Sketch round.
- **Quiz Party:** eight timed trivia rounds, server-checked answers, speed-bonus points, answer explanations and a final leaderboard.
- The four host-selectable multiplayer modes are Murder Mystery, The Missing Chapters, Copycat Sketch and Quiz Party. Drawing is an optional activity inside Mystery as well as its own drawing game and the separate full Creative Studio.

Murder Mystery is a non-graphic missing-object whodunit. Searches, answer submissions and votes are validated by the server.
