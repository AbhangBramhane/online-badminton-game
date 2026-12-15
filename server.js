const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });
const PORT = process.env.PORT || 3000;

app.use(express.static("public"));
app.get("/health", (_, res) => res.json({ ok: true }));

const rooms = new Map();
const WIDTH = 1000, FLOOR = 510, NET_X = 500, NET_TOP = 300;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const roomCode = () => crypto.randomBytes(3).toString("hex").toUpperCase();

function freshGame() {
  return {
    phase: "playing", score: [0, 0], rally: 0,
    players: [
      { x: 230, y: FLOOR, vx: 0, vy: 0, facing: 1, swing: 0 },
      { x: 770, y: FLOOR, vx: 0, vy: 0, facing: -1, swing: 0 }
    ],
    shuttle: { x: 360, y: 340, vx: 5.2, vy: -2.5, spin: 0, lastHit: 0 },
    lastPoint: null, countdown: 0
  };
}
function publicRoom(room) {
  return { code: room.code, players: room.players.map(p => p ? { name: p.name, ready: true } : null),
    phase: room.game.phase, score: room.game.score };
}
function emitRoom(room) { io.to(room.code).emit("room:update", publicRoom(room)); }
function resetRally(room, servingSide) {
  const g = room.game;
  g.players.forEach((p, i) => { p.x = i === 0 ? 230 : 770; p.y = FLOOR; p.vx = 0; p.vy = 0; p.swing = 0; });
  g.shuttle = { x: servingSide === 0 ? 360 : 640, y: 340, vx: servingSide === 0 ? 5 : -5, vy: -3.5, spin: 0, lastHit: servingSide };
  g.phase = "playing"; g.countdown = 0; g.lastPoint = null;
}
function point(room, winner, reason) {
  const g = room.game;
  if (g.phase !== "playing") return;
  g.score[winner]++;
  g.phase = "point";
  g.lastPoint = { winner, reason };
  io.to(room.code).emit("point", { winner, reason, score: g.score });
  const a = g.score[0], b = g.score[1];
  if ((Math.max(a,b) >= 21 && Math.abs(a-b) >= 2) || Math.max(a,b) >= 30) {
    g.phase = "finished";
    io.to(room.code).emit("match:over", { winner: a > b ? 0 : 1, score: g.score });
  } else {
    setTimeout(() => {
      if (!rooms.has(room.code) || room.game.phase !== "point") return;
      resetRally(room, winner);
      io.to(room.code).emit("rally:start");
    }, 1300);
  }
}
function simulate(room) {
  const g = room.game;
  if (g.phase !== "playing") return;
  const p = g.players;
  for (let i=0;i<2;i++) {
    const pl = p[i], input = room.inputs[i] || {};
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    pl.vx = dir * 5.2;
    pl.x = clamp(pl.x + pl.vx, i===0 ? 55 : 525, i===0 ? 475 : 945);
    pl.facing = i===0 ? 1 : -1;
    if (input.jump && pl.y >= FLOOR - 1) pl.vy = -13.5;
    pl.vy += 0.62; pl.y = Math.min(FLOOR, pl.y + pl.vy);
    if (pl.y >= FLOOR) pl.vy = 0;
    pl.swing = Math.max(0, pl.swing - 1);
    if (input.hit && pl.swing === 0) {
      const s = g.shuttle;
      const dx = s.x - pl.x, dy = s.y - (pl.y - 65);
      if (Math.abs(dx) < 125 && Math.abs(dy) < 115 && ((i===0 && s.x < NET_X+80) || (i===1 && s.x > NET_X-80))) {
        const power = input.smash ? 10.5 : 7.5;
        s.vx = (i===0 ? 1 : -1) * (power + Math.random()*1.5);
        s.vy = input.smash ? -8.8 : -6.2 - Math.random()*2;
        s.spin = i===0 ? 1 : -1; s.lastHit = i; pl.swing = 16;
        io.to(room.code).emit("hit:fx", { side: i, smash: !!input.smash });
      }
    }
  }
  const s = g.shuttle;
  s.vy += 0.19; s.x += s.vx; s.y += s.vy; s.vx *= 0.999;
  // Net collision
  if (Math.abs(s.x - NET_X) < 9 && s.y > NET_TOP - 5 && s.y < FLOOR) {
    s.vx *= -0.55; s.x += s.vx > 0 ? 7 : -7;
  }
  // Out / floor
  if (s.y >= FLOOR - 5) {
    const winner = s.lastHit === 0 ? 1 : 0;
    point(room, winner, "Shuttle touched the floor");
  } else if (s.x < 0 || s.x > WIDTH || s.y < 20) {
    const winner = s.lastHit === 0 ? 1 : 0;
    point(room, winner, "Out");
  }
}
setInterval(() => {
  for (const room of rooms.values()) {
    if (room.players.filter(Boolean).length === 2) {
      simulate(room);
      io.to(room.code).volatile.emit("state", room.game);
    }
  }
}, 1000/30);

io.on("connection", socket => {
  socket.on("room:create", ({ name } = {}, cb) => {
    let code; do { code = roomCode(); } while (rooms.has(code));
    const room = { code, players: [{ id: socket.id, name: String(name||"Player 1").slice(0,18) }, null],
      inputs: [{},{}], game: freshGame() };
    rooms.set(code, room); socket.join(code); socket.data.room = code; socket.data.side = 0;
    cb?.({ ok:true, code, side:0 }); emitRoom(room);
  });
  socket.on("room:join", ({ code, name } = {}, cb) => {
    code = String(code||"").trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) return cb?.({ ok:false, error:"Room not found. Check the code and try again." });
    if (room.players.filter(Boolean).length >= 2) return cb?.({ ok:false, error:"This room is already full." });
    const side = room.players[0] ? 1 : 0;
    room.players[side] = { id: socket.id, name: String(name||"Player 2").slice(0,18) };
    room.inputs[side] = {};
    socket.join(code); socket.data.room = code; socket.data.side = side;
    cb?.({ ok:true, code, side }); emitRoom(room);
    if (room.players.every(Boolean)) {
      room.game = freshGame();
      io.to(code).emit("match:start", { game: room.game });
    }
  });
  socket.on("input", data => {
    const room = rooms.get(socket.data.room), side = socket.data.side;
    if (!room || side == null || !room.players[side]) return;
    const clean = {};
    ["left","right","jump","hit","smash"].forEach(k => clean[k] = !!data?.[k]);
    room.inputs[side] = clean;
  });
  socket.on("match:rematch", () => {
    const room = rooms.get(socket.data.room);
    if (!room || !room.players.every(Boolean)) return;
    room.game = freshGame(); room.inputs = [{},{}];
    io.to(room.code).emit("match:start", { game: room.game });
  });
  socket.on("disconnect", () => {
    const room = rooms.get(socket.data.room);
    if (!room) return;
    const side = socket.data.side;
    if (side != null && room.players[side]?.id === socket.id) room.players[side] = null;
    io.to(room.code).emit("opponent:left");
    emitRoom(room);
    if (!room.players.some(Boolean)) rooms.delete(room.code);
    else room.game.phase = "waiting";
  });
});

server.listen(PORT, () => console.log(`Badminton Arena running on port ${PORT}`));
