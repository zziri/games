// 스킨들이 함께 쓰는 그림 도구. 게임 규칙과는 관계없다.
// size×size 캔버스에 그려 둔 타일 한 장
export function tile(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  return c;
}

// 둥근 사각형 경로
export function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

// 화살표 모양(오른쪽 기준). d<0이면 좌우를 뒤집는다.
export function arrowPath(g, cx, cy, s, d) {
  g.save();
  g.translate(cx, cy);
  if (d < 0) g.scale(-1, 1);
  g.beginPath();
  g.moveTo(-0.42 * s, -0.12 * s); g.lineTo(0.02 * s, -0.12 * s); g.lineTo(0.02 * s, -0.32 * s);
  g.lineTo(0.42 * s, 0); g.lineTo(0.02 * s, 0.32 * s); g.lineTo(0.02 * s, 0.12 * s);
  g.lineTo(-0.42 * s, 0.12 * s); g.closePath();
  g.restore();
}

// 위로 향한 꺾쇠(점프 블록)
export function chevron(g, cx, cy, w, h) {
  g.beginPath();
  g.moveTo(cx - w / 2, cy + h / 2); g.lineTo(cx, cy - h / 2); g.lineTo(cx + w / 2, cy + h / 2);
}

// 블록이 부서질 때 튀는 조각, 바닥에 닿을 때 퍼지는 고리 같은 짧은 효과
export function effects() {
  let parts = [];
  let last = performance.now();
  return {
    burst(x, y, color, n, speed, size) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = speed * (0.4 + Math.random() * 0.8);
        parts.push({ kind: 'bit', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.6, life: 1, size: size * (0.6 + Math.random() * 0.6), color });
      }
    },
    ring(x, y, color, radius) { parts.push({ kind: 'ring', x, y, life: 1, radius, color }); },
    draw(ctx, gravity) {
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      parts = parts.filter((p) => (p.life -= dt * (p.kind === 'ring' ? 3.2 : 1.6)) > 0);
      for (const p of parts) {
        ctx.globalAlpha = Math.max(0, p.life);
        if (p.kind === 'bit') {
          p.vy += gravity * dt; p.x += p.vx * dt; p.y += p.vy * dt;
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        } else {
          const r = p.radius * (1.6 - p.life * 0.6);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 3 * p.life;
          ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.35, 0, 0, Math.PI * 2); ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    },
  };
}

// 튈 때 잠깐 납작해졌다 돌아오는 정도(1이면 원래 모양)
export function squasher() {
  let t0 = -1e9;
  return {
    hit() { t0 = performance.now(); },
    // [가로 배율, 세로 배율]
    get() {
      const k = (performance.now() - t0) / 140;
      if (k >= 1) return [1, 1];
      const s = Math.sin(k * Math.PI) * 0.28;
      return [1 + s, 1 - s];
    },
  };
}
