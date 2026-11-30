// 공튀기기(BOUND) 엔진: 맵 해석과 한 프레임(1/60초) 물리.
// 화면/입력과 분리해 두어 node 테스트와 클리어 가능성 검사에서 그대로 쓴다.
//
// 수치는 원작 플레이 영상에서 잰 값(칸 단위)을 16px 타일로 옮긴 것이다.
//   중력 약 17칸/s²(떨어지는 속도는 최대 9.5칸/s), 일반 반동 1.55칸, 점프 블록 3.7칸, 최대 가로 속도 4.2칸/s,
//   화살표 직진 10칸/s(벽이나 반대 키로만 멈춤), 벽타기 한 번에 약 0.9칸·가로 6칸/s.
//
// 충돌: 원작의 공은 판정상 '가로 폭만 있는 점'이다. 착지하면 공 중심이 블록 윗면에 닿는다.
// 화살표 직진은 공 전체가 블록 윗면 아래로 파묻힌 높이로 날아가서 바로 위 칸의 벽 아래를 지나간다
// (3·16·18스테이지 영상에서 확인).

export const T = 16;            // 타일 한 칸(px)
export const COLS = 20;
export const ROWS = 15;
export const W = COLS * T;      // 320
export const H = ROWS * T;      // 240
export const R = 2;             // 공 판정 반폭(가로). 그림은 이보다 조금 크다.
const EPS = 0.001;

const tps = (v) => (v * T) / 60;               // 칸/초 -> px/프레임
const rise = (h) => Math.sqrt(2 * G * h * T);  // h칸 오르는 초속도
export const G = (17 * T) / 3600;               // 중력(px/프레임²)
export const BOUNCE_V = rise(1.55);
export const JUMP_V = rise(3.7);
export const KICK_V = rise(0.9);                // 벽타기 반동
export const KICK_VX = tps(6);
export const MAX_VX = tps(4.2);
export const ACC = MAX_VX / 18;                 // 약 0.3초에 최고 속도
export const DEC = MAX_VX / 28;
export const MAX_VY = tps(9.5);                 // 떨어지는 최대 속도(칸/초를 px/프레임으로)
export const DASH_V = tps(10);
export const KICK_WIN = 6;      // 벽에 닿은 뒤 이 프레임 안에 반대 키를 누르면 벽타기
export const DASH_SINK = 2;     // 직진 중 공 중심이 화살표 윗면보다 내려가는 깊이(px). 공 전체가 윗면 아래에 든다

// 맵 문자
//  .  빈칸        #  벽돌
//  B  부서지는 블록(한 번 밟으면 사라짐)
//  J  점프 블록    X  폭탄(밟으면 터짐)
//  >  <  화살표 블록(그 방향으로 직진)
const SOLID = new Set(['#', 'B', 'J', 'X', '>', '<']);

export function isSolid(ch) { return SOLID.has(ch); }

// level = { map: [15줄], start: [x, y] }  (start는 칸 단위 공 중심)
export function parseLevel(level) {
  const rows = level.map;
  if (rows.length !== ROWS) throw new Error('맵 높이는 ' + ROWS + '줄이어야 합니다');
  const grid = [];
  rows.forEach((line, y) => {
    if (line.length !== COLS) throw new Error(y + '번째 줄 길이가 ' + COLS + '가 아닙니다: ' + line);
    for (const ch of line) {
      if (ch !== '.' && !SOLID.has(ch)) throw new Error('모르는 맵 문자: ' + ch);
      grid.push(ch);
    }
  });
  const [sx, sy] = level.start;
  return { grid, start: { x: sx * T, y: sy * T } };
}

export function createState(level) {
  return {
    grid: level.grid.slice(),
    x: level.start.x,
    y: level.start.y,
    vx: 0,
    vy: 0,
    dash: 0,          // 화살표로 직진 중이면 -1/1
    dashCol: -1,      // 직진을 시작한 화살표 칸(자기 자신과는 부딪히지 않음)
    wallTimer: 0,     // 벽에 닿은 뒤 남은 벽타기 입력 시간
    wallSide: 0,      // 닿은 벽의 방향(-1 왼쪽, 1 오른쪽)
    first: 0,         // 두 키를 함께 누를 때 먼저 누른 쪽(-1/1)
    prevL: false,
    prevR: false,
    done: null,       // 'clear' | 'die'
  };
}

export function tileAt(s, cx, cy) {
  if (cx < 0) return '#';            // 화면 왼쪽은 벽
  if (cy < 0) return '#';            // 화면 위는 천장
  if (cx >= COLS || cy >= ROWS) return '.';   // 오른쪽은 출구, 아래는 구멍
  return s.grid[cy * COLS + cx];
}

function setTile(s, cx, cy, ch) {
  if (cx >= 0 && cy >= 0 && cx < COLS && cy < ROWS) s.grid[cy * COLS + cx] = ch;
}

// 공이 걸쳐 있는 열 범위와 행에서 단단한 타일
function solidsInRow(s, row) {
  const out = [];
  const x0 = Math.floor((s.x - R) / T), x1 = Math.floor((s.x + R - EPS) / T);
  for (let cx = x0; cx <= x1; cx++) {
    const ch = tileAt(s, cx, row);
    if (isSolid(ch) && !(s.dash && row === Math.floor(s.y / T) && cx === s.dashCol)) out.push({ cx, cy: row, ch });
  }
  return out;
}

// 직진이 끝나면 블록 윗면 위로 올라와 평소 판정으로 돌아간다.
// 바로 위 칸이 벽이면(13스테이지 오른쪽 끝) 올라가지 않고 그 줄에서 그대로 떨어진다.
function endDash(s, vx) {
  s.dash = 0; s.vx = vx; s.vy = 0;
  const row = Math.floor(s.y / T);
  if (!solidsInRow(s, row - 1).length) s.y = row * T - EPS;
}

function kick(s, events) {
  s.vy = -KICK_V;
  s.vx = -s.wallSide * KICK_VX;
  s.wallTimer = 0;
  events.push('kick');
}

// 한 프레임 진행. input = { left, right }. 일어난 일을 이벤트 이름 배열로 돌려준다.
export function step(s, input) {
  const events = [];
  if (s.done) return events;

  const L = !!input.left, Rk = !!input.right;
  const newL = L && !s.prevL, newR = Rk && !s.prevR;
  s.prevL = L; s.prevR = Rk;
  // 가속 방향: 한쪽만 누르면 그쪽, 둘 다 누르면 먼저 누른 쪽
  if (L && Rk) { if (!s.first) s.first = newL && !newR ? 1 : -1; }
  else s.first = 0;
  const dir = L && Rk ? s.first : (Rk ? 1 : 0) - (L ? 1 : 0);

  // ── 가로 속도 ──
  if (s.dash) {
    // 직진 중 반대 방향키를 누르면 그 자리에서 떨어지기 시작한다
    // (원래 방향 관성은 남고, 누르고 있는 반대 키가 감속시킨다)
    // 화살표 블록 위에서는 멈추지 않는다. 멈추자마자 같은 화살표에 다시 떨어져 직진·멈춤을 무한 반복하기 때문.
    const onArrow = Math.floor((s.x - R) / T) <= s.dashCol && s.dashCol <= Math.floor((s.x + R - EPS) / T);
    if (!onArrow && ((s.dash > 0 && L && dir <= 0) || (s.dash < 0 && Rk && dir >= 0))) {
      endDash(s, s.dash * MAX_VX);
      events.push('stop');
    } else {
      s.vx = s.dash * DASH_V; s.vy = 0;
    }
  }
  if (!s.dash) {
    if (dir) {
      // 벽타기로 최고 속도를 넘었을 때는 같은 방향으로 더 붙이지 않는다
      if (Math.abs(s.vx) < MAX_VX || Math.sign(s.vx) !== dir) {
        s.vx = Math.max(-MAX_VX, Math.min(MAX_VX, s.vx + dir * ACC));
      }
    } else if (s.vx > 0) s.vx = Math.max(0, s.vx - DEC);
    else if (s.vx < 0) s.vx = Math.min(0, s.vx + DEC);

    // 벽에 닿은 직후 벽 반대쪽 키를 새로 누르면 벽타기
    if (s.wallTimer > 0) {
      if ((s.wallSide > 0 && newL) || (s.wallSide < 0 && newR)) kick(s, events);
      else s.wallTimer--;
    }
    s.vy = Math.min(MAX_VY, s.vy + G);
  }

  // ── 가로 이동 ──
  s.x += s.vx;
  const row = Math.floor(s.y / T);
  let hits = solidsInRow(s, row);
  if (hits.length) {
    const side = s.vx > 0 ? 1 : -1;
    if (side > 0) s.x = Math.min(...hits.map(h => h.cx)) * T - R;
    else s.x = (Math.max(...hits.map(h => h.cx)) + 1) * T + R;
    events.push('wall');
    if (s.dash) {
      // 직진 중 벽에 부딪히면 반대로 튕겨 나오며 떨어진다
      endDash(s, -side * MAX_VX);
    } else {
      s.vx = -s.vx * 0.5;
      s.wallSide = side;
      // 벽에 닿는 순간 반대쪽 키가 눌려 있으면 바로 벽타기 (양쪽 키를 함께 누르면 자동 벽타기)
      if ((side > 0 && L) || (side < 0 && Rk)) kick(s, events);
      else s.wallTimer = KICK_WIN;
    }
  }

  // ── 세로 이동 ──
  if (!s.dash) {
    const before = Math.floor(s.y / T);
    s.y += s.vy;
    const now = Math.floor(s.y / T);
    if (s.vy > 0 && now > before) {
      hits = solidsInRow(s, now);
      if (hits.length) land(s, hits, now, events);
    } else if (s.vy < 0 && now < before) {
      hits = solidsInRow(s, now);
      if (hits.length) {
        s.y = (now + 1) * T;
        s.vy = 0.5;
        events.push('ceil');
      }
    }
  }

  // ── 화면 밖 ──
  if (s.done) return events;
  if (s.y > H + 4) { s.done = 'die'; events.push('fall'); }
  else if (s.x - R > W) { s.done = 'clear'; events.push('clear'); }
  return events;
}

function land(s, hits, row, events) {
  const col = Math.floor(s.x / T);
  const under = hits.find(h => h.cx === col) || hits[0];
  const top = row * T;
  if (under.ch === 'X') { s.y = top - EPS; s.done = 'die'; events.push('bomb'); return; }
  // 부서지는 블록: 한 번 튀어 오른 뒤 사라진다
  if (under.ch === 'B') { setTile(s, under.cx, under.cy, '.'); events.push('break'); }
  if (under.ch === '>' || under.ch === '<') {
    // 원작은 공 전체가 화살표 블록 윗면보다 아래로 파묻힌 높이로 직진한다.
    // 그래서 위 칸 벽에는 걸리지 않고 그 아래를 지나간다(3·16·18스테이지).
    s.dash = under.ch === '>' ? 1 : -1;
    s.dashCol = under.cx;
    s.y = top + DASH_SINK;
    s.vy = 0;
    s.vx = s.dash * DASH_V;
    events.push('dash');
  } else {
    s.y = top - EPS;
    s.vy = under.ch === 'J' ? -JUMP_V : -BOUNCE_V;
    if (under.ch === 'J') events.push('jump');
  }
  events.push('bounce');
}
