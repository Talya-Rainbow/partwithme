const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const crypto = require('crypto');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 1_200_000 });
app.use(express.static(path.join(__dirname, 'public')));
app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules/three/build')));
app.get('/health', (_, res) => res.json({ ok: true, game: 'Partwithme.exe', version: '5.0-prostudio-capsules-library' }));

const rooms = new Map();
const villaVisitors = new Map();
const VILLA_ROOM = 'partwithme-public-villa';
function publicVillaVisitors() { return [...villaVisitors.values()].map(({ id, name, avatar, color, x, z, rotation, emote }) => ({ id, name, avatar, color, x, z, rotation, emote })); }
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const AVATARS = ['🦊','🐸','🐼','🐙','🐝','🦄','🐧','🐱','🐰','🐲','🦉','🐨','🐯','🐵','🐻‍❄️','🐹'];
const COLORS = ['#8b72e8','#ed8eae','#60b7b0','#e6a24d','#6597d8','#db7b69','#88a96d','#a77cc7'];
const MODE_INFO = {
  mystery: { name: 'Murder Mystery', emoji: '🕵️', min: 3 },
  chapters: { name: 'The Missing Chapters', emoji: '📚', min: 3 },
  copycat: { name: 'Copycat Sketch', emoji: '🎨', min: 3 }
};

function makeCode() {
  let out = '';
  for (let i = 0; i < 5; i++) out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return out;
}
function safeName(value) {
  return String(value || 'Player').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 18) || 'Player';
}
function safeText(value, max = 500) {
  return String(value || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
}
function pick(array) { return array[Math.floor(Math.random() * array.length)]; }
function connectedPlayers(room) { return [...room.players.values()].filter(p => p.connected); }
function sendPrivate(player, event, data) {
  if (player?.connected && player.socketId) io.to(player.socketId).emit(event, data);
}
function publicRoom(room) {
  const players = [...room.players.values()].map(p => ({
    id: p.id, name: p.name, avatar: p.avatar, color: p.color,
    ready: p.ready, connected: p.connected, score: p.score,
    submitted: room.mode === 'chapters' ? Boolean(room.submissions[p.id]) : room.mode === 'copycat' ? (room.phase === 'playing' ? Boolean(room.drawings[p.id]) : Boolean(room.votes[p.id])) : (room.phase === 'voting' ? Boolean(room.votes[p.id]) : Boolean(room.discussionReady[p.id])),
    discussionReady: Boolean(room.discussionReady[p.id])
  }));
  const result = room.phase === 'results' || room.phase === 'finished';
  const drawingReveal = room.mode === 'copycat' && (room.phase === 'voting' || result)
    ? Object.entries(room.drawings).map(([playerId, data]) => ({ playerId, name: room.players.get(playerId)?.name || 'Player', avatar: room.players.get(playerId)?.avatar || '🎭', drawing: data }))
    : [];
  return {
    code: room.code, hostId: room.hostId, mode: room.mode, modeInfo: MODE_INFO[room.mode],
    phase: room.phase, deadline: room.deadline, countdownEndsAt: room.countdownEndsAt || null, players,
    groupMessages: room.groupMessages.slice(-60),
    submissions: result && room.mode === 'chapters' ? room.submissions : {},
    drawings: drawingReveal,
    votesSubmitted: room.phase === 'voting' ? Object.keys(room.votes).length : 0,
    chapterSubmissionsCount: Object.keys(room.submissions).length,
    drawingsSubmitted: Object.keys(room.drawings).length,
    phaseInfo: room.phase === 'playing' && room.mode === 'mystery'
      ? { discussionReady: Object.keys(room.discussionReady).length }
      : null,
    results: result ? room.results : null
  };
}
function emitRoom(room) { io.to(room.code).emit('room:update', publicRoom(room)); }
function clearRoomTimer(room) {
  if (room.timer) clearTimeout(room.timer);
  room.timer = null;
}
function clearCountdown(room, notify = true) {
  if (room.countdownTimer) clearTimeout(room.countdownTimer);
  room.countdownTimer = null;
  const hadCountdown = Boolean(room.countdownEndsAt);
  room.countdownEndsAt = null;
  if (notify && hadCountdown) emitRoom(room);
}
function beginCountdown(room) {
  const people = connectedPlayers(room);
  const minimum = MODE_INFO[room.mode].min;
  if (people.length < minimum) return false;
  if (people.some(p => !p.ready)) return false;
  clearCountdown(room, false);
  room.countdownEndsAt = Date.now() + 10000;
  room.countdownTimer = setTimeout(() => {
    room.countdownTimer = null;
    if (rooms.get(room.code) !== room || room.phase !== 'lobby') return;
    const stillReady = connectedPlayers(room);
    if (stillReady.length < MODE_INFO[room.mode].min || stillReady.some(p => !p.ready)) {
      room.countdownEndsAt = null; emitRoom(room); return;
    }
    room.countdownEndsAt = null;
    startGame(room);
  }, 10000);
  emitRoom(room);
  return true;
}
function schedule(room, ms, fn) {
  clearRoomTimer(room);
  room.deadline = Date.now() + ms;
  room.timer = setTimeout(() => {
    if (rooms.get(room.code) === room) fn();
  }, ms);
}
function sendChatHistory(socket, room, playerId) {
  const privateMessages = [];
  for (const [key, messages] of room.privateMessages.entries()) {
    const people = key.split(':');
    if (people.includes(playerId)) {
      const otherId = people.find(id => id !== playerId);
      privateMessages.push(...messages.map(message => ({ ...message, threadId: message.fromId === playerId ? otherId : playerId })));
    }
  }
  socket.emit('chat:history', { group: room.groupMessages.slice(-60), privateMessages: privateMessages.sort((a,b) => a.time - b.time).slice(-100) });
}
function newRoom(data, socket) {
  let code;
  do { code = makeCode(); } while (rooms.has(code));
  const id = crypto.randomUUID();
  const token = crypto.randomBytes(24).toString('hex');
  const mode = MODE_INFO[data?.mode] ? data.mode : 'mystery';
  const player = {
    id, name: safeName(data?.name), avatar: AVATARS.includes(data?.avatar) ? data.avatar : pick(AVATARS),
    color: COLORS.includes(data?.color) ? data.color : pick(COLORS),
    ready: false, score: 0, connected: true, socketId: socket.id
  };
  const room = {
    code, mode, hostId: id, phase: 'lobby', players: new Map([[id, player]]), tokens: new Map([[token, id]]),
    groupMessages: [], privateMessages: new Map(), muted: new Set(), reports: [],
    secrets: {}, submissions: {}, drawings: {}, votes: {}, discussionReady: {}, results: null,
    deadline: null, timer: null, countdownEndsAt: null, countdownTimer: null, caseData: null
  };
  rooms.set(code, room);
  socket.join(code); socket.data.room = code; socket.data.playerId = id;
  return { room, player, token };
}
function addPlayer(room, data, socket) {
  clearCountdown(room, false);
  const id = crypto.randomUUID();
  const token = crypto.randomBytes(24).toString('hex');
  const player = {
    id, name: safeName(data?.name), avatar: AVATARS.includes(data?.avatar) ? data.avatar : pick(AVATARS),
    color: COLORS.includes(data?.color) ? data.color : pick(COLORS),
    ready: false, score: 0, connected: true, socketId: socket.id
  };
  room.players.set(id, player); room.tokens.set(token, id);
  socket.join(room.code); socket.data.room = room.code; socket.data.playerId = id;
  return { player, token };
}
function startGame(room) {
  clearRoomTimer(room);
  clearCountdown(room, false);
  const people = connectedPlayers(room);
  const minimum = MODE_INFO[room.mode].min;
  if (people.length < minimum) return;
  room.phase = 'playing'; room.results = null; room.submissions = {}; room.drawings = {}; room.votes = {}; room.discussionReady = {}; room.secrets = {};
  for (const player of people) { player.ready = false; }

  if (room.mode === 'mystery') startMystery(room, people);
  else if (room.mode === 'chapters') startChapters(room, people);
  else startCopycat(room, people);
  emitRoom(room);
}
function startMystery(room, people) {
  const murderer = pick(people);
  const detective = pick(people.filter(p => p.id !== murderer.id));
  const witness = people.find(p => p.id !== murderer.id && p.id !== detective.id);
  const places = ['the old library', 'the greenhouse', 'the clock tower', 'the art room', 'the rooftop garden'];
  const object = pick(['a silver key', 'a torn invitation', 'a muddy footprint', 'a blue ribbon', 'a broken pocket watch']);
  const location = pick(places);
  room.caseData = { murdererId: murderer.id, object, location };
  for (const p of people) {
    let role = 'Investigator';
    let clue = `You noticed ${object} near ${location}. Decide what it might mean.`;
    let instruction = 'Listen carefully, compare clues and decide who is hiding something.';
    if (p.id === murderer.id) {
      role = 'MYSTERY CULPRIT';
      clue = 'You are secretly responsible for the fictional mystery. Keep your story believable and try not to be identified.';
      instruction = 'You may bluff in group chat or private messages. Do not reveal your role.';
    } else if (p.id === detective.id) {
      role = 'Detective';
      clue = `SPECIAL CLUE: The culprit was seen near ${location}. This is useful, but it does not prove who did it.`;
      instruction = 'Ask questions and help the group connect the evidence.';
    } else if (p.id === witness?.id) {
      role = 'Witness';
      clue = `You heard someone mention ${object}. You are not sure who said it.`;
      instruction = 'Share what you know when you think the time is right.';
    }
    room.secrets[p.id] = { role, clue, instruction };
    sendPrivate(p, 'game:private', room.secrets[p.id]);
  }
  room.caseData.publicStory = 'A treasured object has vanished from a strange old building. Everyone has a reason to be curious, and one player knows more than they are saying. Discuss the clues, message each other privately, and decide who you suspect.';
  schedule(room, 100000, () => beginMysteryVote(room));
}
function beginMysteryVote(room) {
  if (room.phase !== 'playing' || room.mode !== 'mystery') return;
  room.phase = 'voting'; room.votes = {};
  schedule(room, 35000, () => finishMystery(room));
  emitRoom(room);
}
function finishMystery(room) {
  if (room.phase !== 'voting' || room.mode !== 'mystery') return;
  clearRoomTimer(room);
  const tallies = {};
  for (const target of Object.values(room.votes)) tallies[target] = (tallies[target] || 0) + 1;
  const ranked = Object.entries(tallies).sort((a,b) => b[1]-a[1]);
  const top = ranked[0];
  const tie = ranked.length > 1 && ranked[0][1] === ranked[1][1];
  const caught = Boolean(top && !tie && top[0] === room.caseData.murdererId);
  const murderer = room.players.get(room.caseData.murdererId);
  const voteRows = [...room.players.values()].map(p => ({ voter: p.name, voterId: p.id, targetId: room.votes[p.id] || null, targetName: room.players.get(room.votes[p.id])?.name || 'No vote' }));
  room.results = {
    kind: 'mystery', headline: caught ? 'THE GROUP SOLVED THE CASE!' : 'THE CULPRIT GOT AWAY!',
    caught, culpritId: room.caseData.murdererId, culpritName: murderer?.name || 'Unknown',
    clue: `${room.caseData.object} was found near ${room.caseData.location}.`, votes: voteRows
  };
  room.phase = 'results'; emitRoom(room);
}
function startChapters(room, people) {
  const sections = ['The Beginning', 'The Middle', 'The Ending'];
  const shift = Math.floor(Math.random() * 3);
  people.forEach((p, index) => {
    const skipSection = (index + shift) % 3;
    room.secrets[p.id] = { skipSection, sections, instruction: `Your assigned number is Section ${skipSection + 1}. Leave that section blank and write the OTHER TWO sections. Everyone's versions will be revealed together.` };
    sendPrivate(p, 'game:private', room.secrets[p.id]);
  });
  room.caseData = { prompt: 'A tiny door appears in the back of an ordinary refrigerator. It has a brass handle, a note that says “PLEASE KNOCK”, and something on the other side is knocking back.' };
  schedule(room, 150000, () => finishChapters(room));
}
function finishChapters(room) {
  if (room.phase !== 'playing' || room.mode !== 'chapters') return;
  clearRoomTimer(room);
  room.phase = 'results';
  room.results = { kind: 'chapters', headline: 'THE STORY HAS BEEN REVEALED!', prompt: room.caseData.prompt, contributions: room.submissions };
  emitRoom(room);
}
function startCopycat(room, people) {
  const copycat = pick(people);
  const possibleTargets = people.filter(p => p.id !== copycat.id);
  const duplicateTarget = pick(possibleTargets);
  const otherWithSameTarget = pick(people.filter(p => p.id !== copycat.id && p.id !== duplicateTarget.id));
  const assignments = new Map();
  assignments.set(copycat.id, duplicateTarget);
  assignments.set(otherWithSameTarget.id, duplicateTarget);
  const remainingTargets = people.filter(p => p.id !== duplicateTarget.id);
  const remainingPlayers = people.filter(p => !assignments.has(p.id));
  for (const p of remainingPlayers) {
    const options = remainingTargets.filter(t => t.id !== p.id);
    assignments.set(p.id, pick(options.length ? options : remainingTargets));
  }
  room.caseData = { copycatId: copycat.id, prompt: 'Draw the avatar assigned to you. You have 90 seconds. One player has the same target as somebody else — can everyone spot the copycat?' };
  for (const p of people) {
    const target = assignments.get(p.id);
    const isCopycat = p.id === copycat.id;
    room.secrets[p.id] = {
      isCopycat,
      targetName: target.name,
      targetAvatar: target.avatar,
      targetColor: target.color,
      instruction: isCopycat ? 'You are the COPYCAT. Another player has also been assigned this same avatar. Try to copy it convincingly!' : 'Draw the avatar shown below. Keep your assignment secret until the reveal.'
    };
    sendPrivate(p, 'game:private', room.secrets[p.id]);
  }
  schedule(room, 90000, () => beginCopycatVote(room));
}
function beginCopycatVote(room) {
  if (room.phase !== 'playing' || room.mode !== 'copycat') return;
  room.phase = 'voting'; room.votes = {};
  schedule(room, 30000, () => finishCopycat(room));
  emitRoom(room);
}
function finishCopycat(room) {
  if (room.phase !== 'voting' || room.mode !== 'copycat') return;
  clearRoomTimer(room);
  const tallies = {};
  for (const target of Object.values(room.votes)) tallies[target] = (tallies[target] || 0) + 1;
  const ranked = Object.entries(tallies).sort((a,b) => b[1]-a[1]);
  const caught = Boolean(ranked[0] && ranked[0][0] === room.caseData.copycatId);
  const copycat = room.players.get(room.caseData.copycatId);
  room.results = {
    kind: 'copycat', headline: caught ? 'YOU FOUND THE COPYCAT!' : 'THE COPYCAT GOT AWAY!',
    caught, copycatId: room.caseData.copycatId, copycatName: copycat?.name || 'Unknown',
    votes: [...room.players.values()].map(p => ({ voter: p.name, targetName: room.players.get(room.votes[p.id])?.name || 'No vote' }))
  };
  room.phase = 'results'; emitRoom(room);
}
function pairKey(a, b) { return [a, b].sort().join(':'); }
function activePlayer(room, id) { return room?.players.get(id); }
function leaveRoom(socket, remove = false) {
  const code = socket.data.room;
  const playerId = socket.data.playerId;
  if (!code || !playerId) return;
  const room = rooms.get(code);
  if (!room) { socket.data.room = null; socket.data.playerId = null; return; }
  const player = room.players.get(playerId);
  if (remove) {
    room.players.delete(playerId);
    room.tokens.forEach((id, token) => { if (id === playerId) room.tokens.delete(token); });
    room.muted.delete(playerId);
    delete room.secrets[playerId]; delete room.submissions[playerId]; delete room.drawings[playerId]; delete room.votes[playerId];
  } else if (player) {
    player.connected = false; player.socketId = null;
  }
  if (room.countdownEndsAt) clearCountdown(room, false);
  socket.leave(code); socket.data.room = null; socket.data.playerId = null;
  if (room.hostId === playerId) {
    const next = connectedPlayers(room)[0] || [...room.players.values()][0]; if (next) room.hostId = next.id;
  }
  if (room.players.size === 0) { clearRoomTimer(room); clearCountdown(room, false); rooms.delete(code); return; }
  emitRoom(room);
}

io.on('connection', socket => {
  socket.on('villa:join', (data, callback) => {
    const name = safeName(data?.name).replace(/[^A-Za-z0-9 _.-]/g, '').trim().slice(0, 18) || `Guest-${socket.id.slice(0,4).toUpperCase()}`;
    const avatar = AVATARS.includes(data?.avatar) ? data.avatar : '🦊';
    const color = COLORS.includes(data?.color) ? data.color : COLORS[0];
    const visitor = { id: socket.id, name, avatar, color, x: (Math.random() - .5) * 12, z: 6.0 + Math.random() * .35, rotation: 0, emote: null, lastMove: 0 };
    villaVisitors.set(socket.id, visitor);
    socket.join(VILLA_ROOM);
    socket.emit('villa:players', publicVillaVisitors());
    socket.to(VILLA_ROOM).emit('villa:player-joined', { id: visitor.id, name, avatar, color, x: visitor.x, z: visitor.z, rotation: 0 });
    callback?.({ ok: true, id: socket.id, visitors: villaVisitors.size });
  });
  socket.on('villa:profile', data => { const visitor = villaVisitors.get(socket.id); if (!visitor) return; visitor.name = safeName(data?.name).replace(/[^A-Za-z0-9 _.-]/g, '').trim().slice(0,18) || visitor.name; visitor.avatar = AVATARS.includes(data?.avatar) ? data.avatar : visitor.avatar; visitor.color = COLORS.includes(data?.color) ? data.color : visitor.color; io.to(VILLA_ROOM).emit('villa:players', publicVillaVisitors()); });
  socket.on('villa:move', data => {
    const visitor = villaVisitors.get(socket.id);
    if (!visitor || !data) return;
    const now = Date.now();
    if (now - visitor.lastMove < 45) return;
    visitor.lastMove = now;
    visitor.x = Math.max(-7.2, Math.min(7.2, Number(data.x) || 0));
    visitor.z = Math.max(-5.7, Math.min(6.5, Number(data.z) || 0));
    visitor.rotation = Number.isFinite(Number(data.rotation)) ? Number(data.rotation) : 0;
    socket.to(VILLA_ROOM).emit('villa:player-moved', { id: visitor.id, x: visitor.x, z: visitor.z, rotation: visitor.rotation });
  });
  socket.on('villa:emote', data => {
    const visitor = villaVisitors.get(socket.id);
    const allowed = ['wave', 'dance', 'sparkle'];
    if (!visitor || !allowed.includes(data?.emote)) return;
    visitor.emote = data.emote;
    io.to(VILLA_ROOM).emit('villa:player-emote', { id: visitor.id, emote: visitor.emote, at: Date.now() });
  });
  socket.data.messageTimes = [];
  socket.on('room:create', (data, callback) => {
    if (socket.data.room) leaveRoom(socket, true);
    const { room, token } = newRoom(data || {}, socket);
    callback?.({ ok: true, code: room.code, playerId: socket.data.playerId, token });
    emitRoom(room);
    sendChatHistory(socket, room, socket.data.playerId);
  });
  socket.on('room:join', (data, callback) => {
    const code = String(data?.code || '').toUpperCase().trim();
    const room = rooms.get(code);
    if (!room) return callback?.({ ok: false, error: 'That room code was not found. Check it and try again.' });
    if (room.phase !== 'lobby') return callback?.({ ok: false, error: 'This game has already started. Ask the host to create a new room.' });
    if (room.players.size >= 12) return callback?.({ ok: false, error: 'This room is full (12 players maximum).' });
    if (socket.data.room) leaveRoom(socket, true);
    const { player, token } = addPlayer(room, data || {}, socket);
    callback?.({ ok: true, code, playerId: player.id, token });
    emitRoom(room); sendChatHistory(socket, room, player.id);
  });
  socket.on('room:reconnect', (data, callback) => {
    const room = rooms.get(String(data?.code || '').toUpperCase());
    const playerId = room?.tokens.get(data?.token);
    const player = playerId && room.players.get(playerId);
    if (!player) return callback?.({ ok: false, error: 'That saved seat has expired. Please join with a room code.' });
    if (player.socketId && player.socketId !== socket.id) {
      const old = io.sockets.sockets.get(player.socketId);
      if (old) { old.leave(room.code); old.data.room = null; old.data.playerId = null; }
    }
    player.connected = true; player.socketId = socket.id;
    socket.join(room.code); socket.data.room = room.code; socket.data.playerId = playerId;
    callback?.({ ok: true, code: room.code, playerId, host: room.hostId === playerId });
    emitRoom(room); sendChatHistory(socket, room, playerId);
    if (room.secrets[playerId] && room.phase === 'playing') socket.emit('game:private', room.secrets[playerId]);
  });
  socket.on('player:update-profile', (data, callback) => {
    const room = rooms.get(socket.data.room); const player = activePlayer(room, socket.data.playerId);
    if (!player || room.phase !== 'lobby') return callback?.({ ok: false, error: 'Change your avatar in the lobby before the game starts.' });
    if (data?.name) player.name = safeName(data.name);
    if (AVATARS.includes(data?.avatar)) player.avatar = data.avatar;
    if (COLORS.includes(data?.color)) player.color = data.color;
    emitRoom(room); callback?.({ ok: true });
  });
  socket.on('player:ready', () => {
    const room = rooms.get(socket.data.room); const player = activePlayer(room, socket.data.playerId);
    if (!player || room.phase !== 'lobby') return;
    player.ready = !player.ready;
    if (room.countdownEndsAt && !player.ready) clearCountdown(room, false);
    emitRoom(room);
  });
  socket.on('game:start', () => {
    const room = rooms.get(socket.data.room);
    if (!room || room.hostId !== socket.data.playerId || room.phase !== 'lobby') return;
    if (room.countdownEndsAt) { clearCountdown(room, false); emitRoom(room); return; }
    const people = connectedPlayers(room);
    const minimum = MODE_INFO[room.mode].min;
    if (people.length < minimum) return socket.emit('game:error', `${MODE_INFO[room.mode].name} needs at least ${minimum} players.`);
    if (people.some(p => !p.ready)) return socket.emit('game:error', 'Everyone needs to press Ready first.');
    beginCountdown(room);
  });
  socket.on('mystery:ready', () => {
    const room = rooms.get(socket.data.room); const id = socket.data.playerId;
    if (!room || room.mode !== 'mystery' || room.phase !== 'playing') return;
    room.discussionReady[id] = true;
    if (connectedPlayers(room).every(p => room.discussionReady[p.id])) beginMysteryVote(room);
    else emitRoom(room);
  });
  socket.on('mystery:vote', (targetId, callback) => {
    const room = rooms.get(socket.data.room); const id = socket.data.playerId;
    if (!room || room.mode !== 'mystery' || room.phase !== 'voting' || room.votes[id]) return callback?.({ ok: false, error: 'Your vote is already locked or voting is closed.' });
    if (!room.players.has(targetId) || targetId === id) return callback?.({ ok: false, error: 'Choose another player.' });
    room.votes[id] = targetId; callback?.({ ok: true });
    if (connectedPlayers(room).every(p => room.votes[p.id])) finishMystery(room); else emitRoom(room);
  });
  socket.on('chapters:submit', (data, callback) => {
    const room = rooms.get(socket.data.room); const id = socket.data.playerId;
    if (!room || room.mode !== 'chapters' || room.phase !== 'playing' || room.submissions[id]) return callback?.({ ok: false, error: 'Your chapters are already submitted or this round is closed.' });
    const secret = room.secrets[id];
    if (!secret) return callback?.({ ok: false, error: 'Your private assignment could not be found.' });
    const content = {};
    for (let i = 0; i < 3; i++) {
      if (i === secret.skipSection) continue;
      const value = safeText(data?.[`section${i+1}`], 1200);
      if (!value) return callback?.({ ok: false, error: `Please write Section ${i+1}.` });
      content[`section${i+1}`] = value;
    }
    room.submissions[id] = { name: room.players.get(id)?.name || 'Player', skipSection: secret.skipSection, content };
    callback?.({ ok: true });
    if (connectedPlayers(room).every(p => room.submissions[p.id])) finishChapters(room); else emitRoom(room);
  });
  socket.on('drawing:submit', (dataUrl, callback) => {
    const room = rooms.get(socket.data.room); const id = socket.data.playerId;
    if (!room || room.mode !== 'copycat' || room.phase !== 'playing' || room.drawings[id]) return callback?.({ ok: false, error: 'Your drawing is already submitted or the round has closed.' });
    if (typeof dataUrl !== 'string' || dataUrl.length > 900000 || !/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) return callback?.({ ok: false, error: 'That drawing could not be saved. Try a simpler picture.' });
    room.drawings[id] = dataUrl; callback?.({ ok: true });
    if (connectedPlayers(room).every(p => room.drawings[p.id])) beginCopycatVote(room); else emitRoom(room);
  });
  socket.on('copycat:vote', (targetId, callback) => {
    const room = rooms.get(socket.data.room); const id = socket.data.playerId;
    if (!room || room.mode !== 'copycat' || room.phase !== 'voting' || room.votes[id]) return callback?.({ ok: false, error: 'Your vote is already locked or voting is closed.' });
    if (!room.players.has(targetId) || targetId === id) return callback?.({ ok: false, error: 'Choose another artist.' });
    room.votes[id] = targetId; callback?.({ ok: true });
    if (connectedPlayers(room).every(p => room.votes[p.id])) finishCopycat(room); else emitRoom(room);
  });
  socket.on('chat:send', (data, callback) => {
    const room = rooms.get(socket.data.room); const sender = activePlayer(room, socket.data.playerId);
    if (!room || !sender) return callback?.({ ok: false, error: 'You are not in an active room.' });
    const now = Date.now();
    socket.data.messageTimes = socket.data.messageTimes.filter(t => now - t < 5000);
    if (socket.data.messageTimes.length >= 7) return callback?.({ ok: false, error: 'Slow down a little before sending another message.' });
    socket.data.messageTimes.push(now);
    const text = safeText(data?.text, 350);
    if (!text) return callback?.({ ok: false, error: 'Write a message first.' });
    if (room.muted.has(sender.id)) return callback?.({ ok: false, error: 'The host has muted chat for your account in this room.' });
    const message = { id: crypto.randomUUID(), fromId: sender.id, fromName: sender.name, avatar: sender.avatar, text, time: now };
    if (data?.to) {
      const recipient = room.players.get(String(data.to));
      if (!recipient || recipient.id === sender.id) return callback?.({ ok: false, error: 'That player is not available for a private message.' });
      const key = pairKey(sender.id, recipient.id);
      const list = room.privateMessages.get(key) || [];
      list.push(message); room.privateMessages.set(key, list.slice(-80));
      sendPrivate(sender, 'chat:message', { ...message, direct: true, threadId: recipient.id });
      sendPrivate(recipient, 'chat:message', { ...message, direct: true, threadId: sender.id });
    } else {
      room.groupMessages.push(message); room.groupMessages = room.groupMessages.slice(-80);
      io.to(room.code).emit('chat:message', { ...message, direct: false, threadId: 'group' });
    }
    callback?.({ ok: true });
  });
  socket.on('chat:report', (data, callback) => {
    const room = rooms.get(socket.data.room); const reporter = activePlayer(room, socket.data.playerId);
    if (!room || !reporter) return callback?.({ ok: false, error: 'You are not in a room.' });
    const messageId = safeText(data?.messageId, 80);
    const allMessages = [...room.groupMessages, ...[...room.privateMessages.values()].flat()];
    const reportedMessage = allMessages.find(message => message.id === messageId);
    const report = { reporter: reporter.name, messageId, reportedPlayer: reportedMessage?.fromName || 'Unknown player', reportedText: reportedMessage?.text || '(message not found)', reason: safeText(data?.reason || 'Inappropriate chat', 120), time: Date.now() };
    room.reports.push(report);
    const host = room.players.get(room.hostId);
    sendPrivate(host, 'moderation:report', report);
    callback?.({ ok: true });
  });
  socket.on('chat:mute', (playerId, callback) => {
    const room = rooms.get(socket.data.room);
    if (!room || room.hostId !== socket.data.playerId || !room.players.has(playerId) || playerId === room.hostId) return callback?.({ ok: false, error: 'Only the host can mute another player.' });
    room.muted.add(playerId);
    sendPrivate(room.players.get(playerId), 'chat:muted', {});
    callback?.({ ok: true });
  });
  socket.on('game:again', () => {
    const room = rooms.get(socket.data.room);
    if (!room || room.hostId !== socket.data.playerId || room.phase !== 'results') return;
    startGame(room);
  });
  socket.on('room:leave', () => leaveRoom(socket, true));
  socket.on('disconnect', () => { villaVisitors.delete(socket.id); io.to(VILLA_ROOM).emit('villa:player-left', { id: socket.id }); leaveRoom(socket, false); });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Partwithme.exe v5 running on http://localhost:${PORT}`));
