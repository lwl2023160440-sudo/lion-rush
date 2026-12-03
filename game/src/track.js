// track.js — 岭南骑楼街区窄巷赛道：一条闭合中心线，两个发夹弯、一个 S 弯、
// 一段直道冲刺区。中心线用闭合 Catmull-Rom 样条生成，附带检查点、终点线、
// 路边装饰（骑楼柱廊、摊位、灯笼、艾草门廊、舞狮队）、水洼、粽子道具和彩球。

import { TRACK_WIDTH, WORLD_W, WORLD_H } from './config.js';
import { mulberry32, range, pick } from './random.js';

// 控制点：形状好记的街区环路。底边是直道冲刺区（起点/终点线在底边中段），
// 右侧发夹弯、中部 S 弯、顶部直道、左侧发夹弯。
const CONTROL = [
  [430, 1500], [950, 1500], [1500, 1500], [2050, 1500],
  [2360, 1420], [2480, 1150], [2420, 880],
  [2160, 760], [1960, 900], [1720, 700],
  [1350, 520], [850, 520],
  [480, 600], [320, 860], [330, 1180],
  [380, 1420],
];

const SAMPLES_PER_SEGMENT = 22;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack(seed = 1) {
  const n = CONTROL.length;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s++) {
      pts.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  const count = pts.length;
  // 切线与累计弧长
  const tan = [];
  const cum = [0];
  for (let i = 0; i < count; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % count];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    tan.push([dx / len, dy / len]);
    cum.push(cum[i] + len);
  }
  const length = cum[count];

  // 起点线：底边直道中段（x≈700, y=1500），朝东出发。
  let startIndex = 0;
  let best = Infinity;
  for (let i = 0; i < count; i++) {
    const d = Math.hypot(pts[i][0] - 700, pts[i][1] - 1500);
    if (d < best) { best = d; startIndex = i; }
  }

  // 路边装饰：沿赛道两侧程序化生成，种子固定所以每次都一样。
  const rng = mulberry32(seed * 7919 + 13);
  const decor = [];
  const decorTypes = ['lantern', 'pillar', 'stall', 'plant', 'arch', 'lion'];
  for (let i = 0; i < count; i += 9) {
    const side = i % 18 === 0 ? 1 : -1;
    const lateral = TRACK_WIDTH / 2 + range(rng, 34, 96);
    const nx = -tan[i][1] * side;
    const ny = tan[i][0] * side;
    const x = pts[i][0] + nx * lateral;
    const y = pts[i][1] + ny * lateral;
    if (x < 40 || x > WORLD_W - 40 || y < 40 || y > WORLD_H - 40) continue;
    // 终点线附近留空，留给牌坊拱门和舞狮队
    const s = cum[i];
    if (s < 160 || s > length - 160) continue;
    decor.push({
      x, y,
      type: pick(rng, decorTypes),
      angle: Math.atan2(tan[i][1], tan[i][0]) + (side > 0 ? Math.PI / 2 : -Math.PI / 2),
      scale: range(rng, 0.85, 1.25),
      hue: Math.floor(range(rng, 0, 360)),
    });
  }

  // 水洼（减速）：固定在四个弧长位置，左右交错。
  const puddles = [0.16, 0.38, 0.61, 0.84].map((f, k) => {
    const idx = Math.floor(f * count);
    const lateral = k % 2 === 0 ? -22 : 24;
    return {
      x: pts[idx][0] + -tan[idx][1] * lateral,
      y: pts[idx][1] + tan[idx][0] * lateral,
      r: 30,
    };
  });

  // 粽子道具（加速，端午彩蛋）：五个弧长位置，居中。
  const zongzi = [0.08, 0.3, 0.52, 0.7, 0.93].map((f) => {
    const idx = Math.floor(f * count);
    return { x: pts[idx][0], y: pts[idx][1], taken: false, respawn: 0 };
  });

  // 彩球（可撞开得分）：沿路边放一串，贴近路缘。
  const balls = [];
  [0.05, 0.22, 0.47, 0.66, 0.79, 0.97].forEach((f, k) => {
    const idx = Math.floor(f * count);
    const lateral = k % 2 === 0 ? TRACK_WIDTH / 2 - 14 : -(TRACK_WIDTH / 2 - 14);
    balls.push({
      x: pts[idx][0] + -tan[idx][1] * lateral,
      y: pts[idx][1] + tan[idx][0] * lateral,
      vx: 0, vy: 0, flying: false, gone: false,
      color: ['#ff5a5a', '#ffd23e', '#2ec4b6', '#8b5cf6', '#f97316', '#37b24d'][k],
    });
  });

  return {
    pts, tan, cum, count, length, width: TRACK_WIDTH,
    startIndex, startPoint: pts[startIndex],
    startAngle: Math.atan2(tan[startIndex][1], tan[startIndex][0]),
    decor, puddles, zongzi, balls,
  };
}

// 在上次索引附近找最近的采样点（窗口搜索，O(窗口) 而不是 O(全赛道)）。
export function nearestIndex(track, x, y, lastIndex) {
  const { pts, count } = track;
  const window = 48;
  let bestIdx = lastIndex;
  let bestD = Infinity;
  for (let k = -window; k <= window; k++) {
    const i = (lastIndex + k + count) % count;
    const dx = pts[i][0] - x;
    const dy = pts[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; bestIdx = i; }
  }
  return { index: bestIdx, dist: Math.sqrt(bestD) };
}

// 采样点的横向偏移：正值在前进方向左侧。
export function lateralOffset(track, index, x, y) {
  const p = track.pts[index];
  const t = track.tan[index];
  return (x - p[0]) * -t[1] + (y - p[1]) * t[0];
}

// 某弧长处的弯道曲率（看前方切线夹角）：AI 用来提前刹车。
export function curvatureAhead(track, index, ahead) {
  const a = track.tan[index];
  const b = track.tan[(index + ahead) % track.count];
  return Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1])));
}
