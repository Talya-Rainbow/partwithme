# Partwithme.exe — Magical Wonderland (v3.0)

Partwithme is a browser-based multiplayer party game platform prototype. Version 3 adds the **Magical Wonderland villa home screen** and the chosen animated fairy mascot, while preserving the v2 real-time party-game server and its three playable modes.

## What's included in this build

### Magical Wonderland home
- A cozy, illustrated villa/living-room home base that welcomes players when they open the site or leave a party.
- Fairy mascot animation #1, used in the home scene and the slide-in game menu.
- A wand-themed **Open Menu** action with a sliding game drawer and sparkle styling.
- A library view showing the three currently playable multiplayer modes.
- Clearly marked future categories: Escape Rooms, Mini Games, Adventures and Creative Studio. These are presented as planned areas, not as finished games.
- Responsive layout for desktop and mobile screens.

### Three playable multiplayer modes

1. **Murder Mystery** — private roles and clues, group and private room chat, timed discussion and voting.
2. **The Missing Chapters** — players write assigned sections of a shared story, then reveal the results.
3. **Copycat Sketch** — draw secret avatar references, reveal drawings and vote for the copycat.

All three modes use the same room-code multiplayer system and currently require at least 3 players.

### Shared features
- Private five-character room codes and up to 12 players per room.
- Host, player list, ready status, synchronized round flow and replay.
- Customizable local avatar and display name.
- Group chat and private messages between players in the same room.
- Basic chat limits, report-to-host and host mute controls.
- Local gallery for saved stories and drawings.

## Run it on Windows

1. Install **Node.js LTS** from https://nodejs.org/.
2. Extract this ZIP file.
3. Open the extracted `Partwithme.exe` folder in VS Code, or open that folder in File Explorer.
4. In VS Code, choose **Terminal → New Terminal**.
5. Confirm the terminal is in the folder containing `server.js` and `package.json`.
6. Run:

   ```bash
   npm install
   ```

7. Then run:

   ```bash
   npm start
   ```

8. Open http://localhost:3000 in your browser.

Keep the terminal open while playing; it runs the game server.

## Play with friends

1. Open the site and press **Open Menu**.
2. Choose Murder Mystery, The Missing Chapters or Copycat Sketch.
3. Press **Create a party** and share the five-character room code.
4. Your friends open the same site and enter the code.
5. Everyone presses **Ready**. The host starts the game.

For testing on the same Wi-Fi, other devices can use `http://YOUR-COMPUTER-IP:3000`. For play across different homes, deploy to a Node.js host that supports WebSockets.

## Update an existing GitHub / Render deployment

If your existing repository is already connected to Render, you do not need a new repository or a second Render service. Make a backup of the current repository folder, then replace its project files with the contents of this ZIP and push the update to the same GitHub repository. Keep the same Render service and its existing start command (`npm start`).

## Important: what is and isn't implemented yet

This version is a **2D web platform foundation**, not the full 3D social world yet. The cozy villa is an illustrated interactive home screen; the fairy GIF is included locally in `public/assets/fairy-menu.gif`. The existing multiplayer modes are real and server-backed.

The following are future development stages and are not connected in this build: a walkable 3D villa, 3D avatars, 3D first-person escape-room environments, Google sign-in, persistent accounts/friend lists, public matchmaking, and the additional mini-games/adventures/creator studio. Friends and public player discovery remain limited for safety; rooms are private and code-based.

## Project files

- `server.js` — Express and Socket.IO multiplayer server.
- `package.json` — Node dependencies and run commands.
- `public/index.html` — platform pages and Magical Wonderland menu.
- `public/style.css` — villa art, responsive styling and animations.
- `public/app.js` — menu behavior, room flow, games, chat, avatar and gallery.
- `public/assets/fairy-menu.gif` — the selected fairy animation #1.
