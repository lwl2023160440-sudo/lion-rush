// render.js — 全部画面都用 canvas 程序化绘制，不加载任何外部文件：
// 骑楼街景、红灯笼、霓虹招牌、路面反光、漂移胎痕与烟雾、速度线、
// 8 辆造型各异的摩托、HUD（圈数/速度/名次/小地图同屏）、标题与冲线屏。

import { VIEW_W, VIEW_H, TOTAL_LAPS, PLAYER_BIKES } from './config.js';
import { kmh, formatTime } from './world.js';
import { clamp } from './random.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawLantern(ctx, x, y, scale, glow) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  if (glow) {
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 30);
    g.addColorStop(0, 'rgba(255,120,60,0.5)');
    g.addColorStop(1, 'rgba(255,120,60,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-30, -30, 60, 60);
  }
  ctx.fillStyle = '#c8102e';
  ctx.beginPath();
  ctx.ellipse(0, 0, 13, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(0, 0, 13, 16, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,210,62,0.8)';
  ctx.beginPath();
  ctx.moveTo(-6, -14); ctx.lineTo(-6, 14);
  ctx.moveTo(6, -14); ctx.lineTo(6, 14);
  ctx.stroke();
  ctx.fillStyle = '#ffd23e';
  ctx.fillRect(-4, -20, 8, 4);
  ctx.fillRect(-3, 16, 6, 8);
  ctx.restore();
}

function drawDecor(ctx, d) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.rotate(d.angle);
  ctx.scale(d.scale, d.scale);
  if (d.type === 'lantern') {
    drawLantern(ctx, 0, 0, 1, true);
  } else if (d.type === 'pillar') {
    // 骑楼柱廊：一根柱子 + 拱顶阴影
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(2, 4, 16, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8a6d4b';
    ctx.fillRect(-9, -22, 18, 44);
    ctx.fillStyle = '#a8845c';
    ctx.fillRect(-12, -26, 24, 8);
    ctx.fillStyle = '#c8102e';
    ctx.fillRect(-12, 18, 24, 4);
  } else if (d.type === 'stall') {
    // 市集摊位：条纹顶棚 + 货箱
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(0, 14, 26, 10, 0, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#e23b2e' : '#fff3d6';
      ctx.fillRect(-24 + i * 10, -14, 10, 12);
    }
    ctx.fillStyle = '#7a4a21';
    ctx.fillRect(-22, -2, 44, 16);
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.arc(-10, 6, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#37b24d';
    ctx.beginPath(); ctx.arc(8, 6, 3, 0, Math.PI * 2); ctx.fill();
  } else if (d.type === 'plant') {
    // 艾草门廊：一丛绿叶
    ctx.fillStyle = '#2f7d32';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * 8, Math.sin(a) * 8, 9, 4, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#7ddc5a';
    ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
  } else if (d.type === 'arch') {
    // 小牌坊：两柱一梁
    ctx.fillStyle = '#8a2f2f';
    ctx.fillRect(-20, -18, 7, 36);
    ctx.fillRect(13, -18, 7, 36);
    ctx.fillStyle = '#c8102e';
    ctx.fillRect(-24, -24, 48, 9);
    ctx.fillStyle = '#ffd23e';
    ctx.fillRect(-24, -15, 48, 3);
  } else if (d.type === 'lion') {
    // 舞狮队：一红一金两颗狮头
    ctx.fillStyle = '#e23b2e';
    ctx.beginPath(); ctx.arc(-12, 0, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.arc(12, 0, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-16, -4, 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(-8, -4, 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(8, -4, 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(16, -4, 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawBike(ctx, v, isPlayer) {
  ctx.save();
  ctx.translate(v.x, v.y);
  ctx.rotate(v.angle);
  // 影子
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(2, 4, 20, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  // 漂移时车身微倾
  if (v.drifting) ctx.rotate(v.steerVisual * 0.12);
  const len = isPlayer ? 34 : 30;
  const wid = isPlayer ? 15 : 13;
  // 车身
  ctx.fillStyle = v.color;
  roundRect(ctx, -len / 2, -wid / 2, len, wid, 6);
  ctx.fill();
  // 饰条
  ctx.fillStyle = v.trim;
  ctx.fillRect(-len / 2 + 4, -wid / 2 + 2, len - 8, 3);
  // 车头灯
  ctx.fillStyle = '#fff8d0';
  ctx.beginPath(); ctx.arc(len / 2 - 1, 0, 3.5, 0, Math.PI * 2); ctx.fill();
  // 骑手：头盔 + 肩
  ctx.fillStyle = '#1d2733';
  ctx.beginPath(); ctx.arc(-4, 0, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = v.trim;
  ctx.beginPath(); ctx.arc(-4, 0, 7, Math.PI * 0.9, Math.PI * 1.7); ctx.fill();
  // 醒狮防撞架：玩家车头一对金色小狮耳
  if (isPlayer) {
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.arc(len / 2 - 8, -wid / 2 - 1, 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(len / 2 - 8, wid / 2 + 1, 3, 0, Math.PI * 2); ctx.fill();
  }
  // 漂移加速光晕
  if (v.boostTimer > 0) {
    ctx.fillStyle = 'rgba(255,210,62,0.55)';
    ctx.beginPath();
    ctx.moveTo(-len / 2, -5);
    ctx.lineTo(-len / 2 - 26 - Math.random() * 10, 0);
    ctx.lineTo(-len / 2, 5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // 名字牌（玩家上方）
  if (isPlayer) {
    ctx.save();
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const w = ctx.measureText('YOU').width + 12;
    roundRect(ctx, v.x - w / 2, v.y - 34, w, 16, 8);
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.fillText('YOU', v.x, v.y - 22);
    ctx.restore();
  }
}

function drawTrack(ctx, world, cam) {
  const track = world.track;
  const { pts, count } = track;
  // 路面
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const p = pts[i];
    if (i === 0) ctx.moveTo(p[0], p[1]);
    else ctx.lineTo(p[0], p[1]);
  }
  ctx.closePath();
  ctx.strokeStyle = '#3a3f4a';
  ctx.lineWidth = track.width;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // 路面反光：内侧浅色带
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const p = pts[i];
    if (i === 0) ctx.moveTo(p[0], p[1]);
    else ctx.lineTo(p[0], p[1]);
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = track.width - 26;
  ctx.stroke();
  // 路缘线
  ctx.strokeStyle = '#e8e2d0';
  ctx.lineWidth = 3;
  for (const side of [1, -1]) {
    ctx.beginPath();
    for (let i = 0; i <= count; i++) {
      const idx = i % count;
      const p = pts[idx];
      const t = track.tan[idx];
      const x = p[0] + -t[1] * side * (track.width / 2 - 4);
      const y = p[1] + t[0] * side * (track.width / 2 - 4);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // 中央虚线
  ctx.strokeStyle = 'rgba(255,210,62,0.75)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 30]);
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const p = pts[i];
    if (i === 0) ctx.moveTo(p[0], p[1]);
    else ctx.lineTo(p[0], p[1]);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);

  // 刹车点提示线：发夹弯前画黄色减速带
  for (const f of [0.24, 0.62]) {
    const idx = Math.floor(f * count);
    const p = pts[idx];
    const t = track.tan[idx];
    ctx.save();
    ctx.translate(p[0], p[1]);
    ctx.rotate(Math.atan2(t[1], t[0]));
    ctx.fillStyle = 'rgba(255,210,62,0.85)';
    for (let k = -2; k <= 2; k++) {
      ctx.fillRect(k * 12 - 4, -track.width / 2 + 6, 8, 10);
      ctx.fillRect(k * 12 - 4, track.width / 2 - 16, 8, 10);
    }
    ctx.restore();
  }

  // 终点线：黑白格 + 牌坊拱门 + 红灯笼
  const sp = track.startPoint;
  const sa = track.startAngle;
  ctx.save();
  ctx.translate(sp[0], sp[1]);
  ctx.rotate(sa);
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 8; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f5f5f5' : '#111111';
      ctx.fillRect(-8 + r * 8, -track.width / 2 + c * (track.width / 8), 8, track.width / 8);
    }
  }
  ctx.restore();
  // 牌坊拱门（横跨赛道）
  ctx.save();
  ctx.translate(sp[0], sp[1]);
  ctx.rotate(sa);
  ctx.fillStyle = '#8a2f2f';
  ctx.fillRect(-6, -track.width / 2 - 26, 12, 30);
  ctx.fillRect(-6, track.width / 2 - 4, 12, 30);
  ctx.fillStyle = '#c8102e';
  ctx.fillRect(-10, -track.width / 2 - 40, 20, 16);
  ctx.fillRect(-10, track.width / 2 - 40 + track.width + 14, 20, 16);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('醒狮飞驰', 0, -track.width / 2 - 46);
  ctx.restore();
  drawLantern(ctx, sp[0] + Math.cos(sa + Math.PI / 2) * (track.width / 2 + 34), sp[1] + Math.sin(sa + Math.PI / 2) * (track.width / 2 + 34), 1.2, true);
  drawLantern(ctx, sp[0] - Math.cos(sa + Math.PI / 2) * (track.width / 2 + 34), sp[1] - Math.sin(sa + Math.PI / 2) * (track.width / 2 + 34), 1.2, true);

  // 水洼
  for (const pud of track.puddles) {
    ctx.fillStyle = 'rgba(90,160,220,0.55)';
    ctx.beginPath();
    ctx.ellipse(pud.x, pud.y, pud.r, pud.r * 0.6, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(pud.x, pud.y, pud.r * 0.6, pud.r * 0.35, 0.3, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 粽子道具
  for (const z of track.zongzi) {
    if (z.taken) continue;
    const bob = Math.sin(world.time * 3 + z.x) * 3;
    ctx.save();
    ctx.translate(z.x, z.y + bob);
    ctx.fillStyle = 'rgba(255,210,62,0.35)';
    ctx.beginPath(); ctx.arc(0, 0, 20, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2f7d32';
    ctx.beginPath();
    ctx.moveTo(0, -12); ctx.lineTo(11, 8); ctx.lineTo(-11, 8);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#c8a24a';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(0, 8); ctx.stroke();
    ctx.restore();
  }

  // 彩球
  for (const b of track.balls) {
    if (b.gone) continue;
    ctx.fillStyle = b.color;
    ctx.beginPath(); ctx.arc(b.x, b.y, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.arc(b.x - 3, b.y - 4, 3.5, 0, Math.PI * 2); ctx.fill();
  }

  // 路边装饰
  for (const d of track.decor) drawDecor(ctx, d);
}

function drawMinimap(ctx, world) {
  const track = world.track;
  const boxW = 208;
  const boxH = 142;
  const x0 = VIEW_W - boxW - 16;
  const y0 = VIEW_H - boxH - 16;
  ctx.save();
  ctx.fillStyle = 'rgba(10,12,18,0.72)';
  roundRect(ctx, x0, y0, boxW, boxH, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  const sx = (boxW - 24) / 2600;
  const sy = (boxH - 24) / 1800;
  const s = Math.min(sx, sy);
  const ox = x0 + (boxW - 2600 * s) / 2;
  const oy = y0 + (boxH - 1800 * s) / 2;
  ctx.strokeStyle = '#8a93a6';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  track.pts.forEach((p, i) => {
    const x = ox + p[0] * s;
    const y = oy + p[1] * s;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.stroke();
  for (const v of world.vehicles) {
    ctx.fillStyle = v.isPlayer ? '#ffd23e' : v.color;
    ctx.beginPath();
    ctx.arc(ox + v.x * s, oy + v.y * s, v.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (v.isPlayer) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '10px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('MAP', x0 + 8, y0 + 13);
  ctx.restore();
}

function drawHUD(ctx, world) {
  const p = world.player;
  const lap = Math.min(p.lap, TOTAL_LAPS);
  // 顶部中央：大号圈数
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(10,12,18,0.72)';
  roundRect(ctx, VIEW_W / 2 - 92, 12, 184, 56, 12);
  ctx.fill();
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(`LAP ${lap}/${TOTAL_LAPS}`, VIEW_W / 2, 50);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '12px sans-serif';
  ctx.fillText(`SCORE ${p.score}`, VIEW_W / 2, 64);
  ctx.restore();

  // 左上角：名次
  ctx.save();
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(10,12,18,0.72)';
  roundRect(ctx, 16, 12, 128, 64, 12);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('POS', 30, 34);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(`${p.position}`, 30, 66);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('/8', 72, 66);
  ctx.restore();

  // 右上角：速度 + 计时
  ctx.save();
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(10,12,18,0.72)';
  roundRect(ctx, VIEW_W - 176, 12, 160, 84, 12);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText(`${kmh(p)}`, VIEW_W - 66, 52);
  ctx.font = 'bold 16px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText('km/h', VIEW_W - 28, 52);
  ctx.fillStyle = p.drifting ? '#7ddc5a' : 'rgba(255,255,255,0.75)';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(p.drifting ? 'DRIFT!' : formatTime(world.raceTime), VIEW_W - 28, 76);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '12px sans-serif';
  ctx.fillText(`BEST ${formatTime(p.bestLap)}`, VIEW_W - 28, 92 - 0);
  ctx.restore();

  // 漂移加速条
  if (p.boost > 0.05 || p.boostTimer > 0) {
    const w = 160;
    const x = VIEW_W / 2 - w / 2;
    const y = 78;
    ctx.fillStyle = 'rgba(10,12,18,0.72)';
    roundRect(ctx, x - 4, y - 4, w + 8, 16, 8);
    ctx.fill();
    ctx.fillStyle = p.boostTimer > 0 ? '#ffd23e' : '#7ddc5a';
    const frac = p.boostTimer > 0 ? 1 : p.boost;
    roundRect(ctx, x, y, w * clamp(frac, 0, 1), 8, 4);
    ctx.fill();
  }

  drawMinimap(ctx, world);
}

function drawTouchButtons(ctx, input) {
  // 屏幕油门/刹车按钮（鼠标可点）：放左下角，避开右下角的小地图。
  const buttons = [
    { id: 'gas', label: '油门 ▲', x: 16, y: VIEW_H - 92, w: 84, h: 76 },
    { id: 'brake', label: '刹车 ▼', x: 110, y: VIEW_H - 92, w: 84, h: 76 },
  ];
  for (const b of buttons) {
    const active = input.pointer.down
      && input.pointer.x >= b.x && input.pointer.x <= b.x + b.w
      && input.pointer.y >= b.y && input.pointer.y <= b.y + b.h;
    ctx.fillStyle = active ? 'rgba(255,210,62,0.85)' : 'rgba(10,12,18,0.6)';
    roundRect(ctx, b.x, b.y, b.w, b.h, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = active ? '#111' : '#fff';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 5);
  }
  return buttons;
}

export function touchButtonAt(x, y) {
  if (y >= VIEW_H - 92 && y <= VIEW_H - 16) {
    if (x >= 16 && x <= 100) return 'gas';
    if (x >= 110 && x <= 194) return 'brake';
  }
  return null;
}

function drawSpeedLines(ctx, world) {
  const p = world.player;
  const ratio = clamp(p.speed / p.topSpeed, 0, 1.2);
  if (ratio < 0.72 || world.state !== 'race') return;
  ctx.save();
  ctx.strokeStyle = `rgba(255,255,255,${(ratio - 0.7) * 0.9})`;
  ctx.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + world.time * 0.4;
    const r1 = 300 + ((i * 53) % 120);
    const r2 = r1 + 40 + ratio * 60;
    const cx = VIEW_W / 2;
    const cy = VIEW_H / 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1 * 0.7);
    ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2 * 0.7);
    ctx.stroke();
  }
  ctx.restore();
}

function drawTitle(ctx, world) {
  const bike = PLAYER_BIKES[world.selectedBike];
  ctx.save();
  // 暖色夜市底
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, '#2b1a12');
  g.addColorStop(0.55, '#4a2418');
  g.addColorStop(1, '#1c1210');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // 灯笼串
  for (let i = 0; i < 9; i++) {
    const x = 90 + i * 140;
    const sway = Math.sin(world.time * 1.2 + i) * 6;
    ctx.strokeStyle = 'rgba(255,210,62,0.6)';
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + sway, 52); ctx.stroke();
    drawLantern(ctx, x + sway, 74, 1.1, true);
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 74px sans-serif';
  ctx.fillText('醒狮飞驰', VIEW_W / 2, 190);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('LION RUSH · 岭南骑楼街区竞速', VIEW_W / 2, 232);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '17px sans-serif';
  ctx.fillText('3 圈 · 8 辆车 · 漂移攒加速 · 粽子加速 · 撞彩球得分', VIEW_W / 2, 268);

  // 选车：三张卡片
  const cardW = 240;
  const gap = 30;
  const total = cardW * 3 + gap * 2;
  const x0 = (VIEW_W - total) / 2;
  PLAYER_BIKES.forEach((b, i) => {
    const x = x0 + i * (cardW + gap);
    const y = 310;
    const selected = i === world.selectedBike;
    ctx.fillStyle = selected ? 'rgba(255,210,62,0.22)' : 'rgba(255,255,255,0.07)';
    roundRect(ctx, x, y, cardW, 150, 14);
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffd23e' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = selected ? 3 : 1.5;
    ctx.stroke();
    // 车身小图
    ctx.save();
    ctx.translate(x + cardW / 2, y + 52);
    ctx.fillStyle = b.color;
    roundRect(ctx, -42, -12, 84, 24, 10);
    ctx.fill();
    ctx.fillStyle = b.trim;
    ctx.fillRect(-34, -9, 68, 5);
    ctx.fillStyle = '#fff8d0';
    ctx.beginPath(); ctx.arc(40, 0, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.arc(28, -14, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(28, 14, 4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(`${b.name} · ${b.tag}`, x + cardW / 2, y + 106);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '14px sans-serif';
    ctx.fillText(b.desc, x + cardW / 2, y + 132);
    if (selected) {
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText('▼ 已选', x + cardW / 2, y + 172);
    }
  });

  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px sans-serif';
  const blink = Math.sin(world.time * 4) > -0.2;
  if (blink) ctx.fillText('按 ← → 选车，按任意键开始', VIEW_W / 2, 540);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = '15px sans-serif';
  ctx.fillText('操作：方向键 / WASD 转向油门 · 空格漂移 · P 暂停 · M 静音 · R 重开 · 鼠标点油门/刹车', VIEW_W / 2, 580);
  ctx.fillText('弯道提前刹车有奖励：刹车点有黄色提示线，漂移攒满松开得小喷', VIEW_W / 2, 606);
  ctx.restore();
}

function drawCountdown(ctx, world) {
  const n = Math.ceil(world.countdown);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 130px sans-serif';
  ctx.fillText(n > 0 ? String(n) : 'GO!', VIEW_W / 2, VIEW_H / 2 + 40);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('端午市集 · 骑楼街区 · 3 圈', VIEW_W / 2, VIEW_H / 2 + 90);
  ctx.restore();
}

function drawFinished(ctx, world) {
  const p = world.player;
  ctx.save();
  ctx.fillStyle = 'rgba(10,8,6,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 84px sans-serif';
  ctx.fillText('FINISH!', VIEW_W / 2, 190);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText(`第 ${world.finishRank} 名 / 8`, VIEW_W / 2, 258);
  ctx.font = '26px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText(`总时间 ${formatTime(world.raceTime)}   最快单圈 ${formatTime(p.bestLap)}   得分 ${p.score}`, VIEW_W / 2, 312);
  // 名次表
  const sorted = [...world.vehicles].sort((a, b) => a.position - b.position);
  ctx.font = '19px sans-serif';
  sorted.forEach((v, i) => {
    const y = 360 + i * 30;
    ctx.fillStyle = v.isPlayer ? '#ffd23e' : 'rgba(255,255,255,0.85)';
    const time = v.finished ? formatTime(v.finishTime) : '未完赛';
    ctx.fillText(`${i + 1}. ${v.isPlayer ? '你 · ' + v.name : v.name}    ${time}`, VIEW_W / 2, y);
  });
  const blink = Math.sin(world.time * 4) > -0.2;
  if (blink) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('按 R 或点击重开', VIEW_W / 2, 640);
  }
  ctx.restore();
}

export function render(ctx, world, input) {
  const p = world.player;
  // 地面：暖灰街区底色 + 淡淡砖纹
  ctx.fillStyle = '#241f1c';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  if (world.state === 'title') {
    drawTitle(ctx, world);
    return;
  }

  // 相机：跟随玩家，带一点前视，夹在世界边界内。
  const lookX = Math.cos(p.angle) * 70;
  const lookY = Math.sin(p.angle) * 70;
  const camX = clamp(p.x + lookX - VIEW_W / 2, -80, 2600 - VIEW_W + 80);
  const camY = clamp(p.y + lookY - VIEW_H / 2, -80, 1800 - VIEW_H + 80);

  ctx.save();
  ctx.translate(-camX, -camY);

  // 地面砖纹（只画视野内的格子）
  ctx.strokeStyle = 'rgba(255,255,255,0.03)';
  ctx.lineWidth = 1;
  const gx0 = Math.max(0, Math.floor(camX / 120) * 120);
  const gy0 = Math.max(0, Math.floor(camY / 120) * 120);
  for (let x = gx0; x < camX + VIEW_W + 120 && x <= 2600; x += 120) {
    ctx.beginPath(); ctx.moveTo(x, Math.max(0, camY - 40)); ctx.lineTo(x, Math.min(1800, camY + VIEW_H + 40)); ctx.stroke();
  }
  for (let y = gy0; y < camY + VIEW_H + 120 && y <= 1800; y += 120) {
    ctx.beginPath(); ctx.moveTo(Math.max(0, camX - 40), y); ctx.lineTo(Math.min(2600, camX + VIEW_W + 40), y); ctx.stroke();
  }

  drawTrack(ctx, world, { x: camX, y: camY });

  // 胎痕
  for (const m of world.skidMarks) {
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(m.angle);
    ctx.fillStyle = `rgba(15,15,15,${clamp(m.life / 5, 0, 1) * 0.5})`;
    ctx.fillRect(-14, -7, 28, 4);
    ctx.fillRect(-14, 3, 28, 4);
    ctx.restore();
  }

  // 粒子
  for (const pt of world.particles) {
    const a = clamp(pt.life / pt.maxLife, 0, 1);
    if (pt.kind === 'smoke') {
      ctx.fillStyle = `rgba(220,220,220,${a * 0.45})`;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size * (1.6 - a * 0.6), 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = `rgba(255,190,60,${a})`;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
    }
  }

  // 车辆：按 y 排序画，AI 在前、玩家最后画在最上层
  const ordered = [...world.vehicles].sort((a, b) => a.y - b.y);
  for (const v of ordered) drawBike(ctx, v, v.isPlayer);

  // 飘字
  for (const pop of world.popups) {
    ctx.save();
    ctx.globalAlpha = clamp(pop.life, 0, 1);
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, pop.y);
    ctx.restore();
  }

  ctx.restore();

  // 速度线（屏幕空间）
  drawSpeedLines(ctx, world);

  // HUD：圈数 / 速度 / 名次 / 小地图 必须同屏
  drawHUD(ctx, world);

  // 屏幕按钮
  if (world.state === 'race') drawTouchButtons(ctx, input);

  if (world.state === 'countdown') drawCountdown(ctx, world);
  if (world.state === 'paused') {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 56px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('暂停 PAUSED', VIEW_W / 2, VIEW_H / 2);
    ctx.font = '20px sans-serif';
    ctx.fillText('按 P 继续 · 按 R 重开', VIEW_W / 2, VIEW_H / 2 + 44);
    ctx.restore();
  }
  if (world.state === 'finished') drawFinished(ctx, world);
}
