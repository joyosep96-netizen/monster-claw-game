"use strict";
// ================= 몬스터 인형뽑기 (오리지널 캐릭터 6종) =================
const cv = document.getElementById("c");
const g = cv.getContext("2d");
const W = cv.width, H = cv.height;

const GL = 30, GR = 450, GT = 96, FLOOR = 470, GB = 500;   // 유리 영역
const CHUTE_R = 118, CHUTE_X = 74, RAIL_Y = 104, START_X = 270;
const MAX_TRIES = 8;

const KINDS = [
  { name: "번개토끼", pts: 30, draw: drawZapbun,    col: "#ffe66d" },
  { name: "불꽃여우", pts: 40, draw: drawFlamlet,   col: "#ff9f5a" },
  { name: "물방울이", pts: 20, draw: drawAquaboo,   col: "#4dabf7" },
  { name: "새싹이",   pts: 20, draw: drawLeafi,     col: "#8ce99a" },
  { name: "달빛냥",   pts: 60, draw: drawMoonpuff,  col: "#b197fc" },
  { name: "돌돌이",   pts: 10, draw: drawRockee,    col: "#adb5bd" },
];

// 사용자가 가진 이미지를 assets/toy1.png ~ toy6.png 로 넣으면 기본 도안 대신 그 이미지를 사용 (없으면 기본 몬스터)
KINDS.forEach((k, i) => {
  const orig = k.draw, im = new Image();
  im.onload = () => { k.img = im; };
  im.src = `assets/toy${i + 1}.png`;
  k.draw = r => k.img ? g.drawImage(k.img, -r * 1.25, -r * 1.25, r * 2.5, r * 2.5) : orig(r);
});

// ---------- 상태 ----------
let mode = "title";            // title | play | over
let toys = [], parts = [], dex = [0, 0, 0, 0, 0, 0];
let state, clawX, clawY, grip, grabbed, slipAt, tries, score, caught, combo, msg, msgT, shake, frame = 0;
const keys = { l: 0, r: 0 };
let joyDir = 0;                // 조이스틱 시각 표시용 (-1,0,1)

// ---------- 사운드 (WebAudio) ----------
let ac = null;
function beep(f, d, type = "square", vol = .06, slide = 0) {
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    const o = ac.createOscillator(), v = ac.createGain();
    o.type = type; o.frequency.value = f;
    if (slide) o.frequency.linearRampToValueAtTime(f + slide, ac.currentTime + d);
    v.gain.setValueAtTime(vol, ac.currentTime); v.gain.exponentialRampToValueAtTime(.0001, ac.currentTime + d);
    o.connect(v); v.connect(ac.destination); o.start(); o.stop(ac.currentTime + d);
  } catch (e) {}
}
const sfx = {
  start: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, .15, "square"), i * 90)),
  tick: () => beep(180, .04, "triangle", .04),
  drop: () => beep(500, .5, "sawtooth", .04, -380),
  grab: () => beep(220, .12, "square", .07),
  slip: () => beep(300, .45, "sawtooth", .06, -250),
  win: () => [659, 784, 988, 1319].forEach((f, i) => setTimeout(() => beep(f, .14, "square", .07), i * 80)),
  over: () => [523, 440, 349, 262].forEach((f, i) => setTimeout(() => beep(f, .22, "triangle", .08), i * 160)),
};

// ---------- 초기화 ----------
function newToy(x, y) {
  const r = Math.random();
  const kind = r < .14 ? 4 : r < .26 ? 5 : Math.floor(Math.random() * 4);   // 달빛냥(레어) 14%
  return { x, y, vy: 0, r: 30 + Math.random() * 7, kind, rot: (Math.random() - .5) * .5, sq: 0, in: false, id: Math.random() * 100 | 0 };
}
function spawnToys(n, fromTop) {
  const slots = [];
  const w = (GR - CHUTE_R - 50) / Math.max(n, 1);
  for (let i = 0; i < n; i++) slots.push(CHUTE_R + 40 + w * i + w / 2);
  slots.sort(() => Math.random() - .5);
  slots.forEach(x => toys.push(newToy(x + (Math.random() - .5) * 14, fromTop ? RAIL_Y + 20 : FLOOR - 40)));
}
function resetGame() {
  toys = []; parts = []; dex = [0, 0, 0, 0, 0, 0];
  spawnToys(8, false);
  state = "idle"; clawX = START_X; clawY = RAIL_Y; grip = 1; grabbed = null; slipAt = null;
  tries = MAX_TRIES; score = 0; caught = 0; combo = 0; msg = ""; msgT = 0; shake = 0;
  document.getElementById("overlay").classList.remove("show");
}
function startGame() { resetGame(); mode = "play"; sfx.start(); }
resetGame();

// ---------- 입력 ----------
addEventListener("keydown", e => {
  if (["ArrowLeft", "ArrowRight", "Space", "Enter"].includes(e.code)) {
    if (document.activeElement && document.activeElement.tagName === "INPUT") return;
    e.preventDefault();
  } else return;
  if (e.code === "ArrowLeft") keys.l = 1;
  if (e.code === "ArrowRight") keys.r = 1;
  if (e.code === "Space" || e.code === "Enter") pressAction();
});
addEventListener("keyup", e => {
  if (e.code === "ArrowLeft") keys.l = 0;
  if (e.code === "ArrowRight") keys.r = 0;
});
function pressAction() {
  if (mode === "title") return startGame();
  if (mode === "play" && state === "idle" && tries > 0) { state = "down"; tries--; grip = 1; sfx.drop(); btnDown = 8; }
}
let btnDown = 0, joyPtr = null, joyHeld = 0;
// 조작판 좌표
const JOY = { x: 120, y: 622, r: 46 }, BTN = { x: 360, y: 622, r: 48 };
function pt(e) { const b = cv.getBoundingClientRect(); return { x: (e.clientX - b.left) * W / b.width, y: (e.clientY - b.top) * H / b.height }; }
cv.addEventListener("pointerdown", e => {
  e.preventDefault(); cv.setPointerCapture(e.pointerId);
  if (mode === "title") return startGame();
  const p = pt(e);
  if (Math.hypot(p.x - BTN.x, p.y - BTN.y) < BTN.r + 14) return pressAction();
  if (Math.hypot(p.x - JOY.x, p.y - JOY.y) < JOY.r + 60) { joyPtr = e.pointerId; joyUpdate(p); }
});
cv.addEventListener("pointermove", e => { if (e.pointerId === joyPtr) joyUpdate(pt(e)); });
["pointerup", "pointercancel"].forEach(ev => cv.addEventListener(ev, e => { if (e.pointerId === joyPtr) { joyPtr = null; joyHeld = 0; } }));
function joyUpdate(p) { const dx = p.x - JOY.x; joyHeld = Math.abs(dx) < 12 ? 0 : Math.sign(dx); }

// ---------- 이펙트 ----------
function burst(x, y, n, colors, spd = 5) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.283, s = 1 + Math.random() * spd;
    parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 2, life: 40 + Math.random() * 30, c: colors[i % colors.length], s: 3 + Math.random() * 4, rot: Math.random() * 6 });
  }
}
function toast(t) { msg = t; msgT = 100; }

// ---------- 업데이트 ----------
function update() {
  frame++;
  joyDir = (keys.l ? -1 : 0) + (keys.r ? 1 : 0) || joyHeld;
  if (btnDown > 0) btnDown--;

  // 파티클
  for (const p of parts) { p.x += p.vx; p.y += p.vy; p.vy += .18; p.life--; p.rot += .2; }
  parts = parts.filter(p => p.life > 0);
  if (shake > 0) shake *= .85;

  // 인형 물리
  for (const t of toys) {
    if (t === grabbed) continue;
    const inChute = t.x < CHUTE_R - 10;
    const floor = inChute ? 700 : FLOOR - t.r + 6;
    if (t.y < floor || t.vy) {
      t.vy += .5; t.y += t.vy;
      if (t.y >= floor) { if (t.vy > 3 && !inChute) t.sq = .28; t.y = floor; t.vy = Math.abs(t.vy) > 5 ? -t.vy * .25 : 0; }
    }
    t.sq *= .88;
    if (inChute && t.y > 560) t.in = true;
  }
  // 겹침 밀어내기
  for (let i = 0; i < toys.length; i++) for (let j = i + 1; j < toys.length; j++) {
    const a = toys[i], b = toys[j]; if (a === grabbed || b === grabbed) continue;
    const dx = b.x - a.x, d = Math.abs(dx), m = (a.r + b.r) * .62;
    if (d < m && Math.abs(a.y - b.y) < 30) { const p = (m - d) / 2 * Math.sign(dx || 1) * .3; a.x -= p; b.x += p; }
    if (a.x < CHUTE_R + a.r * .5 && a.y > FLOOR - 60 && a.vy === 0) a.x = Math.max(a.x, CHUTE_R + a.r * .5);
  }
  for (const t of toys) if (t !== grabbed && t.y > FLOOR - 60 && t.vy === 0 && t.x >= CHUTE_R - 10) t.x = Math.max(CHUTE_R + 12, Math.min(GR - t.r, t.x));
  toys = toys.filter(t => !t.in);

  if (mode !== "play") return;

  if (state === "idle") {
    clawX += joyDir * 3.4;
    clawX = Math.max(GL + 34, Math.min(GR - 34, clawX));
    grip += (1 - grip) * .2;
    if (joyDir && frame % 7 === 0) sfx.tick();
  } else if (state === "down") {
    clawY += 4.2;
    const tip = clawY + 36;
    const hit = toys.filter(t => Math.abs(t.x - clawX) < t.r * .85 + 6 && tip >= t.y - t.r * .6).sort((a, b) => a.y - b.y)[0];
    if (hit) {
      grabbed = hit; hit.vy = 0; sfx.grab();
      slipAt = Math.random() < .35 ? RAIL_Y + (clawY - RAIL_Y) * (.2 + Math.random() * .6) : null;
      state = "grab"; grabT = 18;
    } else if (tip >= FLOOR + 6) { state = "grab"; grabT = 14; }
  } else if (state === "grab") {
    grip *= .9; if (--grabT <= 0) state = "up";
  } else if (state === "up") {
    clawY -= 3;
    if (grabbed) { grabbed.y = clawY + 36 + grabbed.r * .45; grabbed.x = clawX; }
    if (grabbed && slipAt !== null && clawY <= slipAt) { grabbed.vy = 0; grabbed = null; slipAt = null; combo = 0; sfx.slip(); toast("앗, 놓쳤다!"); grip = 1; }
    if (clawY <= RAIL_Y) { clawY = RAIL_Y; state = "carry"; if (!grabbed) { combo = 0; state = "back"; if (!msgT) toast("꽝! 다시 도전"); } }
  } else if (state === "carry") {
    clawX += Math.sign(CHUTE_X - clawX) * 3.6;
    if (grabbed) grabbed.x = clawX;
    if (Math.abs(clawX - CHUTE_X) < 4) { clawX = CHUTE_X; state = "release"; relT = 16; }
  } else if (state === "release") {
    grip += (1 - grip) * .25;
    if (grabbed && relT === 16) { grabbed.vy = 0; const k = KINDS[grabbed.kind]; combo++; const m = Math.min(combo, 3); const gain = k.pts * m;
      score += gain; caught++; dex[grabbed.kind]++; burst(CHUTE_X, FLOOR, 36, ["#ffd166", "#ff6b9d", "#4dabf7", "#8ce99a", "#fff"], 7);
      toast(k.name + " 획득! +" + gain + (m > 1 ? "  콤보 x" + m : "")); sfx.win(); shake = 5; grabbed = null; }
    if (--relT <= 0) state = "back";
  } else if (state === "back") {
    const d = START_X - clawX; clawX += Math.sign(d) * Math.min(4.5, Math.abs(d));
    grip += (1 - grip) * .2;
    if (Math.abs(d) < 1) {
      if (toys.length < 5) spawnToys(4, true);
      state = "idle";
      if (tries <= 0) endGame();
    }
  }
  if (msgT > 0) msgT--;
}
let grabT = 0, relT = 0;

// ---------- 그리기 ----------
function rr(x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function lg(x0, y0, x1, y1, stops) { const l = g.createLinearGradient(x0, y0, x1, y1); stops.forEach((s, i) => l.addColorStop(i / (stops.length - 1), s)); return l; }

function draw() {
  g.save(); g.clearRect(0, 0, W, H);
  if (shake > .3) g.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
  drawCabinet(); drawInside(); drawToys(); drawClaw(); drawGlassShine(); drawHud(); drawPanel(); drawParts();
  if (msgT > 0) drawToast();
  if (mode === "title") drawTitle();
  g.restore();
}

function drawCabinet() {
  g.fillStyle = lg(0, 0, W, 0, ["#d6336c", "#ff6b9d", "#d6336c"]); rr(6, 6, W - 12, H - 12, 28); g.fill();
  g.strokeStyle = "#8a1c47"; g.lineWidth = 4; g.stroke();
  // 마퀴(간판)
  g.fillStyle = lg(0, 14, 0, 84, ["#ffe066", "#ffa94d"]); rr(16, 14, W - 32, 70, 18); g.fill();
  g.strokeStyle = "#c2680a"; g.lineWidth = 3; g.stroke();
  for (let i = 0; i < 17; i++) { const on = (i + (frame >> 4)) % 2; g.fillStyle = on ? "#fff" : "#ff8787"; g.beginPath(); g.arc(30 + i * 27, 22, 4, 0, 7); g.fill(); g.beginPath(); g.arc(30 + i * 27, 76, 4, 0, 7); g.fill(); }
  g.fillStyle = "#3b2a6b"; g.font = "900 32px system-ui,sans-serif"; g.textAlign = "center";
  g.fillText("MONSTER CLAW", W / 2, 58);
}

function drawInside() {
  g.fillStyle = lg(0, GT, 0, GB, ["#e3f6ff", "#b8e4fa", "#8ccdf0"]); rr(GL, GT, GR - GL, GB - GT, 10); g.fill();
  // 벽 무늬
  g.save(); rr(GL, GT, GR - GL, GB - GT, 10); g.clip();
  g.fillStyle = "rgba(255,255,255,.35)";
  for (let y = 0; y < 6; y++) for (let x = 0; x < 9; x++) { g.beginPath(); g.arc(GL + 26 + x * 50 + (y % 2) * 25, GT + 30 + y * 62, 8, 0, 7); g.fill(); }
  // 바닥
  g.fillStyle = lg(0, FLOOR, 0, GB, ["#7a5cc7", "#5a3fa3"]); g.fillRect(GL, FLOOR, GR - GL, GB - FLOOR);
  g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(GL, FLOOR, GR - GL, 4);
  // 배출구
  g.fillStyle = "#14102a"; g.fillRect(GL, FLOOR, CHUTE_R - 10 - GL, GB - FLOOR);
  const pulse = .5 + .5 * Math.sin(frame / 10);
  g.fillStyle = `rgba(255,214,102,${.4 + pulse * .5})`; g.fillRect(GL, FLOOR, CHUTE_R - 10 - GL, 5);
  g.fillStyle = "#fff"; g.font = "bold 13px system-ui,sans-serif"; g.textAlign = "center"; g.fillText("▼ 출구 ▼", (GL + CHUTE_R - 10) / 2, FLOOR + 26);
  g.restore();
  // 레일
  g.fillStyle = lg(0, RAIL_Y - 14, 0, RAIL_Y - 4, ["#aaa", "#666"]); g.fillRect(GL, RAIL_Y - 14, GR - GL, 10);
  // 집게 조준선(그림자)
  if (mode === "play" && (state === "idle" || state === "down")) {
    g.fillStyle = "rgba(0,0,0,.22)"; g.beginPath(); g.ellipse(clawX, FLOOR + 6, 26, 6, 0, 0, 7); g.fill();
    g.strokeStyle = "rgba(255,255,255,.35)"; g.setLineDash([4, 6]); g.beginPath(); g.moveTo(clawX, clawY + 40); g.lineTo(clawX, FLOOR); g.stroke(); g.setLineDash([]);
  }
}

function drawToys() {
  const sorted = [...toys].sort((a, b) => a.y - b.y);
  for (const t of sorted) {
    if (t !== grabbed && t.x >= CHUTE_R - 10) { g.fillStyle = "rgba(0,0,0,.2)"; g.beginPath(); g.ellipse(t.x, FLOOR + 4, t.r * .85, 6, 0, 0, 7); g.fill(); }
    blinkNow = ((frame + t.id * 37) % 240) < 7;
    g.save(); g.translate(t.x, t.y + t.r * t.sq * .5);
    const sway = t === grabbed ? Math.sin(frame / 6) * .12 : 0;
    g.rotate(t.rot + sway); g.scale(1 + t.sq * .5, 1 - t.sq);
    KINDS[t.kind].draw(t.r);
    if (t.kind === 4) sparkle(t.r, t.id);
    g.restore();
  }
}
function sparkle(r, id) {
  const a = (frame / 14 + id) % 6.28; g.fillStyle = "#fff8c4"; g.save(); g.translate(Math.cos(a) * r * .9, Math.sin(a) * r * .8 - r * .1);
  g.rotate(frame / 10); g.beginPath(); for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.moveTo(0, 0); g.lineTo(2, 7); g.lineTo(0, 12); g.lineTo(-2, 7); } g.fill(); g.restore();
}

function drawClaw() {
  // 레일 이동체
  g.fillStyle = lg(clawX - 20, 0, clawX + 20, 0, ["#777", "#bbb", "#777"]); rr(clawX - 22, RAIL_Y - 20, 44, 20, 6); g.fill();
  g.fillStyle = "#e03131"; g.beginPath(); g.arc(clawX, RAIL_Y - 10, 4, 0, 7); g.fill();
  // 로프
  g.strokeStyle = "#444"; g.lineWidth = 5; g.beginPath(); g.moveTo(clawX, RAIL_Y); g.lineTo(clawX, clawY); g.stroke();
  g.strokeStyle = "#999"; g.lineWidth = 2; g.beginPath(); g.moveTo(clawX - 1, RAIL_Y); g.lineTo(clawX - 1, clawY); g.stroke();
  // 집게 몸통
  g.fillStyle = lg(clawX - 14, 0, clawX + 14, 0, ["#555", "#ccc", "#555"]); rr(clawX - 14, clawY - 4, 28, 18, 6); g.fill();
  const open = 8 + grip * 16;
  g.lineCap = "round"; g.lineJoin = "round";
  for (const s of [-1, 0.0001, 1]) {
    if (Math.abs(s) < .01) continue;
    g.strokeStyle = "#333"; g.lineWidth = 7;
    g.beginPath(); g.moveTo(clawX + s * 10, clawY + 10); g.lineTo(clawX + s * (open + 8), clawY + 28); g.lineTo(clawX + s * (open - 6), clawY + 46); g.stroke();
    g.strokeStyle = "#ffd43b"; g.lineWidth = 3.5;
    g.beginPath(); g.moveTo(clawX + s * 10, clawY + 10); g.lineTo(clawX + s * (open + 8), clawY + 28); g.lineTo(clawX + s * (open - 6), clawY + 46); g.stroke();
  }
  // 가운데(뒤) 발톱
  g.strokeStyle = "#333"; g.lineWidth = 6; g.beginPath(); g.moveTo(clawX, clawY + 12); g.lineTo(clawX, clawY + 40); g.stroke();
  // 잡은 인형은 앞에 다시 그려서 집게 안에 들어간 느낌
  if (grabbed) { blinkNow = false; g.save(); g.translate(grabbed.x, grabbed.y); g.rotate(Math.sin(frame / 6) * .12); KINDS[grabbed.kind].draw(grabbed.r); g.restore(); }
}

function drawGlassShine() {
  g.fillStyle = "rgba(255,255,255,.16)"; g.beginPath(); g.moveTo(GL + 14, GT + 2); g.lineTo(GL + 100, GT + 2); g.lineTo(GL + 30, GB - 2); g.lineTo(GL + 4, GB - 2); g.fill();
  g.fillStyle = "rgba(255,255,255,.1)"; g.beginPath(); g.moveTo(GL + 120, GT + 2); g.lineTo(GL + 145, GT + 2); g.lineTo(GL + 75, GB - 2); g.lineTo(GL + 50, GB - 2); g.fill();
  g.strokeStyle = "#7a1a40"; g.lineWidth = 5; rr(GL, GT, GR - GL, GB - GT, 10); g.stroke();
}

function drawHud() {
  // 점수/기회 판
  g.fillStyle = "#1a1233"; rr(GL, 508, GR - GL, 32, 10); g.fill();
  g.textAlign = "left"; g.fillStyle = "#ffd166"; g.font = "bold 16px system-ui,sans-serif"; g.fillText("SCORE " + String(score).padStart(4, "0"), GL + 12, 530);
  g.textAlign = "right"; g.fillStyle = "#fff"; g.fillText("TRY", GR - 112, 530);
  for (let i = 0; i < MAX_TRIES; i++) { g.fillStyle = i < tries ? "#ff6b6b" : "#4a3f73"; g.beginPath(); g.arc(GR - 98 + i * 11, 524, 4.5, 0, 7); g.fill(); }
  // 도감(잡은 개수)
  g.fillStyle = "rgba(0,0,0,.25)"; rr(GL, 546, GR - GL, 36, 10); g.fill();
  KINDS.forEach((k, i) => {
    const cx = GL + 34 + i * 70;
    g.save(); g.translate(cx - 10, 565); g.globalAlpha = dex[i] ? 1 : .35; blinkNow = false; k.draw(11); g.restore();
    g.fillStyle = "#fff"; g.font = "bold 14px system-ui,sans-serif"; g.textAlign = "left"; g.fillText("×" + dex[i], cx + 6, 570);
  });
}

function drawPanel() {
  g.fillStyle = lg(0, 590, 0, 700, ["#4b2fa0", "#2d1b6e"]); rr(16, 590, W - 32, 108, 18); g.fill();
  g.strokeStyle = "#1a0f45"; g.lineWidth = 3; g.stroke();
  g.fillStyle = "rgba(255,255,255,.55)"; g.font = "bold 12px system-ui,sans-serif"; g.textAlign = "center";
  g.fillText("MOVE", JOY.x, 610 - 0); g.fillText("GRAB", BTN.x, 610 - 0);
  // 조이스틱
  g.fillStyle = "#15102f"; g.beginPath(); g.ellipse(JOY.x, JOY.y + 8, JOY.r, JOY.r * .62, 0, 0, 7); g.fill();
  g.fillStyle = "#2a2054"; g.beginPath(); g.ellipse(JOY.x, JOY.y + 4, JOY.r - 6, (JOY.r - 6) * .6, 0, 0, 7); g.fill();
  const kx = JOY.x + joyDir * 20;
  g.strokeStyle = "#c9c9d6"; g.lineWidth = 9; g.lineCap = "round"; g.beginPath(); g.moveTo(JOY.x, JOY.y + 6); g.lineTo(kx, JOY.y - 20); g.stroke();
  g.fillStyle = lg(kx - 18, JOY.y - 46, kx + 18, JOY.y - 14, ["#ff8787", "#c92a2a"]); g.beginPath(); g.arc(kx, JOY.y - 28, 19, 0, 7); g.fill();
  g.fillStyle = "rgba(255,255,255,.5)"; g.beginPath(); g.ellipse(kx - 6, JOY.y - 35, 6, 4, -.5, 0, 7); g.fill();
  g.fillStyle = joyDir < 0 ? "#ffd166" : "rgba(255,255,255,.4)"; g.font = "bold 22px system-ui,sans-serif"; g.fillText("◀", JOY.x - JOY.r - 14, JOY.y + 8);
  g.fillStyle = joyDir > 0 ? "#ffd166" : "rgba(255,255,255,.4)"; g.fillText("▶", JOY.x + JOY.r + 14, JOY.y + 8);
  // 잡기 버튼
  const press = btnDown > 0 ? 6 : 0, ready = mode === "play" && state === "idle";
  g.fillStyle = "#7d1313"; g.beginPath(); g.arc(BTN.x, BTN.y + 8, BTN.r, 0, 7); g.fill();
  g.fillStyle = lg(0, BTN.y - 40 + press, 0, BTN.y + 40, [ready ? "#ff8787" : "#b06a6a", ready ? "#e03131" : "#7d3a3a"]);
  g.beginPath(); g.arc(BTN.x, BTN.y + 2 + press, BTN.r - 4, 0, 7); g.fill();
  g.fillStyle = "#fff"; g.font = "900 20px system-ui,sans-serif"; g.fillText("잡기!", BTN.x, BTN.y + 9 + press);
  if (ready) { g.strokeStyle = `rgba(255,255,255,${.3 + .3 * Math.sin(frame / 8)})`; g.lineWidth = 3; g.beginPath(); g.arc(BTN.x, BTN.y + 2, BTN.r + 4, 0, 7); g.stroke(); }
  g.fillStyle = "rgba(255,255,255,.4)"; g.font = "11px system-ui,sans-serif"; g.fillText("← → 이동 · Space 잡기", W / 2, 690);
}

function drawParts() {
  for (const p of parts) { g.save(); g.globalAlpha = Math.min(1, p.life / 20); g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * .6); g.restore(); }
}
function drawToast() {
  g.save(); g.globalAlpha = Math.min(1, msgT / 25); const w = Math.min(380, 40 + msg.length * 17);
  g.fillStyle = "rgba(40,20,90,.92)"; rr(W / 2 - w / 2, 250, w, 50, 14); g.fill();
  g.strokeStyle = "#ffd166"; g.lineWidth = 2; g.stroke();
  g.fillStyle = "#fff"; g.font = "bold 20px system-ui,sans-serif"; g.textAlign = "center"; g.fillText(msg, W / 2, 282); g.restore();
}
function drawTitle() {
  g.fillStyle = "rgba(14,8,36,.78)"; rr(GL, GT, GR - GL, GB - GT, 10); g.fill();
  g.textAlign = "center"; g.fillStyle = "#ffd166"; g.font = "900 44px system-ui,sans-serif"; g.fillText("몬스터", W / 2, 190);
  g.fillStyle = "#ff6b9d"; g.fillText("인형뽑기", W / 2, 240);
  // 캐릭터 행진
  KINDS.forEach((k, i) => { g.save(); g.translate(60 + i * 72, 305 + Math.sin(frame / 12 + i) * 8); blinkNow = false; k.draw(26); g.restore(); });
  const p = .5 + .5 * Math.sin(frame / 10);
  g.fillStyle = `rgb(${255 - p * 40},${107 + p * 60},${107})`; rr(W / 2 - 110, 350, 220, 66, 33); g.fill();
  g.strokeStyle = "#fff"; g.lineWidth = 4; g.stroke();
  g.fillStyle = "#fff"; g.font = "900 32px system-ui,sans-serif"; g.fillText("▶ START", W / 2, 393);
  g.fillStyle = "rgba(255,255,255,.75)"; g.font = "15px system-ui,sans-serif";
  g.fillText("화면을 누르거나 Space / Enter", W / 2, 442);
  if (frame % 60 < 36) { g.fillStyle = "#ffd166"; g.font = "bold 16px system-ui,sans-serif"; g.fillText("INSERT COIN", W / 2, 468); }
  g.fillStyle = "rgba(255,255,255,.55)"; g.font = "13px system-ui,sans-serif";
  g.fillText("기회 8번 · 연속으로 잡으면 콤보 보너스!", W / 2, 490);
}

// ----- 오리지널 몬스터 도안 (중심 0,0 / 반지름 r) -----
let blinkNow = false;
function eyes(r, dx, dy, c) {
  for (const s of [-1, 1]) {
    if (blinkNow) { g.strokeStyle = c || "#222"; g.lineWidth = 2; g.beginPath(); g.moveTo(s * dx - r * .09, dy); g.lineTo(s * dx + r * .09, dy); g.stroke(); continue; }
    g.fillStyle = c || "#222"; g.beginPath(); g.ellipse(s * dx, dy, r * .09, r * .12, 0, 0, 7); g.fill();
    g.fillStyle = "#fff"; g.beginPath(); g.arc(s * dx + r * .03, dy - r * .04, r * .04, 0, 7); g.fill();
  }
}
function blob(r, color, light) {
  g.fillStyle = color; g.beginPath(); g.ellipse(0, 0, r, r * .92, 0, 0, 7); g.fill();
  const rg = g.createRadialGradient(-r * .35, -r * .4, r * .1, 0, 0, r); rg.addColorStop(0, light || "rgba(255,255,255,.45)"); rg.addColorStop(1, "rgba(0,0,0,.12)");
  g.fillStyle = rg; g.fill(); g.strokeStyle = "rgba(0,0,0,.3)"; g.lineWidth = 2; g.stroke();
}
function smile(r, y) { g.strokeStyle = "#333"; g.lineWidth = 2; g.beginPath(); g.arc(0, y, r * .13, .1 * Math.PI, .9 * Math.PI); g.stroke(); }
function cheeks(r, c) { g.fillStyle = c; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * r * .55, r * .22, r * .14, r * .1, 0, 0, 7); g.fill(); } }
function outline() { g.strokeStyle = "rgba(0,0,0,.3)"; g.lineWidth = 2; g.stroke(); }

function drawZapbun(r) {
  g.fillStyle = "#ffd93d"; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * r * .45, -r * 1.0, r * .2, r * .52, s * .2, 0, 7); g.fill(); outline(); }
  g.fillStyle = "#ff9ea0"; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * r * .45, -r * 1.0, r * .09, r * .35, s * .2, 0, 7); g.fill(); }
  g.fillStyle = "#ffc300"; g.beginPath(); g.moveTo(r * .8, r * .3); g.lineTo(r * 1.35, -r * .15); g.lineTo(r * 1.08, -r * .02); g.lineTo(r * 1.45, -r * .65); g.lineTo(r * .9, -r * .08); g.lineTo(r * 1.12, -r * .05); g.closePath(); g.fill(); outline();
  blob(r, "#ffe66d"); eyes(r, r * .33, -r * .1); cheeks(r, "rgba(255,110,110,.8)"); smile(r, r * .15);
}
function drawFlamlet(r) {
  g.fillStyle = "#ff7b39"; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * r * .3, -r * .7); g.lineTo(s * r * .78, -r * 1.28); g.lineTo(s * r * .88, -r * .3); g.closePath(); g.fill(); outline(); }
  const f = Math.sin(frame / 5) * r * .06;
  g.fillStyle = "#ff4d4d"; g.beginPath(); g.moveTo(-r * .27, -r * .85); g.quadraticCurveTo(f, -r * 1.7, r * .27, -r * .85); g.fill();
  g.fillStyle = "#ffd166"; g.beginPath(); g.moveTo(-r * .13, -r * .88); g.quadraticCurveTo(f, -r * 1.35, r * .13, -r * .88); g.fill();
  blob(r, "#ff9f5a"); g.fillStyle = "#fff3e0"; g.beginPath(); g.ellipse(0, r * .38, r * .52, r * .36, 0, 0, 7); g.fill();
  eyes(r, r * .35, -r * .1); g.fillStyle = "#333"; g.beginPath(); g.ellipse(0, r * .22, r * .08, r * .06, 0, 0, 7); g.fill(); smile(r, r * .3);
}
function drawAquaboo(r) {
  g.fillStyle = "#4dabf7"; g.beginPath(); g.moveTo(0, -r * 1.3); g.quadraticCurveTo(r * 1.1, -r * .1, r * .95, r * .3);
  g.quadraticCurveTo(r * .6, r, 0, r * .95); g.quadraticCurveTo(-r * .6, r, -r * .95, r * .3); g.quadraticCurveTo(-r * 1.1, -r * .1, 0, -r * 1.3); g.fill();
  const rg = g.createRadialGradient(-r * .3, -r * .1, r * .1, 0, 0, r * 1.1); rg.addColorStop(0, "rgba(255,255,255,.4)"); rg.addColorStop(1, "rgba(0,40,120,.25)"); g.fillStyle = rg; g.fill(); outline();
  g.fillStyle = "rgba(255,255,255,.7)"; g.beginPath(); g.ellipse(-r * .45, -r * .15, r * .1, r * .24, .4, 0, 7); g.fill();
  eyes(r, r * .3, r * .15); cheeks(r * .9, "rgba(255,150,170,.7)"); smile(r, r * .4);
}
function drawLeafi(r) {
  g.strokeStyle = "#2f9e44"; g.lineWidth = 4; g.beginPath(); g.moveTo(0, -r * .85); g.lineTo(0, -r * 1.15); g.stroke();
  g.fillStyle = "#51cf66"; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * r * .3, -r * 1.2, r * .34, r * .15, s * -.5, 0, 7); g.fill(); outline(); }
  blob(r, "#8ce99a"); g.fillStyle = "#c0f5c8"; g.beginPath(); g.ellipse(0, r * .42, r * .55, r * .3, 0, 0, 7); g.fill();
  eyes(r, r * .33, -r * .05); cheeks(r, "rgba(255,130,130,.7)"); smile(r, r * .12);
}
function drawMoonpuff(r) {
  g.fillStyle = "#845ef7"; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * r * .35, -r * .7); g.lineTo(s * r * .82, -r * 1.25); g.lineTo(s * r * .97, -r * .3); g.closePath(); g.fill(); outline(); }
  blob(r, "#b197fc");
  g.fillStyle = "#ffe066"; g.beginPath(); g.arc(0, -r * .52, r * .21, 0, 7); g.fill();
  g.fillStyle = "#b9a0fb"; g.beginPath(); g.arc(r * .09, -r * .57, r * .18, 0, 7); g.fill();
  eyes(r, r * .35, r * .05, "#3b2a6b"); g.strokeStyle = "#3b2a6b"; g.lineWidth = 1.6;
  for (const s of [-1, 1]) for (const d of [-1, 1]) { g.beginPath(); g.moveTo(s * r * .5, r * .3); g.lineTo(s * r * .98, r * (.3 + d * .2)); g.stroke(); }
  smile(r, r * .28);
}
function drawRockee(r) {
  g.fillStyle = "#868e96"; g.beginPath(); g.moveTo(-r, r * .3); g.lineTo(-r * .7, -r * .6); g.lineTo(-r * .1, -r * .95); g.lineTo(r * .6, -r * .7);
  g.lineTo(r, r * .1); g.lineTo(r * .7, r * .85); g.lineTo(-r * .6, r * .85); g.closePath(); g.fill(); outline();
  g.fillStyle = "#b8c0c8"; g.beginPath(); g.moveTo(-r * .55, -r * .5); g.lineTo(-r * .1, -r * .82); g.lineTo(r * .35, -r * .5); g.lineTo(-r * .1, -r * .3); g.fill();
  eyes(r, r * .3, r * .1); g.strokeStyle = "#333"; g.lineWidth = 2; g.beginPath(); g.moveTo(-r * .15, r * .42); g.lineTo(r * .15, r * .42); g.stroke();
}

// ---------- 점수판 (Supabase 선택, 없으면 localStorage) ----------
const useSB = () => window.SUPABASE_URL && window.SUPABASE_ANON_KEY;
const sbHeaders = () => ({ apikey: SUPABASE_ANON_KEY, Authorization: "Bearer " + SUPABASE_ANON_KEY, "Content-Type": "application/json" });
async function loadBoard() {
  if (useSB()) { try { const r = await fetch(SUPABASE_URL + "/rest/v1/scores?select=name,score&order=score.desc&limit=5", { headers: sbHeaders() }); if (r.ok) return await r.json(); } catch (e) {} }
  return JSON.parse(localStorage.getItem("clawScores") || "[]").slice(0, 5);
}
async function saveScore(name, s) {
  if (useSB()) { try { const r = await fetch(SUPABASE_URL + "/rest/v1/scores", { method: "POST", headers: { ...sbHeaders(), Prefer: "return=minimal" }, body: JSON.stringify({ name, score: s }) }); if (r.ok) return; } catch (e) {} }
  const a = JSON.parse(localStorage.getItem("clawScores") || "[]"); a.push({ name, score: s }); a.sort((x, y) => y.score - x.score);
  localStorage.setItem("clawScores", JSON.stringify(a.slice(0, 20)));
}
async function renderBoard() {
  const ol = document.getElementById("board"); ol.textContent = "";
  for (const row of await loadBoard()) {
    const li = document.createElement("li"), a = document.createElement("span"), b = document.createElement("span");
    a.textContent = row.name; b.textContent = row.score; li.append(a, b); ol.append(li);
  }
}
function endGame() {
  mode = "over"; sfx.over();
  document.getElementById("ovScore").textContent = `점수 ${score} · 인형 ${caught}개`;
  document.getElementById("save").disabled = false;
  setTimeout(() => { document.getElementById("overlay").classList.add("show"); renderBoard(); }, 700);
}
document.getElementById("save").addEventListener("click", async e => {
  const name = (document.getElementById("nick").value.trim() || "익명").slice(0, 12);
  e.target.disabled = true; await saveScore(name, score); renderBoard();
});
document.getElementById("again").addEventListener("click", startGame);

(function loop() { update(); draw(); requestAnimationFrame(loop); })();
