const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

// HUD elements
const uiScore = document.getElementById("ui-score");
const uiKills = document.getElementById("ui-kills");
const uiHp = document.getElementById("ui-hp");
const uiEnemies = document.getElementById("ui-enemies");
const uiSpeed = document.getElementById("ui-speed");
const uiTime = document.getElementById("ui-time");
const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlay-title");
const overlayDesc = document.getElementById("overlay-desc");
const startBtn = document.getElementById("start-btn");

// Arena grid configuration (24 x 16 cells of 40px = 960 x 640)
const WIDTH = 960;
const HEIGHT = 640;
const CELL = 40;
const COLS = WIDTH / CELL;
const ROWS = HEIGHT / CELL;

// 1 = Wall, 0 = Walkable
const LEVEL_MAP = [
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
  [1,0,0,1,1,1,0,0,0,0,1,0,0,1,0,0,0,0,1,1,1,0,0,1],
  [1,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,1],
  [1,0,0,1,0,0,0,1,1,0,0,0,0,0,0,1,1,0,0,0,1,0,0,1],
  [1,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,1],
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
  [1,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,1],
  [1,0,0,1,0,0,0,1,1,0,0,0,0,0,0,1,1,0,0,0,1,0,0,1],
  [1,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,1],
  [1,0,0,1,1,1,0,0,0,0,1,0,0,1,0,0,0,0,1,1,1,0,0,1],
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
];

const walls = [];
for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS; c++) {
    if (LEVEL_MAP[r][c] === 1) {
      walls.push({ x: c * CELL, y: r * CELL, w: CELL, h: CELL });
    }
  }
}

const spawnPoints = [
  { c: 2, r: 2 },
  { c: 21, r: 2 },
  { c: 2, r: 13 },
  { c: 21, r: 13 },
  { c: 12, r: 1 },
  { c: 12, r: 14 },
  { c: 1, r: 8 },
  { c: 22, r: 8 },
].map((p) => ({
  x: (p.c + 0.5) * CELL,
  y: (p.r + 0.5) * CELL,
}));

// Input tracking
const keys = {};
const mouse = { x: WIDTH / 2, y: HEIGHT / 2, down: false };

window.addEventListener("keydown", (e) => {
  keys[e.code] = true;
  if (e.code === "Space" && gameState.running) {
    e.preventDefault();
    triggerAttack();
  }
  if (e.code === "KeyR" && !gameState.running && gameState.startedOnce) {
    startGame();
  }
});

window.addEventListener("keyup", (e) => {
  keys[e.code] = false;
});

canvas.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = ((e.clientX - rect.left) / rect.width) * WIDTH;
  mouse.y = ((e.clientY - rect.top) / rect.height) * HEIGHT;
});

canvas.addEventListener("mousedown", (e) => {
  if (e.button === 0) {
    mouse.down = true;
    if (gameState.running) triggerAttack();
  }
});

window.addEventListener("mouseup", (e) => {
  if (e.button === 0) mouse.down = false;
});

startBtn.addEventListener("click", startGame);

// Game state
let gameState = {
  startedOnce: false,
  running: false,
  shake: 0,
  attackers: [],
  pendingSpawns: [],
  particles: [],
  popups: [],
};

let flowField = [];
let lastFlowCell = { c: -1, r: -1 };

function resetState() {
  gameState = {
    running: true,
    startedOnce: true,
    time: 0,
    score: 0,
    kills: 0,
    combo: 0,
    comboTimer: 0,
    shake: 0,
    targetAttackers: 3, // Starts with 3 attackers
    spawnTimer: 0,
    player: {
      x: WIDTH / 2,
      y: HEIGHT / 2,
      radius: 14,
      speed: 245,
      angle: 0,
      hp: 5,
      maxHp: 5,
      invuln: 0,
      attackCooldown: 0,
      slashTimer: 0,
      slashAngle: 0,
      slashRange: 72,
      slashArc: Math.PI * 0.72,
    },
    attackers: [],
    pendingSpawns: [],
    particles: [],
    popups: [],
  };

  lastFlowCell = { c: -1, r: -1 };
  computeFlowField();

  for (let i = 0; i < 3; i++) {
    spawnAttackerImmediate(spawnPoints[i]);
  }
  updateHUD(1);
}

function startGame() {
  overlay.classList.add("hidden");
  resetState();
}

// Breadth-first search flow field from the player's current cell
function computeFlowField() {
  const pc = Math.max(0, Math.min(COLS - 1, Math.floor(gameState.player.x / CELL)));
  const pr = Math.max(0, Math.min(ROWS - 1, Math.floor(gameState.player.y / CELL)));
  if (pc === lastFlowCell.c && pr === lastFlowCell.r) return;
  lastFlowCell = { c: pc, r: pr };

  flowField = Array.from({ length: ROWS }, () => Array(COLS).fill(Infinity));
  if (LEVEL_MAP[pr][pc] === 1) return;

  const queue = [[pr, pc]];
  flowField[pr][pc] = 0;
  let head = 0;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  while (head < queue.length) {
    const [r, c] = queue[head++];
    const nextDist = flowField[r][c] + 1;

    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (
        nr >= 0 && nr < ROWS &&
        nc >= 0 && nc < COLS &&
        LEVEL_MAP[nr][nc] === 0 &&
        flowField[nr][nc] > nextDist
      ) {
        flowField[nr][nc] = nextDist;
        queue.push([nr, nc]);
      }
    }
  }
}

function hasLineOfSight(x1, y1, x2, y2, pad = 6) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return true;

  const steps = Math.ceil(dist / 10);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const px = x1 + dx * t;
    const py = y1 + dy * t;
    const c = Math.floor(px / CELL);
    const r = Math.floor(py / CELL);

    if (r < 0 || r >= ROWS || c < 0 || c >= COLS || LEVEL_MAP[r][c] === 1) {
      return false;
    }

    if (pad > 0) {
      const c2 = Math.floor((px + pad) / CELL);
      const c3 = Math.floor((px - pad) / CELL);
      const r2 = Math.floor((py + pad) / CELL);
      const r3 = Math.floor((py - pad) / CELL);
      if (
        LEVEL_MAP[r]?.[c2] === 1 ||
        LEVEL_MAP[r]?.[c3] === 1 ||
        LEVEL_MAP[r2]?.[c] === 1 ||
        LEVEL_MAP[r3]?.[c] === 1
      ) {
        return false;
      }
    }
  }
  return true;
}

function spawnAttackerImmediate(pos) {
  gameState.attackers.push({
    x: pos.x,
    y: pos.y,
    vx: 0,
    vy: 0,
    radius: 13,
    hp: 2,
    angle: 0,
    hitFlash: 0,
    knockbackTimer: 0,
    tx: pos.x,
    ty: pos.y,
  });
}

function queueAttackerSpawn() {
  const p = gameState.player;
  const sorted = [...spawnPoints].sort(
    (a, b) => Math.hypot(b.x - p.x, b.y - p.y) - Math.hypot(a.x - p.x, a.y - p.y)
  );
  const choices = sorted.slice(0, 4);
  const chosen = choices[Math.floor(Math.random() * choices.length)];
  gameState.pendingSpawns.push({ x: chosen.x, y: chosen.y, timer: 1.0 });
}

function triggerAttack() {
  const p = gameState.player;
  if (p.attackCooldown > 0) return;

  p.attackCooldown = 0.24;
  p.slashTimer = 0.14;
  p.slashAngle = p.angle;

  let hitCount = 0;
  for (let i = gameState.attackers.length - 1; i >= 0; i--) {
    const a = gameState.attackers[i];
    const dx = a.x - p.x;
    const dy = a.y - p.y;
    const dist = Math.hypot(dx, dy);

    if (dist <= p.slashRange + a.radius) {
      const angleToEnemy = Math.atan2(dy, dx);
      let diff = angleToEnemy - p.slashAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      if (Math.abs(diff) <= p.slashArc / 2 + 0.15 && hasLineOfSight(p.x, p.y, a.x, a.y, 0)) {
        hitCount++;
        a.hp -= 1;
        a.hitFlash = 0.15;
        a.knockbackTimer = 0.18;

        const nx = dist > 0 ? dx / dist : Math.cos(p.slashAngle);
        const ny = dist > 0 ? dy / dist : Math.sin(p.slashAngle);
        a.vx = nx * 380;
        a.vy = ny * 380;

        spawnParticles(a.x, a.y, a.hp <= 0 ? "#ff3b5c" : "#ffd166", a.hp <= 0 ? 16 : 7);

        if (a.hp <= 0) {
          gameState.kills++;
          gameState.combo++;
          gameState.comboTimer = 2.5;
          const pts = 100 + Math.min(gameState.combo - 1, 5) * 25;
          gameState.score += pts;
          addPopup(a.x, a.y - 10, `+${pts}`, "#ffd166");
          gameState.attackers.splice(i, 1);
        } else {
          gameState.score += 25;
          addPopup(a.x, a.y - 10, "+25", "#ffffff");
        }
      }
    }
  }

  if (hitCount > 0) {
    gameState.shake = Math.min(8, 3 + hitCount * 2);
  }
}

function spawnParticles(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 70 + Math.random() * 200;
    gameState.particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      size: 3 + Math.random() * 5,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 10,
      life: 0.35 + Math.random() * 0.25,
      maxLife: 0.6,
      color,
      shape: Math.random() < 0.5 ? "tri" : "sq",
    });
  }
}

function addPopup(x, y, text, color) {
  gameState.popups.push({ x, y, text, color, life: 0.75 });
}

function resolveWalls(entity) {
  for (const w of walls) {
    const closestX = Math.max(w.x, Math.min(entity.x, w.x + w.w));
    const closestY = Math.max(w.y, Math.min(entity.y, w.y + w.h));
    const dx = entity.x - closestX;
    const dy = entity.y - closestY;
    const distSq = dx * dx + dy * dy;

    if (distSq < entity.radius * entity.radius) {
      const dist = Math.sqrt(distSq);
      if (dist > 0.0001) {
        const overlap = entity.radius - dist;
        entity.x += (dx / dist) * overlap;
        entity.y += (dy / dist) * overlap;
      } else {
        entity.x += entity.radius;
      }
    }
  }
}

function getFlowDirection(x, y) {
  const c = Math.max(0, Math.min(COLS - 1, Math.floor(x / CELL)));
  const r = Math.max(0, Math.min(ROWS - 1, Math.floor(y / CELL)));
  let bestDist = flowField[r]?.[c] ?? Infinity;
  let bestR = r;
  let bestC = c;

  const dirs = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [1, -1], [-1, 1], [-1, -1],
  ];

  for (const [dr, dc] of dirs) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue;
    if (LEVEL_MAP[nr][nc] === 1) continue;
    if (dr !== 0 && dc !== 0) {
      if (LEVEL_MAP[r + dr][c] === 1 || LEVEL_MAP[r][c + dc] === 1) continue;
    }
    const d = flowField[nr][nc];
    if (d < bestDist) {
      bestDist = d;
      bestR = nr;
      bestC = nc;
    }
  }

  const tx = (bestC + 0.5) * CELL;
  const ty = (bestR + 0.5) * CELL;
  const dx = tx - x;
  const dy = ty - y;
  const len = Math.hypot(dx, dy);
  return len > 0.001 ? { x: dx / len, y: dy / len } : { x: 0, y: 0 };
}

function update(dt) {
  if (!gameState.running) return;

  gameState.time += dt;
  if (gameState.shake > 0) gameState.shake = Math.max(0, gameState.shake - dt * 28);
  if (gameState.comboTimer > 0) {
    gameState.comboTimer -= dt;
    if (gameState.comboTimer <= 0) gameState.combo = 0;
  }

  // Attacker count & speed escalate over time
  gameState.targetAttackers = Math.min(18, 3 + Math.floor(gameState.time / 9));
  const speedMult = Math.min(2.05, 1 + gameState.time * 0.0085);
  const baseEnemySpeed = 112 * speedMult;

  const totalActive = gameState.attackers.length + gameState.pendingSpawns.length;
  if (totalActive < gameState.targetAttackers) {
    gameState.spawnTimer -= dt;
    if (gameState.spawnTimer <= 0) {
      queueAttackerSpawn();
      gameState.spawnTimer = 1.1;
    }
  }

  for (let i = gameState.pendingSpawns.length - 1; i >= 0; i--) {
    const sp = gameState.pendingSpawns[i];
    sp.timer -= dt;
    if (sp.timer <= 0) {
      spawnAttackerImmediate(sp);
      gameState.pendingSpawns.splice(i, 1);
    }
  }

  // Player movement
  const p = gameState.player;
  let mx = 0;
  let my = 0;
  if (keys["KeyW"] || keys["ArrowUp"]) my -= 1;
  if (keys["KeyS"] || keys["ArrowDown"]) my += 1;
  if (keys["KeyA"] || keys["ArrowLeft"]) mx -= 1;
  if (keys["KeyD"] || keys["ArrowRight"]) mx += 1;

  if (mx !== 0 || my !== 0) {
    const len = Math.hypot(mx, my);
    mx /= len;
    my /= len;
  }

  p.x += mx * p.speed * dt;
  p.y += my * p.speed * dt;
  resolveWalls(p);

  p.angle = Math.atan2(mouse.y - p.y, mouse.x - p.x);
  if (p.attackCooldown > 0) p.attackCooldown -= dt;
  if (p.slashTimer > 0) p.slashTimer -= dt;
  if (p.invuln > 0) p.invuln -= dt;

  if (mouse.down && p.attackCooldown <= 0) {
    triggerAttack();
  }

  computeFlowField();

  // Coordinated surround targeting
  const n = gameState.attackers.length;
  const attackersByAngle = gameState.attackers
    .map((a) => ({ a, ang: Math.atan2(a.y - p.y, a.x - p.x) }))
    .sort((u, v) => u.ang - v.ang);

  const baseSurroundOffset = gameState.time * 0.35;
  attackersByAngle.forEach((entry, idx) => {
    const a = entry.a;
    const distToPlayer = Math.hypot(p.x - a.x, p.y - a.y);
    const slotAngle = baseSurroundOffset + (idx / Math.max(1, n)) * Math.PI * 2;
    const flankRadius = distToPlayer > 140 ? 78 : (distToPlayer > 75 ? 36 : 0);

    let targetX = p.x + Math.cos(slotAngle) * flankRadius;
    let targetY = p.y + Math.sin(slotAngle) * flankRadius;

    const tc = Math.floor(targetX / CELL);
    const tr = Math.floor(targetY / CELL);
    if (tr < 0 || tr >= ROWS || tc < 0 || tc >= COLS || LEVEL_MAP[tr][tc] === 1) {
      targetX = p.x;
      targetY = p.y;
    }
    a.tx = targetX;
    a.ty = targetY;
  });

  // Update attackers
  for (let i = 0; i < gameState.attackers.length; i++) {
    const a = gameState.attackers[i];
    if (a.hitFlash > 0) a.hitFlash -= dt;

    if (a.knockbackTimer > 0) {
      a.knockbackTimer -= dt;
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.vx *= 0.9;
      a.vy *= 0.9;
      resolveWalls(a);
      continue;
    }

    let dirX = 0;
    let dirY = 0;
    if (hasLineOfSight(a.x, a.y, a.tx, a.ty, 8)) {
      const dx = a.tx - a.x;
      const dy = a.ty - a.y;
      const len = Math.hypot(dx, dy);
      if (len > 1) {
        dirX = dx / len;
        dirY = dy / len;
      }
    } else {
      const flow = getFlowDirection(a.x, a.y);
      dirX = flow.x;
      dirY = flow.y;
    }

    // Separation force between attackers
    let sepX = 0;
    let sepY = 0;
    for (let j = 0; j < gameState.attackers.length; j++) {
      if (i === j) continue;
      const other = gameState.attackers[j];
      const dx = a.x - other.x;
      const dy = a.y - other.y;
      const d = Math.hypot(dx, dy);
      const minSep = a.radius * 2.7;
      if (d > 0.01 && d < minSep) {
        const push = (minSep - d) / minSep;
        sepX += (dx / d) * push * 1.35;
        sepY += (dy / d) * push * 1.35;
      }
    }

    let steerX = dirX + sepX;
    let steerY = dirY + sepY;
    const steerLen = Math.hypot(steerX, steerY);
    if (steerLen > 0.001) {
      steerX /= steerLen;
      steerY /= steerLen;
    }

    const distP = Math.hypot(p.x - a.x, p.y - a.y);
    const moveSpd = baseEnemySpeed * (distP < 120 ? 1.12 : 1.0);

    a.vx = steerX * moveSpd;
    a.vy = steerY * moveSpd;
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    resolveWalls(a);

    a.angle = Math.atan2(p.y - a.y, p.x - a.x);

    // Player contact damage
    if (p.invuln <= 0 && Math.hypot(p.x - a.x, p.y - a.y) < p.radius + a.radius - 2) {
      p.hp -= 1;
      p.invuln = 0.85;
      gameState.shake = 10;
      gameState.combo = 0;
      spawnParticles(p.x, p.y, "#00f0ff", 14);

      const dx = a.x - p.x;
      const dy = a.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      a.knockbackTimer = 0.2;
      a.vx = (dx / d) * 260;
      a.vy = (dy / d) * 260;

      if (p.hp <= 0) {
        endGame();
        return;
      }
    }
  }

  for (let i = gameState.particles.length - 1; i >= 0; i--) {
    const pt = gameState.particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vx *= 0.94;
    pt.vy *= 0.94;
    pt.rot += pt.vrot * dt;
    pt.life -= dt;
    if (pt.life <= 0) gameState.particles.splice(i, 1);
  }

  for (let i = gameState.popups.length - 1; i >= 0; i--) {
    const pop = gameState.popups[i];
    pop.y -= 28 * dt;
    pop.life -= dt;
    if (pop.life <= 0) gameState.popups.splice(i, 1);
  }

  updateHUD(speedMult);
}

function updateHUD(speedMult = 1) {
  uiScore.textContent = gameState.score;
  uiKills.textContent = gameState.kills;
  uiHp.textContent = `${Math.max(0, gameState.player.hp)} / ${gameState.player.maxHp}`;
  uiEnemies.textContent = gameState.attackers.length;
  uiSpeed.textContent = `${speedMult.toFixed(2)}x`;

  const mins = Math.floor(gameState.time / 60);
  const secs = Math.floor(gameState.time % 60).toString().padStart(2, "0");
  uiTime.textContent = `${mins}:${secs}`;
}

function endGame() {
  gameState.running = false;
  updateHUD(Math.min(2.05, 1 + gameState.time * 0.0085));
  overlayTitle.textContent = "Eliminated";
  overlayDesc.textContent = `Final Score: ${gameState.score}  |  Attackers Killed: ${gameState.kills}  |  Time Survived: ${uiTime.textContent}`;
  startBtn.textContent = "Play Again (R)";
  overlay.classList.remove("hidden");
}

function draw() {
  ctx.save();
  if (gameState.shake > 0) {
    ctx.translate(
      (Math.random() - 0.5) * gameState.shake,
      (Math.random() - 0.5) * gameState.shake
    );
  }

  // Arena backdrop
  ctx.fillStyle = "#0d101b";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Grid lines
  ctx.strokeStyle = "#161c30";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= WIDTH; x += CELL) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, HEIGHT);
  }
  for (let y = 0; y <= HEIGHT; y += CELL) {
    ctx.moveTo(0, y);
    ctx.lineTo(WIDTH, y);
  }
  ctx.stroke();

  // Walls
  for (const w of walls) {
    ctx.fillStyle = "#1c243b";
    ctx.fillRect(w.x, w.y, w.w, w.h);
    ctx.strokeStyle = "#3b4c7a";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(w.x + 1, w.y + 1, w.w - 2, w.h - 2);
  }

  if (!gameState.startedOnce) {
    ctx.restore();
    return;
  }

  // Spawn indicators
  for (const sp of gameState.pendingSpawns) {
    const t = sp.timer;
    const r = 10 + t * 20;
    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.rotate((1 - t) * Math.PI);
    ctx.strokeStyle = `rgba(255, 59, 92, ${1 - t * 0.5})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(-r / 2, -r / 2, r, r);
    ctx.restore();
  }

  // Subtle coordination lines
  const p = gameState.player;
  ctx.save();
  ctx.setLineDash([4, 6]);
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(255, 71, 105, 0.16)";
  for (const a of gameState.attackers) {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(a.tx, a.ty);
    ctx.stroke();
  }
  ctx.restore();

  // Player slash arc
  if (p.slashTimer > 0) {
    const alpha = p.slashTimer / 0.14;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.slashAngle);

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, p.slashRange, -p.slashArc / 2, p.slashArc / 2);
    ctx.closePath();
    ctx.fillStyle = `rgba(0, 240, 255, ${0.24 * alpha})`;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 0, p.slashRange, -p.slashArc / 2, p.slashArc / 2);
    ctx.strokeStyle = `rgba(170, 252, 255, ${0.95 * alpha})`;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
  }

  // Attackers (geometric triangles)
  for (const a of gameState.attackers) {
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(a.angle);

    const r = a.radius + 2;
    ctx.beginPath();
    ctx.moveTo(r + 3, 0);
    ctx.lineTo(-r * 0.85, -r * 0.85);
    ctx.lineTo(-r * 0.45, 0);
    ctx.lineTo(-r * 0.85, r * 0.85);
    ctx.closePath();

    if (a.hitFlash > 0) {
      ctx.fillStyle = "#ffffff";
      ctx.fill();
    } else if (a.hp >= 2) {
      ctx.fillStyle = "#ff3b5c";
      ctx.fill();
      ctx.strokeStyle = "#ff99aa";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else {
      ctx.fillStyle = "rgba(255, 159, 28, 0.2)";
      ctx.fill();
      ctx.strokeStyle = "#ff9f1c";
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Player (geometric circle + aim chevron)
  const blink = p.invuln > 0 && Math.floor(p.invuln * 18) % 2 === 0;
  if (!blink) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);

    ctx.beginPath();
    ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
    ctx.fillStyle = "#00f0ff";
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(p.radius + 7, 0);
    ctx.lineTo(p.radius - 2, -5);
    ctx.lineTo(p.radius - 2, 5);
    ctx.closePath();
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.restore();
  }

  // Geometric shard particles
  for (const pt of gameState.particles) {
    const alpha = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.rot);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    if (pt.shape === "sq") {
      ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size);
    } else {
      ctx.beginPath();
      ctx.moveTo(pt.size, 0);
      ctx.lineTo(-pt.size * 0.7, -pt.size * 0.7);
      ctx.lineTo(-pt.size * 0.7, pt.size * 0.7);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Floating score popups
  ctx.font = "bold 14px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  for (const pop of gameState.popups) {
    ctx.globalAlpha = Math.max(0, pop.life / 0.75);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, pop.y);
  }
  ctx.globalAlpha = 1;

  ctx.restore();
}

let lastTime = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  update(dt);
  draw();
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
