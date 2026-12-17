"use strict";
// ---- 몬스터 인형뽑기 (오리지널 캐릭터 6종) ----
const cv = document.getElementById("c");
const g = cv.getContext("2d");
const W = cv.width, H = cv.height;

const FLOOR = 470, TOP = 100, GLASS_L = 30, GLASS_R = 450, CHUTE_R = 115, CHUTE_X = 72;
const MAX_TRIES = 8;

// 이름, 점수, 그리는 함수 (모두 직접 만든 오리지널 디자인)
const KINDS = [
  { name: "번개토끼", pts: 30, draw: drawZapbun },
  { name: "불꽃여우", pts: 40, draw: drawFlamlet },
  { name: "물방울이", pts: 20, draw: drawAquaboo },
  { name: "새싹이",   pts: 20, draw: drawLeafi },
  { name: "달빛냥",   pts: 50, draw: drawMoonpuff },
  { name: "돌돌이",   pts: 10, draw: drawRockee },
];

let toys, state, clawX, clawY, grabbed, slipAt, tries, score, caught, msg, msgT, keys = {};

function newToy(x, y) {
  const kind = Math.floor(Math.random() * KINDS.length);
  return { x, y, vy: 0, r: 30 + Math.random() * 8, kind, rot: (Math.random() - .5) * .4, in: false };
}
function spawnToys(n, fromTop) {
  for (let i = 0; i < n; i++) {
    for (let t = 0; t < 30; t++) {
      const x = CHUTE_R + 40 + Math.random() * (GLASS_R - CHUTE_R - 80);
      if (toys.every(o => Math.abs(o.x - x) > 46)) { toys.push(newToy(x, fromTop ? TOP : FLOOR - 40)); break; }
    }
  }
}
function reset() {
  toys = []; spawnToys(7, false);
  state = "idle"; clawX = 260; clawY = TOP; grabbed = null; slipAt = null;
  tries = MAX_TRIES; score = 0; caught = 0; msg = ""; msgT = 0;
  document.getElementById("overlay").classList.remove("show");
}

// ---------- 입력 ----------
addEventListener("keydown", e => {
  if (e.key === "ArrowLeft") keys.l = 1;
  if (e.key === "ArrowRight") keys.r = 1;
  if (e.code === "Space") { e.preventDefault(); doDrop(); }
});
addEventListener("keyup", e => {
  if (e.key === "ArrowLeft") keys.l = 0;
  if (e.key === "ArrowRight") keys.r = 0;
});
function hold(id, k) {
  const b = document.getElementById(id);
  b.addEventListener("pointerdown", e => { e.preventDefault(); keys[k] = 1; });
  ["pointerup", "pointerleave", "pointercancel"].forEach(ev => b.addEventListener(ev, () => keys[k] = 0));
}
hold("left", "l"); hold("right", "r");
document.getElementById("drop").addEventListener("pointerdown", e => { e.preventDefault(); doDrop(); });
function doDrop() { if (state === "idle" && tries > 0) { state = "down"; tries--; } }

// ---------- 게임 로직 ----------
function toast(t) { msg = t; msgT = 90; }

function update() {
  // 인형 물리 (중력)
  for (const t of toys) {
    if (t === grabbed) continue;
    const inChute = t.x < CHUTE_R;
    const floor = inChute ? 640 : FLOOR - t.r;
    if (t.y < floor || t.vy) { t.vy += 0.5; t.y += t.vy; if (t.y >= floor) { t.y = floor; t.vy = 0; } }
    if (inChute && t.y >= 560 && !t.in) { t.in = true; }
  }
  toys = toys.filter(t => !(t.in && t.y > 560));

  if (state === "idle") {
    if (keys.l) clawX -= 3.2;
    if (keys.r) clawX += 3.2;
    clawX = Math.max(GLASS_L + 30, Math.min(GLASS_R - 30, clawX));
  } else if (state === "down") {
    clawY += 4;
    const tip = clawY + 34;
    const hit = toys.filter(t => !t.in && Math.abs(t.x - clawX) < t.r * 0.85 + 6 && tip >= t.y - t.r * 0.6)
                    .sort((a, b) => a.y - b.y)[0];
    if (hit) {
      grabbed = hit; hit.vy = 0;
      slipAt = Math.random() < 0.35 ? TOP + (clawY - TOP) * (0.2 + Math.random() * 0.6) : null; // 35%는 도중에 놓침
      state = "up";
    } else if (tip >= FLOOR) state = "up";
  } else if (state === "up") {
    clawY -= 3;
    if (grabbed) grabbed.y = clawY + 34 + grabbed.r * 0.5, grabbed.x = clawX;
    if (grabbed && slipAt !== null && clawY <= slipAt) { grabbed = null; slipAt = null; toast("앗, 놓쳤다!"); }
    if (clawY <= TOP) { clawY = TOP; state = "carry"; }
  } else if (state === "carry") {
    clawX += Math.sign(CHUTE_X - clawX) * 3.5;
    if (grabbed) grabbed.x = clawX;
    if (Math.abs(clawX - CHUTE_X) < 4) { clawX = CHUTE_X; state = "release"; }
  } else if (state === "release") {
    if (grabbed) {
      const k = KINDS[grabbed.kind];
      score += k.pts; caught++; toast(k.name + " 획득! +" + k.pts);
      grabbed = null;
    }
    setTimeout(() => { if (state === "release") state = "back"; }, 500);
    state = "wait";
  } else if (state === "back") {
    clawX += 4;
    if (clawX >= 260) {
      if (toys.length < 4) spawnToys(4, true);
      state = "idle";
      if (tries <= 0) endGame();
    }
  }
  if (msgT > 0) msgT--;
}

// ---------- 그리기 ----------
function draw() {
  g.clearRect(0, 0, W, H);
  // 기계 본체
  g.fillStyle = "#ff6b9d"; rr(10, 20, 460, 610, 24); g.fill();
  g.fillStyle = "#ffd166"; rr(10, 20, 460, 64, 24); g.fill();
  g.fillStyle = "#3b2a6b"; g.font = "bold 28px sans-serif"; g.textAlign = "center";
  g.fillText("MONSTER CLAW", W / 2, 62);
  // 유리 내부
  g.fillStyle = "#c9f1ff"; rr(GLASS_L, 90, GLASS_R - GLASS_L, FLOOR - 90 + 30, 10); g.fill();
  g.fillStyle = "#a0d8ef"; g.fillRect(GLASS_L, FLOOR, GLASS_R - GLASS_L, 30);
  // 배출구
  g.fillStyle = "#222"; g.fillRect(GLASS_L, FLOOR, CHUTE_R - GLASS_L, 30);
  g.fillStyle = "#ffffff"; g.font = "bold 13px sans-serif"; g.fillText("출구", (GLASS_L + CHUTE_R) / 2, FLOOR + 20);
  // 레일
  g.fillStyle = "#888"; g.fillRect(GLASS_L, TOP - 14, GLASS_R - GLASS_L, 8);

  // 인형
  for (const t of toys) {
    g.save(); g.translate(t.x, t.y); g.rotate(t.rot); KINDS[t.kind].draw(t.r); g.restore();
  }
  // 집게
  g.strokeStyle = "#555"; g.lineWidth = 4;
  g.beginPath(); g.moveTo(clawX, TOP - 10); g.lineTo(clawX, clawY); g.stroke();
  g.fillStyle = "#444"; g.fillRect(clawX - 14, TOP - 18, 28, 14);
  const open = (state === "down" || state === "idle" || state === "back") ? 20 : 8;
  g.strokeStyle = "#333"; g.lineWidth = 6; g.lineCap = "round";
  g.fillStyle = "#666"; g.beginPath(); g.arc(clawX, clawY, 10, 0, 7); g.fill();
  for (const s of [-1, 1]) {
    g.beginPath(); g.moveTo(clawX, clawY); g.lineTo(clawX + s * open, clawY + 18);
    g.lineTo(clawX + s * (open - 10), clawY + 36); g.stroke();
  }
  // 유리 반사
  g.fillStyle = "rgba(255,255,255,.18)"; g.beginPath();
  g.moveTo(GLASS_L + 20, 92); g.lineTo(GLASS_L + 90, 92); g.lineTo(GLASS_L + 30, FLOOR - 4); g.lineTo(GLASS_L + 4, FLOOR - 4); g.fill();

  // HUD
  g.fillStyle = "#fff"; g.font = "bold 20px sans-serif"; g.textAlign = "left";
  g.fillText("점수 " + score, 24, 530);
  g.textAlign = "right"; g.fillText("남은 기회 " + tries, W - 24, 530);
  g.textAlign = "center"; g.font = "16px sans-serif"; g.fillText("잡은 인형 " + caught + "개", W / 2, 570);
  if (msgT > 0) {
    g.globalAlpha = Math.min(1, msgT / 30);
    g.fillStyle = "#3b2a6b"; rr(W / 2 - 110, 250, 220, 44, 12); g.fill();
    g.fillStyle = "#fff"; g.font = "bold 18px sans-serif"; g.fillText(msg, W / 2, 279);
    g.globalAlpha = 1;
  }
}
function rr(x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }

// ----- 오리지널 몬스터 도안 (중심 0,0 / 반지름 r) -----
function eyes(r, dx, dy, c) {
  g.fillStyle = c || "#222";
  for (const s of [-1, 1]) { g.beginPath(); g.arc(s * dx, dy, r * .09, 0, 7); g.fill(); }
  g.fillStyle = "#fff";
  for (const s of [-1, 1]) { g.beginPath(); g.arc(s * dx + 1.5, dy - 1.5, r * .035, 0, 7); g.fill(); }
}
function blob(r, color) { g.fillStyle = color; g.beginPath(); g.ellipse(0, 0, r, r * .92, 0, 0, 7); g.fill(); g.strokeStyle = "rgba(0,0,0,.25)"; g.lineWidth = 2; g.stroke(); }
function smile(r, y) { g.strokeStyle = "#333"; g.lineWidth = 2; g.beginPath(); g.arc(0, y, r * .13, .1 * Math.PI, .9 * Math.PI); g.stroke(); }
function cheeks(r, c) { g.fillStyle = c; for (const s of [-1, 1]) { g.beginPath(); g.arc(s * r * .5, r * .2, r * .13, 0, 7); g.fill(); } }

function drawZapbun(r) { // 노란 토끼 + 번개 꼬리
  g.fillStyle = "#ffd93d"; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * r * .45, -r * 1.0, r * .2, r * .5, s * .2, 0, 7); g.fill(); }
  g.fillStyle = "#ffd93d"; g.beginPath(); g.moveTo(r * .8, r * .2); g.lineTo(r * 1.3, -r * .2); g.lineTo(r * 1.05, -r * .05); g.lineTo(r * 1.4, -r * .6); g.lineTo(r * .9, -r * .1); g.lineTo(r * 1.1, -r * .1); g.fill();
  blob(r, "#ffe66d"); eyes(r, r * .33, -r * .1); cheeks(r, "#ff8c8c"); smile(r, r * .15);
}
function drawFlamlet(r) { // 주황 여우 + 불꽃
  g.fillStyle = "#ff7b39"; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * r * .3, -r * .7); g.lineTo(s * r * .75, -r * 1.25); g.lineTo(s * r * .85, -r * .35); g.fill(); }
  g.fillStyle = "#ff4d4d"; g.beginPath(); g.moveTo(-r * .25, -r * .85); g.quadraticCurveTo(0, -r * 1.6, r * .25, -r * .85); g.fill();
  g.fillStyle = "#ffd166"; g.beginPath(); g.moveTo(-r * .12, -r * .88); g.quadraticCurveTo(0, -r * 1.3, r * .12, -r * .88); g.fill();
  blob(r, "#ff9f5a"); g.fillStyle = "#fff3e0"; g.beginPath(); g.ellipse(0, r * .35, r * .5, r * .35, 0, 0, 7); g.fill();
  eyes(r, r * .35, -r * .1); g.fillStyle = "#333"; g.beginPath(); g.arc(0, r * .2, r * .07, 0, 7); g.fill();
}
function drawAquaboo(r) { // 파란 물방울
  g.fillStyle = "#4dabf7"; g.beginPath(); g.moveTo(0, -r * 1.3); g.quadraticCurveTo(r * 1.1, -r * .1, r * .95, r * .3);
  g.quadraticCurveTo(r * .6, r * 1, 0, r * .95); g.quadraticCurveTo(-r * .6, r * 1, -r * .95, r * .3); g.quadraticCurveTo(-r * 1.1, -r * .1, 0, -r * 1.3); g.fill();
  g.strokeStyle = "rgba(0,0,0,.25)"; g.lineWidth = 2; g.stroke();
  g.fillStyle = "rgba(255,255,255,.55)"; g.beginPath(); g.ellipse(-r * .4, -r * .1, r * .12, r * .25, .4, 0, 7); g.fill();
  eyes(r, r * .3, r * .15); smile(r, r * .4);
}
function drawLeafi(r) { // 초록 새싹
  g.strokeStyle = "#2f9e44"; g.lineWidth = 4; g.beginPath(); g.moveTo(0, -r * .85); g.lineTo(0, -r * 1.15); g.stroke();
  g.fillStyle = "#51cf66"; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * r * .3, -r * 1.2, r * .32, r * .14, s * -.5, 0, 7); g.fill(); }
  blob(r, "#8ce99a"); g.fillStyle = "#b2f2bb"; g.beginPath(); g.ellipse(0, r * .4, r * .55, r * .3, 0, 0, 7); g.fill();
  eyes(r, r * .33, -r * .05); cheeks(r, "#ffa8a8"); smile(r, r * .12);
}
function drawMoonpuff(r) { // 보라 고양이 + 초승달
  g.fillStyle = "#845ef7"; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * r * .35, -r * .7); g.lineTo(s * r * .8, -r * 1.2); g.lineTo(s * r * .95, -r * .3); g.fill(); }
  blob(r, "#b197fc");
  g.fillStyle = "#ffe066"; g.beginPath(); g.arc(0, -r * .5, r * .2, 0, 7); g.fill();
  g.fillStyle = "#b197fc"; g.beginPath(); g.arc(r * .08, -r * .55, r * .17, 0, 7); g.fill();
  eyes(r, r * .35, r * .05, "#3b2a6b"); g.strokeStyle = "#3b2a6b"; g.lineWidth = 2;
  for (const s of [-1, 1]) for (const d of [-.1, .1]) { g.beginPath(); g.moveTo(s * r * .5, r * .3); g.lineTo(s * r * .95, r * (.3 + d * 2)); g.stroke(); }
  smile(r, r * .28);
}
function drawRockee(r) { // 회색 바위
  g.fillStyle = "#868e96"; g.beginPath(); g.moveTo(-r, r * .3); g.lineTo(-r * .7, -r * .6); g.lineTo(-r * .1, -r * .95); g.lineTo(r * .6, -r * .7);
  g.lineTo(r, r * .1); g.lineTo(r * .7, r * .85); g.lineTo(-r * .6, r * .85); g.closePath(); g.fill();
  g.strokeStyle = "rgba(0,0,0,.3)"; g.lineWidth = 2; g.stroke();
  g.fillStyle = "#adb5bd"; g.beginPath(); g.moveTo(-r * .5, -r * .5); g.lineTo(-r * .1, -r * .8); g.lineTo(r * .3, -r * .5); g.lineTo(-r * .1, -r * .3); g.fill();
  eyes(r, r * .3, r * .1); g.strokeStyle = "#333"; g.lineWidth = 2; g.beginPath(); g.moveTo(-r * .15, r * .4); g.lineTo(r * .15, r * .4); g.stroke();
}

// ---------- 점수판 (Supabase 선택, 없으면 localStorage) ----------
const useSB = () => window.SUPABASE_URL && window.SUPABASE_ANON_KEY;
const sbHeaders = () => ({ apikey: SUPABASE_ANON_KEY, Authorization: "Bearer " + SUPABASE_ANON_KEY, "Content-Type": "application/json" });

async function loadBoard() {
  if (useSB()) {
    try {
      const r = await fetch(SUPABASE_URL + "/rest/v1/scores?select=name,score&order=score.desc&limit=5", { headers: sbHeaders() });
      if (r.ok) return await r.json();
    } catch (e) { /* 네트워크 오류 시 로컬로 대체 */ }
  }
  return JSON.parse(localStorage.getItem("clawScores") || "[]").slice(0, 5);
}
async function saveScore(name, s) {
  if (useSB()) {
    try {
      const r = await fetch(SUPABASE_URL + "/rest/v1/scores", { method: "POST", headers: { ...sbHeaders(), Prefer: "return=minimal" }, body: JSON.stringify({ name, score: s }) });
      if (r.ok) return;
    } catch (e) { /* 실패 시 로컬 저장 */ }
  }
  const a = JSON.parse(localStorage.getItem("clawScores") || "[]");
  a.push({ name, score: s }); a.sort((x, y) => y.score - x.score);
  localStorage.setItem("clawScores", JSON.stringify(a.slice(0, 20)));
}
async function renderBoard() {
  const ol = document.getElementById("board"); ol.textContent = "";
  for (const row of await loadBoard()) {
    const li = document.createElement("li");
    const a = document.createElement("span"); a.textContent = row.name;   // textContent로 XSS 방지
    const b = document.createElement("span"); b.textContent = row.score;
    li.append(a, b); ol.append(li);
  }
}
function endGame() {
  document.getElementById("ovScore").textContent = `점수 ${score} · 인형 ${caught}개`;
  document.getElementById("save").disabled = false;
  document.getElementById("overlay").classList.add("show");
  renderBoard();
}
document.getElementById("save").addEventListener("click", async e => {
  const name = (document.getElementById("nick").value.trim() || "익명").slice(0, 12);
  e.target.disabled = true; await saveScore(name, score); renderBoard();
});
document.getElementById("again").addEventListener("click", reset);

reset();
(function loop() { update(); draw(); requestAnimationFrame(loop); })();
