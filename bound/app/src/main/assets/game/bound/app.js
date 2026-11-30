// 공튀기기 화면·입력·진행. 물리는 engine.js, 맵은 levels.js.
// 화면 흐름은 원작을 따른다: 파란 화면(STAGE/BOUND/SCORE) → 맵이 아래에서 밀려 올라옴 → 플레이.
import { T, COLS, ROWS, W, H, parseLevel, createState, step } from '/game/bound/engine.js';
import { LEVELS } from '/game/bound/levels.js';
// 그림(타일, 공, 전환 화면, 효과)은 스킨이 맡는다.
import skin from '/game/bound/skins/neon.js';

const LIVES = 10;           // 원작 시작 BOUND 수. 0에서 한 번 더 죽으면 게임 오버
const DEATH_PENALTY = 30;   // 구멍에 빠지거나 폭탄을 밟으면 +30점 (낮을수록 좋은 점수)
const CARD_MS = 1100;       // 파란 화면
const SLIDE_MS = 450;       // 맵이 밀려 올라오는 시간
const DEAD_MS = 450;
const STORE_KEY = 'bound:v2';

const S = skin.scale;       // 화면 배율: 물리 1px → 캔버스 S px

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = W * S;
canvas.height = H * S;
ctx.imageSmoothingEnabled = !skin.pixelated;

const $ = (id) => document.getElementById(id);
const hudStage = $('hud-stage'), hudLives = $('hud-lives'), hudScore = $('hud-score');
const overlay = $('overlay'), ovTitle = $('ov-title'), ovSub = $('ov-sub');
const btnStart = $('btn-start'), btnContinue = $('btn-continue');

// ── 저장 (막힌 환경에서도 게임은 돌아가야 하므로 실패는 무시) ──
function load() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch (e) { return {}; }
}
function save(data) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); } catch (e) { /* 무시 */ }
}
const saved = Object.assign({ reached: 1, best: 0 }, load());

// ── 진행 상태 ──
let mode = 'title';          // title | card | slide | play | dead | paused | over | end
let stageIdx = 0;
let level = null;
let st = null;
let lives = LIVES;
let score = 0;
let fullRun = false;         // 1스테이지부터 이어하기 없이 진행 중인지
let timer = 0;
let trail = [];              // 공 잔상(최근 위치)
const keys = { left: false, right: false };

function startRun(fromIdx) {
  stageIdx = fromIdx;
  lives = LIVES;
  score = 0;
  fullRun = fromIdx === 0;
  hideOverlay();
  showCard();
}

// 파란 화면 → 맵 슬라이드 → 플레이
function showCard() {
  level = parseLevel(LEVELS[stageIdx]);
  st = createState(level);
  trail = [];
  mode = 'card';
  timer = CARD_MS;
  if (stageIdx + 1 > saved.reached) { saved.reached = stageIdx + 1; save(saved); }
  updateHud();
}

function onDeath() {
  score += DEATH_PENALTY;
  mode = 'dead';
  timer = DEAD_MS;
  updateHud();
}

function afterDeath() {
  if (lives <= 0) {
    mode = 'over';
    showOverlay('GAME OVER', 'STAGE ' + (stageIdx + 1) + ' · SCORE ' + score, true);
    return;
  }
  lives--;
  showCard();
}

function onClear() {
  if (stageIdx + 1 >= LEVELS.length) {
    mode = 'end';
    let sub = 'SCORE ' + score;
    if (fullRun) {
      if (!saved.best || score < saved.best) { saved.best = score; sub += ' · 최고 기록!'; }
      else sub += ' · 최고 ' + saved.best;
    } else {
      sub += ' · 이어하기 기록은 최고 점수에 남지 않습니다';
    }
    save(saved);
    showOverlay('ALL CLEAR', sub, true);
    return;
  }
  stageIdx++;
  showCard();
}

// ── 오버레이 (타이틀·게임 오버·엔딩에서만) ──
function showOverlay(title, sub, withButtons) {
  ovTitle.textContent = title;
  ovSub.textContent = sub || '';
  overlay.hidden = false;
  btnStart.hidden = !withButtons;
  const canContinue = withButtons && saved.reached > 1;
  btnContinue.hidden = !canContinue;
  if (canContinue) btnContinue.textContent = '이어하기 · STAGE ' + saved.reached;
  btnStart.textContent = mode === 'title' ? '처음부터 시작' : '처음부터 다시';
}
function hideOverlay() { overlay.hidden = true; }

function showTitle() {
  mode = 'title';
  stageIdx = 0;
  level = parseLevel(LEVELS[0]);
  st = createState(level);
  const sub = saved.best ? '최고 기록 ' + saved.best + '점 (낮을수록 좋음)' : '공을 화면 오른쪽 밖으로 내보내세요';
  showOverlay('공튀기기', sub, true);
  updateHud();
}

// ── HUD (계속 읽는 숫자라 픽셀 폰트가 아닌 산세리프) ──
function updateHud() {
  hudStage.textContent = (stageIdx + 1) + ' / ' + LEVELS.length;
  hudLives.textContent = lives;
  hudScore.textContent = score;
}

// ── 그림 (스킨에 맡김) ──
const TS = T * S;
const CW = W * S, CH = H * S;

function drawMap(dy) {
  skin.drawBackground(ctx, CW, CH, dy);
  const grid = st.grid;
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const ch = grid[y * COLS + x];
      if (ch !== '.') ctx.drawImage(skin.tiles[ch], x * TS, y * TS + dy);
    }
  }
}

// 판정상 공 중심은 블록 윗면에 닿으므로, 그림은 반지름만큼 위로 올려 그린다.
// 화살표 직진 중에는 원작처럼 블록에 파묻힌 높이 그대로 그린다.
function ballY() { return st.y * S - (st.dash ? 0 : skin.ballLift); }

function drawCard(dy) {
  skin.drawCard(ctx, dy, { stage: stageIdx + 1, lives, score }, CW, CH);
}

function draw() {
  if (mode === 'card') { drawCard(0); return; }
  if (mode === 'slide') {
    const p = 1 - Math.max(0, timer) / SLIDE_MS;
    const off = Math.round((1 - p) * CH);
    drawMap(off);
    drawCard(off - CH);
    return;
  }
  drawMap(0);
  if (mode === 'play' || mode === 'paused') skin.drawBall(ctx, st.x * S, ballY(), trail, st);
  if (skin.drawFx) skin.drawFx(ctx, 0);
  if (mode === 'paused') skin.drawPause(ctx, CW, CH);
}

// ── 고정 60Hz 루프 ──
const STEP_MS = 1000 / 60;
let last = performance.now();
let acc = 0;

function tick(now) {
  let dt = now - last;
  last = now;
  if (dt > 250) dt = 250;   // 탭 전환 뒤 몰아서 돌지 않게
  acc += dt;
  while (acc >= STEP_MS) {
    update(STEP_MS);
    acc -= STEP_MS;
  }
  draw();
  requestAnimationFrame(tick);
}

function update(ms) {
  if (mode === 'card') {
    timer -= ms;
    if (timer <= 0) { mode = 'slide'; timer = SLIDE_MS; }
    return;
  }
  if (mode === 'slide') {
    timer -= ms;
    if (timer <= 0) { mode = 'play'; trail = []; }
    return;
  }
  if (mode === 'dead') {
    timer -= ms;
    if (timer <= 0) afterDeath();
    return;
  }
  if (mode !== 'play') return;

  const ev = step(st, keys);
  if (skin.onEvents && ev.length) skin.onEvents(ev, st.x * S, ballY());
  trail.push([st.x * S, ballY()]);
  if (trail.length > 10) trail.shift();
  if (ev.includes('bounce')) { score++; hudScore.textContent = score; }

  if (st.done === 'clear') onClear();
  else if (st.done === 'die') onDeath();
}

// ── 입력 ──
const LEFT = ['ArrowLeft', 'KeyA'];
const RIGHT = ['ArrowRight', 'KeyD'];

window.addEventListener('keydown', (e) => {
  if (LEFT.includes(e.code)) { keys.left = true; e.preventDefault(); }
  else if (RIGHT.includes(e.code)) { keys.right = true; e.preventDefault(); }
  else if (e.code === 'Enter') {
    // 원작처럼 Enter로 일시정지
    if (mode === 'play') { mode = 'paused'; e.preventDefault(); }
    else if (mode === 'paused') { mode = 'play'; e.preventDefault(); }
    else if (mode === 'title' || mode === 'over' || mode === 'end') { e.preventDefault(); startRun(0); }
  } else if (e.code === 'Space') {
    if (mode === 'title' || mode === 'over' || mode === 'end') { e.preventDefault(); startRun(0); }
    else if (mode !== 'paused') e.preventDefault();
  } else if (e.code === 'KeyC' && !btnContinue.hidden && !overlay.hidden) {
    startRun(saved.reached - 1);
  }
});
window.addEventListener('keyup', (e) => {
  if (LEFT.includes(e.code)) keys.left = false;
  else if (RIGHT.includes(e.code)) keys.right = false;
});
window.addEventListener('blur', () => {
  keys.left = keys.right = false;
  if (mode === 'play') mode = 'paused';
});

btnStart.addEventListener('click', () => startRun(0));
btnContinue.addEventListener('click', () => startRun(saved.reached - 1));

function holdButton(el, k) {
  const on = (e) => { e.preventDefault(); keys[k] = true; el.classList.add('down'); };
  const off = () => { keys[k] = false; el.classList.remove('down'); };
  el.addEventListener('pointerdown', on);
  el.addEventListener('pointerup', off);
  el.addEventListener('pointercancel', off);
  el.addEventListener('pointerleave', off);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  blockTouchDefault(el);
}

// iOS는 pointerdown의 preventDefault로는 롱프레스 돋보기(루페)·선택을 취소하지 않는다.
// touchstart에서 막아야 하고, passive: false가 아니면 무시된다.
// 이 요소에서는 click이 생기지 않으므로 pointer 이벤트로만 다룬다.
function blockTouchDefault(el) {
  el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
}
holdButton($('btn-left'), 'left');
holdButton($('btn-right'), 'right');
const btnPause = $('btn-pause');
btnPause.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (mode === 'play') mode = 'paused';
  else if (mode === 'paused') mode = 'play';
});
btnPause.addEventListener('contextmenu', (e) => e.preventDefault());
blockTouchDefault(btnPause);
blockTouchDefault(canvas);

if (window.matchMedia('(hover: none) and (pointer: coarse)').matches) {
  document.body.classList.add('is-touch');
  // 롱프레스로 뜨는 컨텍스트 메뉴(이미지 저장·복사 등)를 막는다
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('selectstart', (e) => e.preventDefault());
}

// 아래 설명의 블록 그림
document.querySelectorAll('#block-legend canvas').forEach((c) => {
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = !skin.pixelated;
  g.drawImage(skin.tiles[c.dataset.tile], 0, 0, c.width, c.height);
});

// 캔버스 글자가 스킨 폰트로 나오도록 폰트를 먼저 불러 둔다
if (document.fonts && document.fonts.load) for (const f of skin.fonts || []) document.fonts.load(f).catch(() => {});

// 안드로이드 앱 화면이 일시정지 여부를 알 수 있게 한다
window.boundMode = () => mode;

showTitle();

requestAnimationFrame(tick);
