# Partwithme.exe — Party Studio build (v2.0)

Partwithme is a real-time browser party game made with Node.js, Express and Socket.IO. This build expands the original room-code game with three playable modes, an avatar editor, a floating corner chat, group messages and private messages between people in the same room.

## What's playable in this build

### 1. Murder Mystery
- Rooms need at least 3 players.
- The server privately assigns a mystery culprit, detective and witness/investigator roles.
- Players get private notes and clues.
- Players can chat with the group or privately message another player in the same room.
- The discussion phase is timed; players can also mark themselves ready to vote early.
- Everyone votes for a suspect, then the server reveals the result.

### 2. The Missing Chapters
- Rooms need at least 3 players.
- The story has three sections: Beginning, Middle and Ending.
- Each player secretly receives a section number to leave blank.
- They write the other two sections. For example, a player assigned Section 2 writes Sections 1 and 3.
- Submissions are kept private until the reveal, then grouped by section so everyone can read the different versions.
- A completed story can be saved to the local gallery.

### 3. Copycat Sketch
- Rooms need at least 3 players.
- Each player receives a private avatar reference to draw.
- One target avatar is assigned to two different players; one of those artists is the secret copycat.
- Players draw on a mouse- and touch-friendly canvas with colors, an eraser, undo and clear.
- Drawings are revealed together, then players vote for the copycat.
- A player's own drawing can be saved to the local gallery.

## Shared features

- One room works on computer and mobile browsers.
- Five-character private room codes; up to 12 players per room.
- Live lobby, player list, ready status and host start button.
- Customizable emoji avatar, display name and color.
- Floating chat panel in the corner, with one group conversation and a separate private thread for each other player in the room.
- Basic chat rate limiting, message-length limits, report-to-host and host mute controls.
- Local gallery for saved stories and drawings.

## Run it on Windows

1. Install **Node.js LTS** from https://nodejs.org/.
2. Extract the ZIP file.
3. Open the extracted `Partwithme.exe` folder in VS Code, or open that folder in File Explorer.
4. In VS Code choose **Terminal → New Terminal**.
5. Make sure the terminal is inside the folder that contains `server.js` and `package.json`.
6. Run:

   ```bash
   npm install
   ```

7. When it finishes, run:

   ```bash
   npm start
   ```

8. Open http://localhost:3000 in your browser.

Keep the terminal open while playing. It is running the game server.

## Try a game with friends

1. Open the site on one computer and choose a mode.
2. Press **Create a party**.
3. Share the five-character room code with two or more friends.
4. Friends open the same site, enter the code and join.
5. Everyone presses **Ready**. The host presses **Start the game**.
6. Open the chat bubble at the bottom corner for group chat or a private player chat.

For testing on the same Wi-Fi, other devices can open `http://YOUR-COMPUTER-IP:3000`. To play from different homes, the app must be deployed to a Node.js host that supports WebSockets.

## Update the existing GitHub / Render deployment

If the original Partwithme project is already in your GitHub repository, you do not need to create a new repository:

1. Extract this ZIP into a new folder.
2. Copy the new `server.js`, `package.json`, `README.md` and the entire `public` folder into your existing repository, replacing the old files.
3. Commit and push the changes to the same branch Render is watching.
4. Render should deploy the new version. If it does not, open the service and choose **Manual Deploy → Deploy latest commit**.
5. Open the same Render website address after deployment.

The Render build command should be `npm install`; the start command should be `npm start`.

## Important: what is not connected yet

This is a **private-room playable prototype**, not a public social network and not ready for open matchmaking.

- **Google sign-in is not implemented yet.** To connect it, the project needs a Google OAuth client, approved redirect URL, secure session handling, and a persistent account database. This build does not collect Google passwords or pretend that a local profile is verified.
- **The persistent online-friends directory is not implemented yet.** The Friends page is a preview. For now, invite people you know with private room codes.
- Public player search and stranger messaging are deliberately disabled. Public discovery should not be enabled until account protections, blocking, reporting workflows and active moderation are ready.
- Room chat, private messages, rooms, drawings and scores live in server memory. Restarting or sleeping the server clears active rooms and chat history.
- Avatars and the gallery are saved in that browser on that device. They do not sync to another device yet.
- Reports are sent to the room host and host mute is available. This is only a basic room-level tool, not a full moderation team or reporting system.
- The game currently uses simple illustrated emoji and CSS art. A generated art pack, animated character frames, more modes and a poster maker can be added in later builds.

## Troubleshooting

- **`npm` is not recognized:** Install Node.js LTS, then close and reopen VS Code.
- **The site does not open:** Check that `npm start` is still running and visit `http://localhost:3000`.
- **A friend cannot join from another home:** A local server is not public. Deploy it to a WebSocket-capable host and share the hosted HTTPS address.
- **A room code stops working after a server restart:** Rooms are temporary and stored in memory in this build. Create a new room.
- **Drawing submissions do not go through:** Try a simpler drawing and resubmit; the server limits the size of each image.
