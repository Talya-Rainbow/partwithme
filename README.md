# Partwithme.exe — first playable version

A real-time browser party game built with Node.js, Express and Socket.IO. Players on different devices connect to the same server and join a private five-character room code. The server controls room membership, choices, votes, scoring and round progression.

## What is included
- Create/join private rooms (up to 12 players per room)
- Live player lobby and ready status
- Host-controlled start / next round / replay
- Five round themes: mystery, chaos, negotiation, strategy and creative problem-solving
- Private decisions sent only to the player who made them
- Group reveal, group vote, score results and final leaderboard
- Short-lived reconnect seats using a session token (sessionStorage is only for reconnecting; it is not multiplayer storage)
- Server-side checks for room codes, phases, valid choices, host actions and votes

## Run it on your computer (Windows)
1. Install **Node.js LTS** from https://nodejs.org/ (choose the LTS download).
2. Extract the `Partwithme.exe` ZIP file.
3. Open the extracted `Partwithme.exe` folder.
4. Click the folder address bar in File Explorer, type `cmd`, and press Enter.
5. In the black window, type `npm install` and press Enter. Wait for it to finish.
6. Type `npm start` and press Enter.
7. Open http://localhost:3000 in your browser.

Keep that black window open while playing. It is running the game server.

## Test with multiple devices
- On the computer running the server, open the game and create a room.
- For another device on the same Wi-Fi, find the computer's local IPv4 address (Windows: open Command Prompt and type `ipconfig`; look for IPv4 Address). On the other device, open `http://YOUR-COMPUTER-IP:3000`.
- Enter the room code to join. For friends in other homes, deploy the project to a public Node.js host (below); localhost and a private Wi-Fi address do not work over the public internet.

## Put it online for friends
You need a Node.js hosting service that supports long-running web servers and WebSocket connections. A simple option is Render:
1. Create a GitHub account if needed, make a new repository, and upload the contents of this folder.
2. Create a new **Web Service** on Render and connect that repository.
3. Set Build Command to `npm install`.
4. Set Start Command to `npm start`.
5. Deploy. Open the HTTPS address Render gives you and share it with friends.
6. Keep the service running during your party. Check the host's current free-plan limits; free services may sleep or have usage limits.

The server uses `process.env.PORT`, as required by common Node hosts. Socket.IO automatically uses the same origin as the website.

## Important limitations of this first version
- Room and score data live in server memory. If the server restarts or sleeps, active rooms disappear. Persistent database storage is not included yet.
- This is a private-room prototype, not a fully moderated public matchmaking service. Reporting/blocking and moderation tools should be added before opening public rooms.
- Reconnect works while the room still exists on the running server. The browser stores only a reconnect token in sessionStorage; gameplay is always coordinated by the server.
- The round timer is enforced by the server. This version uses a fixed set of round scenarios and a simple majority outcome, designed as a playable foundation to expand.
- There is no paid API or account signup.

## Troubleshooting
- **`npm` is not recognized:** Node.js may not be installed correctly. Install the LTS version, then close and reopen Command Prompt.
- **The page cannot connect:** Make sure the black server window is still running and visit `http://localhost:3000`.
- **A friend cannot connect from outside your home:** Deploy the server online; sharing a room code alone does not make a local server public.
- **Port already in use:** Close the other app using port 3000 or run `set PORT=3001` then `npm start` (Windows Command Prompt).
