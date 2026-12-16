# Relay-Chat — Real-Time Multi-Room WebSocket App

Low-latency multi-room chat server and browser client featuring isolated chat channels, live online user presence lists, typing indicators, and in-memory message history replay for late joiners.

## Tech Stack
- **Backend & Realtime:** TypeScript, Node.js, Express, Socket.io
- **Testing & Ops:** Vitest, `socket.io-client`, Docker

## Quickstart
```bash
npm install
npm run build && npm start
```
Open `http://localhost:4000` in two browser tabs to test live messaging across rooms, or run `npm test` for WebSocket integration tests.
