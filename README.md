# RALLY — Online Badminton Arena

A real-time two-player browser badminton game using Node.js, Express and Socket.IO.

## Run locally
1. Install Node.js 18 or newer.
2. In this folder run `npm install`
3. Run `npm start`
4. Open http://localhost:3000

To test two players locally, open the page in two browser windows and create/join a room.

## Deploy
Deploy this project as a **Node.js web service** on Render, Railway, Fly.io or another host that supports persistent WebSocket connections.
- Build command: `npm install`
- Start command: `npm start`
- No environment variables required (the server uses the host's PORT).

Do not deploy this as a static GitHub Pages site: multiplayer needs the Node.js server and Socket.IO connection.

## Connect a custom domain
After deploying, add your custom domain in your hosting provider's dashboard and follow its DNS instructions. DNS record values depend on the hosting provider; use the exact values it gives you.

## Controls
Player on left: A/D move, W jump, Space hit, Shift smash.
Player on right: Arrow keys move, Up jump, Enter hit, Shift smash.
On touch devices, use the on-screen buttons.

## Notes
This is a playable starter version. The server authoritatively simulates movement and shuttle physics and broadcasts state over Socket.IO. It is designed for casual play, not competitive anti-cheat use. For a public launch, add rate limiting, stronger input validation, room expiry, reconnection handling and production monitoring.
