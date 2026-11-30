// 네온 스킨: 어두운 남색 바탕에 빛나는 외곽선 블록, 빛 꼬리를 끄는 공.
// 그림만 맡는다. 규칙·물리·화면 흐름은 app.js/engine.js 그대로다.
//
// 내보내는 것(app.js가 쓴다)
//   scale        캔버스 배율(물리 1px → 캔버스 scale px)
//   pixelated    true면 확대할 때 픽셀을 뭉개지 않는다
//   tiles        { 맵 문자: T*scale 크기 캔버스 }
//   ballLift     공을 판정점보다 얼마나 위에 그릴지(캔버스 px). 화살표 직진 중에는 0
//   fonts        먼저 불러 둘 폰트(document.fonts.load 형식)
//   drawBackground(ctx, w, h, dy), drawBall(ctx, x, y, trail, st),
//   drawCard(ctx, dy, { stage, lives, score }, w, h), drawPause(ctx, w, h)
//   onEvents(events, x, y)  한 프레임에 일어난 일(bounce, break, bomb …)로 효과를 만든다
//   drawFx(ctx)             그 효과를 그린다
import { T } from '/game/bound/engine.js';
import { tile, rr, arrowPath, chevron, effects, squasher } from '/game/bound/skins/kit.js';

const S = 4, TS = T * S;
const FONT = '"Orbitron", "Pretendard", sans-serif';
const C = { wall: '#7b6cff', crack: '#ff5fa2', jump: '#9dff57', bomb: '#ff4d5e', arrow: '#ffc93d', ball: '#63f3ff' };

// 안쪽이 살짝 차오른 둥근 사각형 + 빛나는 테두리
function glowBox(g, color, fillAlpha, dash) {
  g.shadowColor = color; g.shadowBlur = 10;
  rr(g, 7, 7, TS - 14, TS - 14, 10);
  g.fillStyle = color; g.globalAlpha = fillAlpha; g.fill(); g.globalAlpha = 1;
  g.lineWidth = 3; g.strokeStyle = color;
  if (dash) g.setLineDash(dash);
  g.stroke();
  g.setLineDash([]);
}

function arrowTile(d) {
  return tile(TS, (g) => {
    glowBox(g, C.arrow, 0.14);
    arrowPath(g, TS / 2, TS / 2, 34, d);
    g.fillStyle = C.arrow; g.fill();
  });
}

const tiles = {
  '#': tile(TS, (g) => {
    glowBox(g, C.wall, 0.16);
    g.shadowBlur = 0; g.fillStyle = 'rgba(255,255,255,0.18)';
    rr(g, 14, 13, TS - 28, 4, 2); g.fill();
  }),
  'B': tile(TS, (g) => {
    glowBox(g, C.crack, 0.1, [8, 6]);
    g.lineWidth = 2.5; g.strokeStyle = C.crack; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(20, 18); g.lineTo(30, 30); g.lineTo(26, 40); g.lineTo(36, 46);
    g.moveTo(30, 30); g.lineTo(43, 24); g.stroke();
  }),
  'J': tile(TS, (g) => {
    glowBox(g, C.jump, 0.14);
    g.lineWidth = 4; g.strokeStyle = C.jump; g.lineCap = 'round'; g.lineJoin = 'round';
    chevron(g, TS / 2, 26, 22, 10); g.stroke();
    chevron(g, TS / 2, 39, 22, 10); g.stroke();
  }),
  'X': tile(TS, (g) => {
    glowBox(g, C.bomb, 0.14);
    g.fillStyle = C.bomb;
    g.beginPath(); g.arc(TS / 2, 35, 11, 0, Math.PI * 2); g.fill();
    g.lineWidth = 3; g.strokeStyle = C.bomb; g.lineCap = 'round';
    g.beginPath(); g.moveTo(TS / 2 + 5, 25); g.quadraticCurveTo(TS / 2 + 9, 18, TS / 2 + 14, 19); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(TS / 2 - 4, 31, 3, 0, Math.PI * 2); g.fill();
  }),
  '>': arrowTile(1),
  '<': arrowTile(-1),
};

// 바탕은 한 번만 그려 둔다
let bgCanvas = null;
function background(w, h) {
  if (bgCanvas && bgCanvas.width === w) return bgCanvas;
  bgCanvas = document.createElement('canvas');
  bgCanvas.width = w; bgCanvas.height = h;
  const g = bgCanvas.getContext('2d');
  const grad = g.createRadialGradient(w * 0.5, h * 0.35, 40, w * 0.5, h * 0.5, w * 0.75);
  grad.addColorStop(0, '#171a3a'); grad.addColorStop(1, '#070812');
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(123,108,255,0.07)'; g.lineWidth = 1;
  for (let x = 0; x <= w; x += TS) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, h); g.stroke(); }
  for (let y = 0; y <= h; y += TS) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(w, y + 0.5); g.stroke(); }
  return bgCanvas;
}

const fx = effects();
const squash = squasher();

export default {
  scale: S,
  pixelated: false,
  tiles,
  ballLift: 9,
  fonts: ['700 40px Orbitron', '400 20px Orbitron'],

  drawBackground(ctx, w, h, dy) { ctx.drawImage(background(w, h), 0, dy); },

  drawBall(ctx, bx, by, trail) {
    ctx.lineCap = 'round';
    for (let i = 1; i < trail.length; i++) {
      const a = i / trail.length;
      ctx.strokeStyle = `rgba(99,243,255,${(a * 0.5).toFixed(3)})`;
      ctx.lineWidth = 2 + a * 10;
      ctx.beginPath(); ctx.moveTo(trail[i - 1][0], trail[i - 1][1]); ctx.lineTo(trail[i][0], trail[i][1]); ctx.stroke();
    }
    const [sx, sy] = squash.get();
    ctx.save();
    ctx.translate(bx, by + 9 * (1 - sy));
    ctx.scale(sx, sy);
    ctx.shadowColor = C.ball; ctx.shadowBlur = 22;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  },

  onEvents(ev, x, y) {
    if (ev.includes('bounce')) { squash.hit(); fx.ring(x, y + 9, ev.includes('jump') ? C.jump : C.ball, 16); }
    if (ev.includes('break')) fx.burst(x, y + TS / 2, C.crack, 14, 260, 7);
    if (ev.includes('bomb')) fx.burst(x, y, C.bomb, 24, 380, 8);
  },
  drawFx(ctx) { ctx.save(); ctx.shadowBlur = 8; ctx.shadowColor = '#fff'; fx.draw(ctx, 900); ctx.restore(); },

  drawCard(ctx, dy, info, w, h) {
    ctx.drawImage(background(w, h), 0, dy);
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = `400 26px ${FONT}`;
    ctx.fillText('S T A G E', w / 2, dy + h * 0.36);
    ctx.save();
    ctx.shadowColor = C.ball; ctx.shadowBlur = 30;
    ctx.fillStyle = '#fff';
    ctx.font = `700 150px ${FONT}`;
    ctx.fillText(String(info.stage).padStart(2, '0'), w / 2, dy + h * 0.6);
    ctx.restore();
    ctx.font = `400 28px ${FONT}`;
    ctx.fillStyle = C.ball;
    ctx.fillText('BOUND ' + info.lives, w / 2 - 150, dy + h * 0.78);
    ctx.fillStyle = C.arrow;
    ctx.fillText('SCORE ' + info.score, w / 2 + 150, dy + h * 0.78);
    ctx.textAlign = 'start';
  },

  drawPause(ctx, w, h) {
    ctx.fillStyle = 'rgba(7,8,18,0.7)'; ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.shadowColor = C.ball; ctx.shadowBlur = 24;
    ctx.fillStyle = '#fff'; ctx.font = `700 64px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED', w / 2, h / 2);
    ctx.restore();
  },
};
