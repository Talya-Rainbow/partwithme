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
app.get('/health', (_, res) => res.json({ ok: true, game: 'Partwithme.exe', version: '8.0-spaceship-escape' }));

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
  copycat: { name: 'Copycat Sketch', emoji: '🎨', min: 3 },
  quiz: { name: 'Quiz Party', emoji: '🧠', min: 2 },
  wouldyou: { name: 'Would You Rather', emoji: '🤔', min: 2 },
  spaceship: { name: 'Spaceship Escape', emoji: '🚀', min: 2 }
};

const MYSTERY_PLACES = [
  { id: 'entryHall', name: 'Entry Hall', emoji: '🚪', action: 'Check the visitor log' },
  { id: 'clockTower', name: 'Clock Tower', emoji: '🕰️', action: 'Inspect the clock record' },
  { id: 'oldLibrary', name: 'Old Library', emoji: '📚', action: 'Search the reading desk' },
  { id: 'conservatory', name: 'Conservatory', emoji: '🌿', action: 'Look for a trail' },
  { id: 'archive', name: 'Archive Room', emoji: '🗝️', action: 'Open the caretaker’s note' }
];
const MYSTERY_TOKENS = [
  'silver feather pin', 'amber star badge', 'blue glass charm', 'copper leaf brooch',
  'violet ribbon', 'tiny brass compass', 'pearl button', 'golden bell charm',
  'green marble pendant', 'paper moon badge', 'crystal raindrop', 'orange thread bracelet'
];
const MYSTERY_ALIBIS = [
  'the Moon Garden', 'the Glass Conservatory', 'the Music Room', 'the Old Library',
  'the Clock Tower landing', 'the Rooftop Terrace', 'the Kitchen', 'the Art Room'
];
const MYSTERY_CASES = [
  { object: 'Moonstone', event: 'Moonlight Festival', scene: 'Star Gallery', time: '8:42 PM' },
  { object: 'Golden Recipe Book', event: 'Midnight Bake-Off', scene: 'Grand Pantry', time: '7:18 PM' },
  { object: 'Clockwork Owl', event: 'Wonderland Open House', scene: 'Music Hall', time: '6:35 PM' },
  { object: 'Crystal Crown', event: 'Lantern Ball', scene: 'Mirror Ballroom', time: '9:05 PM' }
];
const QUIZ_QUESTIONS = [
  { question: 'Which planet is famous for its big rings?', options: ['Mars','Saturn','Venus','Mercury'], correct: 1, explanation: 'Saturn’s rings are made mostly of ice and rocky pieces.' },
  { question: 'How many sides does a hexagon have?', options: ['Five','Six','Seven','Eight'], correct: 1, explanation: 'A hexagon has six sides.' },
  { question: 'Which animal is known for changing its skin colour?', options: ['Chameleon','Penguin','Giraffe','Otter'], correct: 0, explanation: 'Chameleons can change colour for communication and other reasons.' },
  { question: 'Which instrument usually has black and white keys?', options: ['Flute','Drum kit','Piano','Violin'], correct: 2, explanation: 'A piano is played using a keyboard of black and white keys.' },
  { question: 'What do we call a pattern of stars that makes a picture?', options: ['A constellation','A crater','An orbit','A comet'], correct: 0, explanation: 'A constellation is a named pattern of stars.' },
  { question: 'What sweet liquid do bees collect from flowers?', options: ['Juice','Nectar','Rainwater','Sap'], correct: 1, explanation: 'Bees collect nectar, which they use to make honey.' },
  { question: 'Which is the largest ocean on Earth?', options: ['Atlantic','Indian','Arctic','Pacific'], correct: 3, explanation: 'The Pacific Ocean is the largest.' },
  { question: 'What is a baby frog called?', options: ['Cub','Tadpole','Calf','Hatchling'], correct: 1, explanation: 'A young frog begins life as a tadpole.' },
  { question: 'Which of these is a polygon with exactly three sides?', options: ['Circle','Square','Triangle','Pentagon'], correct: 2, explanation: 'A triangle has exactly three sides.' },
  { question: 'Which fruit is known for having seeds on the outside?', options: ['Strawberry','Peach','Banana','Orange'], correct: 0, explanation: 'The small dots on a strawberry are its fruits, each containing a seed.' },
  { question: 'What direction does a compass needle point toward?', options: ['South','East','North','West'], correct: 2, explanation: 'A compass needle aligns with Earth’s magnetic field and points roughly north.' },
  { question: 'Which season usually comes after autumn?', options: ['Spring','Winter','Summer','Monsoon'], correct: 1, explanation: 'In the usual four-season cycle, winter follows autumn.' }
];
const WOULD_YOU_QUESTIONS = [
  { question: 'Which magical place would you visit for a whole day?', options: ['A floating library in the clouds', 'A glowing underwater city'] },
  { question: 'Which helpful companion would you choose?', options: ['A tiny dragon that gives advice', 'A robot that builds anything'] },
  { question: 'What would you rather have for a week?', options: ['A room that changes its theme every morning', 'A backpack with unlimited pockets'] },
  { question: 'Which mystery would you investigate?', options: ['Who keeps leaving friendly notes?', 'Why does the old clock sometimes sing?'] },
  { question: 'Which event would you attend?', options: ['A moonlight garden festival', 'A festival inside a giant tree'] },
  { question: 'Which game world sounds more fun?', options: ['A city built on moving trains', 'A village where every house is a different season'] },
  { question: 'Which creative power would you pick?', options: ['Bring your drawings to life', 'Turn stories into places you can explore'] },
  { question: 'Which pet would you choose?', options: ['A miniature cloud that changes shape', 'A fox that can speak in riddles'] },
  { question: 'Where would you spend a rainy afternoon?', options: ['A cosy café with board games', 'A huge museum with secret rooms'] },
  { question: 'Which ability would be more useful?', options: ['Understand every language', 'Remember every book you read'] },
  { question: 'Which door would you open?', options: ['A door covered in glowing stars', 'A door with music coming from behind it'] },
  { question: 'What would you rather create with friends?', options: ['A ridiculous comedy movie', 'A mysterious adventure game'] }
];

function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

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
    submitted: room.mode === 'chapters' ? Boolean(room.submissions[p.id]) : room.mode === 'copycat' ? (room.phase === 'playing' ? Boolean(room.drawings[p.id]) : Boolean(room.votes[p.id])) : room.mode === 'quiz' ? Boolean(room.quiz?.answers?.[p.id]) : room.mode === 'wouldyou' ? Boolean(room.wouldYou?.answers?.[p.id]) : (room.phase === 'voting' ? Boolean(room.votes[p.id]) : Boolean(room.discussionReady[p.id])),
    discussionReady: Boolean(room.discussionReady[p.id])
  }));
  const result = room.phase === 'results' || room.phase === 'finished';
  const drawingReveal = room.mode === 'copycat' && (room.phase === 'voting' || result)
    ? Object.entries(room.drawings).map(([playerId, data]) => ({ playerId, name: room.players.get(playerId)?.name || 'Player', avatar: room.players.get(playerId)?.avatar || '🎭', drawing: data }))
    : [];
  const mysteryEvidence = room.mode === 'mystery'
    ? Object.entries(room.caseData?.evidence || {}).filter(([placeId]) => room.mysteryFound?.[placeId]).map(([placeId, item]) => ({
        placeId, ...item, foundBy: room.players.get(room.mysteryFound[placeId])?.name || 'A player'
      }))
    : [];
  const mysterySketches = room.mode === 'mystery'
    ? Object.entries(room.mysterySketches || {}).map(([playerId, drawing]) => ({
        playerId, name: room.players.get(playerId)?.name || 'Player', avatar: room.players.get(playerId)?.avatar || '🎨', drawing
      }))
    : [];
  return {
    code: room.code, hostId: room.hostId, mode: room.mode, modeInfo: MODE_INFO[room.mode],
    phase: room.phase, deadline: room.deadline, countdownEndsAt: room.countdownEndsAt || null, players,
    groupMessages: room.groupMessages.slice(-60),
    submissions: result && room.mode === 'chapters' ? room.submissions : {},
    drawings: drawingReveal,
    mysteryTitle: room.mode === 'mystery' ? room.caseData?.title : null,
    mysteryStory: room.mode === 'mystery' ? room.caseData?.publicStory : null,
    mysteryPlaces: room.mode === 'mystery' ? MYSTERY_PLACES.map(place => ({ ...place, found: Boolean(room.mysteryFound?.[place.id]) })) : [],
    mysteryEvidence,
    mysterySearches: room.mode === 'mystery' ? (room.mysterySearches || {}) : {},
    mysteryStage: room.mode === 'mystery' ? (room.mysteryStage || 'investigation') : null,
    mysterySketches,
    mysteryStatements: room.mode === 'mystery' ? Object.entries(room.mysteryStatements || {}).map(([playerId, statement]) => ({
      playerId, name: room.players.get(playerId)?.name || 'Player', avatar: room.players.get(playerId)?.avatar || '🙂',
      keepsake: statement.keepsake, alibi: statement.alibi
    })) : [],
    mysteryDeduction: room.mode === 'mystery' && room.mysteryFound?.entryHall && room.mysteryFound?.clockTower
      ? { keepsake: room.caseData?.culpritToken, lockedAlibi: room.caseData?.culpritAlibi } : null,
    wouldYouCurrent: room.mode === 'wouldyou' && room.phase === 'playing' && room.wouldYou?.questions?.[room.wouldYou.index]
      ? {
          question: room.wouldYou.questions[room.wouldYou.index].question,
          options: room.wouldYou.questions[room.wouldYou.index].options,
          index: room.wouldYou.index, total: room.wouldYou.questions.length,
          stage: room.wouldYou.stage, answeredCount: Object.keys(room.wouldYou.answers).length,
          counts: room.wouldYou.stage === 'reveal' ? [0,1].map(choice => Object.values(room.wouldYou.answers).filter(a => a.choice === choice).length) : null,
          lastReveal: room.wouldYou.lastReveal || null
        } : null,
    quizCurrent: room.mode === 'quiz' && room.phase === 'playing' && room.quiz?.questions?.[room.quiz.index] ? { question: room.quiz.questions[room.quiz.index].question, options: room.quiz.questions[room.quiz.index].options, index: room.quiz.index, total: room.quiz.questions.length, answeredCount: Object.keys(room.quiz.answers).length, lastReveal: room.quiz.lastReveal || null } : null,
    votesSubmitted: room.phase === 'voting' ? Object.keys(room.votes).length : 0,
    chapterSubmissionsCount: Object.keys(room.submissions).length,
    drawingsSubmitted: Object.keys(room.drawings).length,
    phaseInfo: room.phase === 'playing' && room.mode === 'mystery'
      ? { stage: room.mysteryStage, cluesFound: mysteryEvidence.length, cluesTotal: MYSTERY_PLACES.length, discussionReady: Object.keys(room.discussionReady).length }
      : null,
    spaceship: room.mode === 'spaceship' ? { solved: room.spaceship?.solved || {}, stations: ['power','navigation','comms'], players: connectedPlayers(room).map(p => ({ id:p.id, name:p.name, avatar:p.avatar })) } : null,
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
    deadline: null, timer: null, countdownEndsAt: null, countdownTimer: null, caseData: null,
    mysteryStage: null, mysteryFound: {}, mysterySearches: {}, mysterySketches: {}, mysteryStatements: {}, quiz: null, wouldYou: null, spaceship: null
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
  room.mysteryStage = null; room.mysteryFound = {}; room.mysterySearches = {}; room.mysterySketches = {}; room.mysteryStatements = {}; room.quiz = null; room.wouldYou = null; room.spaceship = null;
  for (const player of people) { player.ready = false; }

  if (room.mode === 'mystery') startMystery(room, people);
  else if (room.mode === 'chapters') startChapters(room, people);
  else if (room.mode === 'quiz') startQuiz(room, people);
  else if (room.mode === 'wouldyou') startWouldYou(room, people);
  else if (room.mode === 'spaceship') startSpaceship(room, people);
  else startCopycat(room, people);
  emitRoom(room);
}

function startSpaceship(room, people) {
  room.spaceship = { solved: {}, startedAt: Date.now() };
  room.results = null;
  schedule(room, 8 * 60 * 1000, () => finishSpaceship(room, false));
}
function finishSpaceship(room, escaped) {
  if (room.phase !== 'playing' || room.mode !== 'spaceship') return;
  clearRoomTimer(room);
  room.phase = 'results';
  const solvedCount = Object.keys(room.spaceship?.solved || {}).length;
  room.results = {
    kind: 'spaceship',
    escaped,
    headline: escaped ? 'THE CREW MADE IT HOME!' : 'THE SHIP IS STILL DRIFTING…',
    detail: escaped
      ? 'Your crew restored the power, plotted a safe route and sent the rescue signal. Great teamwork!'
      : `Your crew restored ${solvedCount} of 3 ship systems before time ran out. Try another flight together.`,
    solvedCount
  };
  emitRoom(room);
}

function startMystery(room, people) {
  const culprit = pick(people);
  const detective = pick(people.filter(p => p.id !== culprit.id));
  const witness = people.find(p => p.id !== culprit.id && p.id !== detective.id);
  const caseTemplate = pick(MYSTERY_CASES);
  const tokenBag = shuffle(MYSTERY_TOKENS).slice(0, people.length);
  const lockedAlibi = pick(MYSTERY_ALIBIS);
  const otherAlibis = MYSTERY_ALIBIS.filter(place => place !== lockedAlibi);
  const tokenByPlayer = {};
  const alibiByPlayer = {};
  people.forEach((p, index) => {
    tokenByPlayer[p.id] = tokenBag[index];
    alibiByPlayer[p.id] = p.id === culprit.id ? lockedAlibi : pick(otherAlibis);
  });
  const culpritToken = tokenByPlayer[culprit.id];
  const evidence = {
    entryHall: {
      title: 'A personal keepsake', category: 'Physical evidence',
      text: `A ${culpritToken} was found beside the ${caseTemplate.scene}. Each guest received a different keepsake at the start of the evening. Ask everyone which keepsake they were carrying.`
    },
    clockTower: {
      title: 'The locked-room record', category: 'Timeline evidence',
      text: `The clock log confirms that ${lockedAlibi} was locked for its automatic cleaning cycle at ${caseTemplate.time}. Anyone who says they were there at that moment could not have been telling the truth.`
    },
    oldLibrary: {
      title: 'A torn note', category: 'Motive evidence',
      text: `The note reads: “I need the ${caseTemplate.object} before the final bell. Nobody will notice until the lights come back.” It suggests the object was taken on purpose, but it does not name anyone.`
    },
    conservatory: {
      title: 'A trail through the flowers', category: 'Movement evidence',
      text: `A trail of tiny silver paper stars leads away from the ${caseTemplate.scene} and stops beside the fountain. Someone hurried out, but the trail alone does not identify them.`
    },
    archive: {
      title: 'The caretaker’s report', category: 'Forensic evidence',
      text: `The case in the ${caseTemplate.scene} was opened with its proper key. There was no damage. The culprit must have had a chance to approach it before the room was closed.`
    }
  };
  room.caseData = {
    title: `The Missing ${caseTemplate.object}`,
    culpritId: culprit.id,
    object: caseTemplate.object,
    event: caseTemplate.event,
    scene: caseTemplate.scene,
    time: caseTemplate.time,
    culpritToken,
    culpritAlibi: lockedAlibi,
    evidence,
    publicStory: `During the ${caseTemplate.event}, the ${caseTemplate.object} vanished from the ${caseTemplate.scene}. The room was full of guests, and somebody's story does not fit the evidence. Search the manor, compare keepsakes and alibis, and work out who took it.`
  };

  for (const p of people) {
    let role = 'Investigator';
    let instruction = 'Explore the manor. Share your keepsake and alibi with the group when it helps, and compare what everyone says with the evidence.';
    let specialInfo = '';
    if (p.id === culprit.id) {
      role = 'THE CULPRIT';
      instruction = 'You took the missing object. Your official case-board statement will show your assigned keepsake and alibi, so the evidence can identify you. Try to persuade the group during discussion, but you cannot edit the official record.';
      specialInfo = 'Your objective: avoid being identified through discussion and voting. The official clues are fixed for every player.';
    } else if (p.id === detective.id) {
      role = 'Detective';
      instruction = 'You have an extra job: keep track of contradictions. Ask players about their keepsakes and alibis, then compare their public statements with the evidence board.';
      specialInfo = 'Detective tip: the keepsake clue and the locked-location clue are the two key clues. A matching keepsake AND impossible alibi point to the same person.';
    } else if (p.id === witness?.id) {
      role = 'Witness';
      instruction = 'You noticed something unusual near the scene. Share your observation when the group starts comparing stories.';
      specialInfo = `You remember seeing a ${culpritToken} near the ${caseTemplate.scene}, but you did not see who dropped it.`;
    }
    const secret = {
      role, instruction, specialInfo, time: caseTemplate.time,
      keepsake: tokenByPlayer[p.id],
      alibi: alibiByPlayer[p.id],
      clue: `Your personal keepsake is a ${tokenByPlayer[p.id]}. Your alibi is that you were in ${alibiByPlayer[p.id]} at ${caseTemplate.time}. The culprit's alibi is not truthful.`,
      mysteryChoices: { keepsakes: MYSTERY_TOKENS, alibis: MYSTERY_ALIBIS }
    };
    room.secrets[p.id] = secret;
    sendPrivate(p, 'game:private', secret);
  }
  room.mysteryStage = 'investigation';
  room.mysteryFound = {};
  room.mysterySearches = {};
  room.mysterySketches = {};
  room.mysteryStatements = {};
  schedule(room, 120000, () => beginMysteryDiscussion(room));
}

function beginMysteryDiscussion(room) {
  if (room.phase !== 'playing' || room.mode !== 'mystery' || room.mysteryStage !== 'investigation') return;
  room.mysteryStage = 'discussion';
  room.discussionReady = {};
  schedule(room, 90000, () => beginMysteryVote(room));
  emitRoom(room);
}

function beginMysteryVote(room) {
  if (room.phase !== 'playing' || room.mode !== 'mystery') return;
  clearRoomTimer(room);
  room.phase = 'voting'; room.mysteryStage = 'voting'; room.votes = {};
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
  const caught = Boolean(top && !tie && top[0] === room.caseData.culpritId);
  const culprit = room.players.get(room.caseData.culpritId);
  const voteRows = [...room.players.values()].map(p => ({ voter: p.name, voterId: p.id, targetId: room.votes[p.id] || null, targetName: room.players.get(room.votes[p.id])?.name || 'No vote' }));
  const evidence = Object.entries(room.caseData.evidence).map(([placeId, item]) => ({ place: MYSTERY_PLACES.find(p => p.id === placeId)?.name || placeId, title: item.title, text: item.text, found: Boolean(room.mysteryFound[placeId]) }));
  room.results = {
    kind: 'mystery', headline: caught ? 'THE GROUP SOLVED THE CASE!' : 'THE MYSTERY REMAINS UNSOLVED!',
    caught, culpritId: room.caseData.culpritId, culpritName: culprit?.name || 'Unknown',
    object: room.caseData.object, scene: room.caseData.scene, event: room.caseData.event,
    culpritKeepsake: room.caseData.culpritToken, culpritAlibi: room.caseData.culpritAlibi,
    explanation: `${culprit?.name || 'The culprit'} had the ${room.caseData.culpritToken} that was found beside the ${room.caseData.scene}. Their alibi placed them in ${room.caseData.culpritAlibi}, but the clock record proves that place was locked at ${room.caseData.time}. Those two clues point to the same person.`,
    evidence, votes: voteRows,
    sketches: Object.entries(room.mysterySketches).map(([playerId, drawing]) => ({ playerId, name: room.players.get(playerId)?.name || 'Player', avatar: room.players.get(playerId)?.avatar || '🎨', drawing }))
  };
  room.phase = 'results'; room.mysteryStage = 'results'; emitRoom(room);
}
function startQuiz(room, people) {
  for (const player of people) player.score = 0;
  room.quiz = { questions: shuffle(QUIZ_QUESTIONS).slice(0, 8), index: 0, answers: {}, recap: [], lastReveal: null };
  schedule(room, 20000, () => advanceQuiz(room));
}

function advanceQuiz(room) {
  if (room.phase !== 'playing' || room.mode !== 'quiz' || !room.quiz) return;
  clearRoomTimer(room);
  const current = room.quiz.questions[room.quiz.index];
  if (current && !room.quiz.recap.some(entry => entry.index === room.quiz.index)) {
    const correctPlayers = Object.entries(room.quiz.answers).filter(([,answer]) => answer.correct).map(([playerId]) => room.players.get(playerId)?.name || 'Player');
    room.quiz.lastReveal = {
      index: room.quiz.index, question: current.question,
      correctAnswer: current.options[current.correct], explanation: current.explanation,
      correctPlayers
    };
    room.quiz.recap.push({ index: room.quiz.index, question: current.question, options: current.options, correct: current.correct, explanation: current.explanation });
  }
  room.quiz.index += 1;
  if (room.quiz.index >= room.quiz.questions.length) return finishQuiz(room);
  room.quiz.answers = {};
  schedule(room, 20000, () => advanceQuiz(room));
  emitRoom(room);
}

function finishQuiz(room) {
  if (room.phase !== 'playing' || room.mode !== 'quiz' || !room.quiz) return;
  clearRoomTimer(room);
  const leaderboard = [...room.players.values()].map(player => ({ id: player.id, name: player.name, avatar: player.avatar, score: player.score || 0 }))
    .sort((a,b) => b.score - a.score || a.name.localeCompare(b.name));
  room.results = {
    kind: 'quiz', headline: leaderboard[0] ? `${leaderboard[0].name} is the Quiz Champion!` : 'Quiz complete!',
    winner: leaderboard[0]?.name || 'Nobody', leaderboard,
    recap: room.quiz.recap.map(entry => ({ question: entry.question, options: entry.options, correct: entry.correct, explanation: entry.explanation }))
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
function startWouldYou(room, people) {
  for (const player of people) player.score = 0;
  room.wouldYou = { questions: shuffle(WOULD_YOU_QUESTIONS).slice(0, 8), index: 0, answers: {}, stage: 'choice', recap: [], lastReveal: null };
  schedule(room, 25000, () => revealWouldYou(room));
}

function revealWouldYou(room) {
  if (room.phase !== 'playing' || room.mode !== 'wouldyou' || !room.wouldYou || room.wouldYou.stage !== 'choice') return;
  clearRoomTimer(room);
  const current = room.wouldYou.questions[room.wouldYou.index];
  const counts = [0, 1].map(choice => Object.values(room.wouldYou.answers).filter(answer => answer.choice === choice).length);
  room.wouldYou.stage = 'reveal';
  room.wouldYou.lastReveal = { question: current.question, options: current.options, counts };
  room.wouldYou.recap.push({ question: current.question, options: current.options, counts });
  emitRoom(room);
  schedule(room, 6500, () => advanceWouldYou(room));
}

function advanceWouldYou(room) {
  if (room.phase !== 'playing' || room.mode !== 'wouldyou' || !room.wouldYou) return;
  clearRoomTimer(room);
  room.wouldYou.index += 1;
  if (room.wouldYou.index >= room.wouldYou.questions.length) return finishWouldYou(room);
  room.wouldYou.answers = {};
  room.wouldYou.stage = 'choice';
  schedule(room, 25000, () => revealWouldYou(room));
  emitRoom(room);
}

function finishWouldYou(room) {
  if (room.phase !== 'playing' || room.mode !== 'wouldyou' || !room.wouldYou) return;
  clearRoomTimer(room);
  const leaderboard = [...room.players.values()].map(player => ({ id: player.id, name: player.name, avatar: player.avatar, score: player.score || 0 }))
    .sort((a,b) => b.score - a.score || a.name.localeCompare(b.name));
  room.results = {
    kind: 'wouldyou', headline: 'THE GROUP HAS MADE ITS CHOICES!',
    leaderboard, recap: room.wouldYou.recap
  };
  room.phase = 'results';
  emitRoom(room);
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
    delete room.secrets[playerId]; delete room.submissions[playerId]; delete room.drawings[playerId]; delete room.votes[playerId]; delete room.mysterySearches[playerId]; delete room.mysterySketches[playerId]; delete room.mysteryStatements[playerId]; if (room.wouldYou) delete room.wouldYou.answers[playerId];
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
  socket.on('room:set-mode', (modeValue, callback) => {
    const room = rooms.get(socket.data.room);
    if (!room || room.phase !== 'lobby' || room.hostId !== socket.data.playerId) {
      return callback?.({ ok: false, error: 'Only the host can change the game before the round starts.' });
    }
    const mode = String(modeValue || '');
    if (!MODE_INFO[mode]) return callback?.({ ok: false, error: 'That game mode is not available.' });
    if (room.mode !== mode) {
      clearCountdown(room, false);
      room.mode = mode;
      for (const player of room.players.values()) player.ready = false;
      emitRoom(room);
    }
    callback?.({ ok: true, mode: room.mode });
  });
  socket.on('player:ready', () => {
    const room = rooms.get(socket.data.room); const player = activePlayer(room, socket.data.playerId);
    if (!player || room.phase !== 'lobby') return;
    player.ready = !player.ready;
    if (room.countdownEndsAt && !player.ready) {
      clearCountdown(room, false);
      emitRoom(room);
      return;
    }
    const people = connectedPlayers(room);
    if (people.length >= MODE_INFO[room.mode].min && people.every(p => p.ready)) {
      beginCountdown(room);
      return;
    }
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

  socket.on('spaceship:solve', (data, callback) => {
    const room = rooms.get(socket.data.room);
    const player = activePlayer(room, socket.data.playerId);
    if (!room || room.mode !== 'spaceship' || room.phase !== 'playing' || !player || !room.spaceship) {
      return callback?.({ ok: false, error: 'This ship system is not available right now.' });
    }
    const station = String(data?.station || '');
    const answer = String(data?.answer || '').trim().toUpperCase();
    const expected = { power: 'BLUE-GOLD-BLUE-MINT', navigation: 'MOON-EARTH-MARS', comms: 'STAR' };
    if (!Object.prototype.hasOwnProperty.call(expected, station)) return callback?.({ ok: false, error: 'Unknown ship system.' });
    if (room.spaceship.solved[station]) return callback?.({ ok: false, error: 'Your crew has already repaired this system.' });
    if (answer !== expected[station]) return callback?.({ ok: false, error: 'That solution did not work. Recheck the clue and try again.' });
    room.spaceship.solved[station] = { playerId: player.id, playerName: player.name, at: Date.now() };
    callback?.({ ok: true });
    if (Object.keys(room.spaceship.solved).length === 3) finishSpaceship(room, true);
    else emitRoom(room);
  });

  socket.on('quiz:answer', (optionIndex, callback) => {
    const room = rooms.get(socket.data.room);
    const id = socket.data.playerId;
    const player = activePlayer(room, id);
    const question = room?.quiz?.questions?.[room.quiz.index];
    if (!room || room.mode !== 'quiz' || room.phase !== 'playing' || !question || !player) return callback?.({ ok: false, error: 'This quiz question is closed.' });
    if (room.quiz.answers[id]) return callback?.({ ok: false, error: 'Your answer is already locked in.' });
    const choice = Number(optionIndex);
    if (!Number.isInteger(choice) || choice < 0 || choice >= question.options.length) return callback?.({ ok: false, error: 'Choose one of the four answers.' });
    const correct = choice === question.correct;
    const secondsLeft = Math.max(0, Math.ceil((room.deadline - Date.now()) / 1000));
    const points = correct ? 100 + secondsLeft * 3 : 0;
    player.score = (player.score || 0) + points;
    room.quiz.answers[id] = { choice, correct, points };
    callback?.({ ok: true, correct, points });
    if (connectedPlayers(room).every(p => room.quiz.answers[p.id])) advanceQuiz(room);
    else emitRoom(room);
  });
  socket.on('wouldyou:answer', (choiceValue, callback) => {
    const room = rooms.get(socket.data.room);
    const id = socket.data.playerId;
    const player = activePlayer(room, id);
    if (!room || room.mode !== 'wouldyou' || room.phase !== 'playing' || !room.wouldYou || room.wouldYou.stage !== 'choice' || !player) {
      return callback?.({ ok: false, error: 'This question is closed.' });
    }
    if (room.wouldYou.answers[id]) return callback?.({ ok: false, error: 'Your choice is already locked in.' });
    const choice = Number(choiceValue);
    if (!Number.isInteger(choice) || (choice !== 0 && choice !== 1)) return callback?.({ ok: false, error: 'Choose one of the two options.' });
    room.wouldYou.answers[id] = { choice };
    callback?.({ ok: true });
    if (connectedPlayers(room).every(p => room.wouldYou.answers[p.id])) revealWouldYou(room);
    else emitRoom(room);
  });
  socket.on('mystery:investigate', (placeId, callback) => {
    const room = rooms.get(socket.data.room);
    const id = socket.data.playerId;
    const player = activePlayer(room, id);
    if (!room || room.mode !== 'mystery' || room.phase !== 'playing' || room.mysteryStage !== 'investigation' || !player) {
      return callback?.({ ok: false, error: 'The investigation is closed.' });
    }
    if (!Object.prototype.hasOwnProperty.call(room.caseData?.evidence || {}, placeId)) {
      return callback?.({ ok: false, error: 'That location is not part of this case.' });
    }
    if (room.mysteryFound[placeId]) return callback?.({ ok: false, error: 'Someone has already searched this location.' });
    const used = Number(room.mysterySearches[id] || 0);
    if (used >= 2) return callback?.({ ok: false, error: 'You have used both of your search turns. Let another player investigate.' });
    room.mysterySearches[id] = used + 1;
    room.mysteryFound[placeId] = id;
    callback?.({ ok: true });
    if (Object.keys(room.mysteryFound).length >= MYSTERY_PLACES.length) beginMysteryDiscussion(room);
    else emitRoom(room);
  });
  socket.on('mystery:statement', (data, callback) => {
    const room = rooms.get(socket.data.room);
    const id = socket.data.playerId;
    const player = activePlayer(room, id);
    if (!room || room.mode !== 'mystery' || room.phase !== 'playing' || room.mysteryStage !== 'discussion' || !player) {
      return callback?.({ ok: false, error: 'Public statements are only open during the discussion.' });
    }
    const assigned = room.secrets[id];
    if (!assigned?.keepsake || !assigned?.alibi) return callback?.({ ok: false, error: 'Your assigned case details could not be found.' });
    // The official board is factual and server-controlled. Players can bluff in chat, but cannot rewrite evidence.
    room.mysteryStatements[id] = { keepsake: assigned.keepsake, alibi: assigned.alibi, updatedAt: Date.now() };
    callback?.({ ok: true });
    emitRoom(room);
  });
  socket.on('mystery:sketch', (dataUrl, callback) => {
    const room = rooms.get(socket.data.room);
    const id = socket.data.playerId;
    if (!room || room.mode !== 'mystery' || room.phase !== 'playing' || !['investigation','discussion'].includes(room.mysteryStage)) {
      return callback?.({ ok: false, error: 'The case sketch board is closed.' });
    }
    if (typeof dataUrl !== 'string' || dataUrl.length > 220000 || !/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) {
      return callback?.({ ok: false, error: 'That sketch is too large or is not a supported image.' });
    }
    room.mysterySketches[id] = dataUrl;
    callback?.({ ok: true });
    emitRoom(room);
  });
  socket.on('mystery:ready', () => {
    const room = rooms.get(socket.data.room); const id = socket.data.playerId;
    if (!room || room.mode !== 'mystery' || room.phase !== 'playing' || room.mysteryStage !== 'discussion') return;
    if (!room.mysteryStatements[id]) { socket.emit('game:error', 'Share your public statement before marking yourself ready to vote.'); return; }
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
server.listen(PORT, () => console.log(`Partwithme.exe v8 running on http://localhost:${PORT}`));
