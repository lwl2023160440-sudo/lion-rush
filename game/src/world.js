// world.js — 游戏状态与模拟：8 辆车（1 玩家 + 7 AI）的街机物理、漂移与加速、
// 圈数与名次、橡皮筋 AI、道具（粽子/彩球/水洼）、撞墙火花、胎痕与烟雾粒子。

import { TOTAL_LAPS, KMH_PER_PX, PLAYER_BIKES, AI_RIDERS } from './config.js';
import { buildTrack, nearestIndex, lateralOffset, curvatureAhead } from './track.js';
import { clamp, angleDiff, mulberry32, range } from './random.js';

const CHECKPOINTS = [0.25, 0.5, 0.75];

function makeVehicle(track, bike, isPlayer, gridSlot) {
  // 发车格：起点线后方两排交错排布。
  const back = 46 + Math.floor(gridSlot / 2) * 52;
  const side = gridSlot % 2 === 0 ? -26 : 26;
  const idx = (track.startIndex - Math.round(back / (track.length / track.count)) + track.count) % track.count;
  const p = track.pts[idx];
  const t = track.tan[idx];
  return {
    name: bike.name,
    color: bike.color,
    trim: bike.trim,
    topSpeed: bike.topSpeed,
    accel: bike.accel,
    grip: bike.grip,
    turn: bike.turn,
    isPlayer,
    x: p[0] + -t[1] * side,
    y: p[1] + t[0] * side,
    angle: track.startAngle,
    speed: 0,
    trackIndex: idx,
    lap: 1,
    raceDist: -back,
    checkpoints: [false, false, false],
    finished: false,
    finishTime: 0,
    bestLap: 0,
    lapStart: 0,
    lapTimes: [],
    position: gridSlot + 1,
    drifting: false,
    driftTime: 0,
    boost: 0,
    boostTimer: 0,
    offTrack: false,
    sparks: 0,
    score: 0,
    steerVisual: 0,
    wobble: Math.random() * Math.PI * 2,
  };
}

export function createWorld(seed = 1, playerBikeIndex = 0) {
  const rng = mulberry32(seed * 31 + 7);
  const track = buildTrack(seed);
  const vehicles = [];
  const playerBike = PLAYER_BIKES[playerBikeIndex];
  // 玩家第 8 位发车（最后一排），AI 随机打乱发车顺序。
  const aiOrder = AI_RIDERS.map((_, i) => i);
  for (let i = aiOrder.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [aiOrder[i], aiOrder[j]] = [aiOrder[j], aiOrder[i]];
  }
  for (let slot = 0; slot < 7; slot++) {
    vehicles.push(makeVehicle(track, AI_RIDERS[aiOrder[slot]], false, slot));
  }
  vehicles.push(makeVehicle(track, playerBike, true, 7));
  return {
    seed,
    track,
    vehicles,
    player: vehicles[7],
    time: 0,
    raceTime: 0,
    state: 'title', // title | countdown | race | paused | finished
    countdown: 0,
    countdownStep: 3,
    selectedBike: playerBikeIndex,
    skidMarks: [],
    particles: [],
    popups: [], // 漂移加分 / 撞彩球的飘字
    playerPrevPos: 8,
    raceOver: false,
    finishRank: 0,
    message: '',
    messageTimer: 0,
  };
}

export function resetRace(world, bikeIndex) {
  const fresh = createWorld(world.seed, bikeIndex);
  Object.assign(world, fresh);
  world.state = 'countdown';
  world.countdown = 3.2;
  world.countdownStep = 4;
}

function raceDistanceOf(v, track) {
  return (v.lap - 1) * track.length + track.cum[v.trackIndex];
}

function updatePositions(world) {
  const sorted = [...world.vehicles].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return raceDistanceOf(b, world.track) - raceDistanceOf(a, world.track);
  });
  sorted.forEach((v, i) => { v.position = i + 1; });
}

function stepVehicle(world, v, dt, steer, throttle, brake, wantDrift) {
  const track = world.track;
  const top = v.topSpeed * (v.boostTimer > 0 ? 1.16 : 1);
  const speedRatio = clamp(v.speed / v.topSpeed, 0, 1.3);

  // 漂移：空格 + 转向 + 有速度。漂移时转向更灵、抓地下降、攒加速条。
  const canDrift = v.speed > 140 && Math.abs(steer) > 0.25;
  v.drifting = wantDrift && canDrift;
  if (v.drifting) {
    v.driftTime += dt;
    v.boost = clamp(v.boost + dt * 0.55, 0, 1);
  } else if (v.driftTime > 0.35 && v.boost > 0.25) {
    // 松开漂移：小喷。漂得越久喷得越久。
    v.boostTimer = 0.5 + v.boost * 0.9;
    v.driftTime = 0;
    v.boost = 0;
  } else {
    v.driftTime = 0;
    v.boost = Math.max(0, v.boost - dt * 0.4);
  }
  if (v.boostTimer > 0) v.boostTimer -= dt;

  // 纵向：油门加速、刹车、自然减速。起步打滑时多给点劲，防止卡住。
  const unstick = v.speed < 60 && throttle ? 1.6 : 1;
  if (throttle) v.speed += v.accel * unstick * (v.boostTimer > 0 ? 1.55 : 1) * dt;
  else v.speed -= v.speed * 0.35 * dt;
  if (brake) v.speed -= 420 * dt;
  if (v.speed > top) v.speed = Math.max(top, v.speed - 340 * dt);
  if (v.speed < -90) v.speed = -90;
  if (Math.abs(v.speed) < 4 && !throttle) v.speed = 0;

  // 弯道磨胎：高速下猛打方向又不漂移，会白白磨掉速度——要么提前刹车，要么漂移过弯。
  if (!v.drifting && Math.abs(steer) > 0.5 && v.speed > 150) {
    v.speed -= 200 * (Math.abs(steer) - 0.5) * 2 * dt * (v.speed / v.topSpeed);
  }

  // 转向：速度越快转向越迟钝；漂移时转向放大、车尾外甩。
  const steerAuthority = clamp(Math.abs(v.speed) / 160, 0.25, 1);
  const turnRate = v.turn * steerAuthority * (v.drifting ? 1.75 : 1) * (v.speed >= 0 ? 1 : -1);
  v.angle += steer * turnRate * dt;
  v.steerVisual = steer;

  // 抓地：漂移时速度方向滞后于车头方向，画出甩尾。
  const slip = v.drifting ? 0.55 : 0.94;
  const vx = Math.cos(v.angle) * v.speed;
  const vy = Math.sin(v.angle) * v.speed;
  const px = Math.cos(v.angle - Math.PI / 2);
  const py = Math.sin(v.angle - Math.PI / 2);
  // 简化甩尾：漂移时给车一个横向速度分量
  let moveX = vx;
  let moveY = vy;
  if (v.drifting) {
    const lat = -steer * v.speed * 0.28;
    moveX += px * lat;
    moveY += py * lat;
  }
  v.x += moveX * dt * (v.drifting ? 0.92 : 1);
  v.y += moveY * dt * (v.drifting ? 0.92 : 1);

  // 赛道约束：最近采样点 + 横向偏移，超出路缘就弹回、减速、冒火花。
  const near = nearestIndex(track, v.x, v.y, v.trackIndex);
  v.trackIndex = near.index;
  const lat = lateralOffset(track, near.index, v.x, v.y);
  const halfW = track.width / 2 - 10;
  v.offTrack = Math.abs(lat) > halfW;
  if (Math.abs(lat) > halfW + 6) {
    const t = track.tan[near.index];
    const nx = -t[1];
    const ny = t[0];
    const push = Math.abs(lat) - (halfW + 6);
    const sign = lat > 0 ? 1 : -1;
    v.x -= nx * sign * push;
    v.y -= ny * sign * push;
    if (Math.abs(v.speed) > 120) {
      v.speed *= 0.68;
      v.sparks = 0.35;
      if (v.isPlayer) world.playerHitWall = true;
    } else {
      v.speed *= 0.85;
    }
  }
  if (v.sparks > 0) v.sparks -= dt;

  // 水洼减速
  for (const p of track.puddles) {
    const d = Math.hypot(v.x - p.x, v.y - p.y);
    if (d < p.r + 10) v.speed *= 1 - 0.55 * dt;
  }

  // 胎痕与烟雾
  if (v.drifting && Math.abs(v.speed) > 120) {
    const bx = v.x - Math.cos(v.angle) * 16;
    const by = v.y - Math.sin(v.angle) * 16;
    world.skidMarks.push({ x: bx, y: by, angle: v.angle, life: 5 });
    if (world.skidMarks.length > 420) world.skidMarks.splice(0, world.skidMarks.length - 420);
    if (Math.random() < 0.6) {
      world.particles.push({
        x: bx + (Math.random() - 0.5) * 14, y: by + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30 - 12,
        life: 0.7, maxLife: 0.7, size: 5 + Math.random() * 7, kind: 'smoke',
      });
    }
  }
  if (v.sparks > 0 && Math.random() < 0.7) {
    world.particles.push({
      x: v.x + (Math.random() - 0.5) * 20, y: v.y + (Math.random() - 0.5) * 20,
      vx: (Math.random() - 0.5) * 160, vy: (Math.random() - 0.5) * 160,
      life: 0.3, maxLife: 0.3, size: 2 + Math.random() * 2, kind: 'spark',
    });
  }
}

// AI：跟随前方采样点，弯道提前刹车，橡皮筋保持缠斗。
function aiControl(world, v, dt) {
  const track = world.track;
  const lookAhead = Math.round(10 + Math.abs(v.speed) * 0.05);
  const targetIdx = (v.trackIndex + lookAhead) % track.count;
  const tp = track.pts[targetIdx];
  let desired = Math.atan2(tp[1] - v.y, tp[0] - v.x);
  // 撞上路缘时先回中线，别顶着墙磨。
  if (v.offTrack) {
    const cp = track.pts[v.trackIndex];
    desired = Math.atan2(cp[1] - v.y, cp[0] - v.x);
  }
  const steer = clamp(angleDiff(desired, v.angle) * 2.2, -1, 1);

  // 弯道限速：前方曲率越大目标速度越低——提前刹车才有奖励。
  const curve = curvatureAhead(track, v.trackIndex, 26);
  let targetSpeed = v.topSpeed * (1 - clamp(curve * 1.15, 0, 0.42));
  // 橡皮筋：落后于玩家就快一点，领先就慢一点，保持缠斗。
  const playerDist = raceDistanceOf(world.player, track);
  const myDist = raceDistanceOf(v, track);
  const gap = playerDist - myDist;
  if (gap > 200) targetSpeed *= 1.12;
  else if (gap < -200) targetSpeed *= 0.92;
  if (v.boostTimer > 0) targetSpeed *= 1.1;

  const throttle = v.speed < targetSpeed;
  const brake = v.speed > targetSpeed + 40;
  const wantDrift = curve > 0.28 && v.speed > 140 && Math.abs(steer) > 0.5;
  stepVehicle(world, v, dt, steer, throttle, brake, wantDrift);
}

function checkLap(world, v) {
  const track = world.track;
  const s = track.cum[v.trackIndex];
  const prevS = v.prevS ?? s;
  // 检查点：按顺序经过 1/4、1/2、3/4 处
  CHECKPOINTS.forEach((f, i) => {
    const t = f * track.length;
    if (prevS < t && s >= t) v.checkpoints[i] = true;
  });
  // 冲线：弧长从尾部跳回头部
  if (prevS > track.length * 0.9 && s < track.length * 0.1) {
    if (v.checkpoints.every(Boolean)) {
      const lapTime = world.raceTime - v.lapStart;
      v.lapTimes.push(lapTime);
      if (v.bestLap === 0 || lapTime < v.bestLap) v.bestLap = lapTime;
      v.lap += 1;
      v.lapStart = world.raceTime;
      v.checkpoints = [false, false, false];
      if (v.lap > TOTAL_LAPS && !v.finished) {
        v.finished = true;
        v.finishTime = world.raceTime;
        if (v.isPlayer) {
          world.raceOver = true;
          world.finishRank = v.position;
        }
      }
    } else {
      // 没过检查点就冲线（极少见）：不算圈
      v.checkpoints = [false, false, false];
    }
  }
  v.prevS = s;
}

function checkItems(world, v) {
  const track = world.track;
  if (!v.isPlayer) return; // 道具只对玩家生效，AI 各凭本事
  for (const z of track.zongzi) {
    if (z.taken) continue;
    if (Math.hypot(v.x - z.x, v.y - z.y) < 34) {
      z.taken = true;
      z.respawn = 8;
      v.boostTimer = Math.max(v.boostTimer, 1.1);
      v.score += 50;
      world.popups.push({ x: v.x, y: v.y - 30, text: '粽子加速 +50', life: 1.2, color: '#7ddc5a' });
      world.audioEvent = 'pickup';
    }
  }
  for (const b of track.balls) {
    if (b.gone || b.flying) continue;
    if (Math.hypot(v.x - b.x, v.y - b.y) < 30) {
      b.flying = true;
      const a = Math.atan2(b.y - v.y, b.x - v.x);
      b.vx = Math.cos(a) * 260;
      b.vy = Math.sin(a) * 260;
      v.score += 10;
      world.popups.push({ x: b.x, y: b.y - 20, text: '+10', life: 0.9, color: '#ffd23e' });
    }
  }
}

export function updateWorld(world, input, dt, audio) {
  world.time += dt;
  if (world.state === 'countdown') {
    world.countdown -= dt;
    const step = Math.ceil(world.countdown);
    if (step !== world.countdownStep && step > 0) {
      world.countdownStep = step;
      if (audio) audio.countBeep(false);
    }
    if (world.countdown <= 0) {
      world.state = 'race';
      world.raceTime = 0;
      for (const v of world.vehicles) v.lapStart = 0;
      if (audio) audio.countBeep(true);
    }
    return;
  }
  if (world.state !== 'race') return;

  world.raceTime += dt;
  const p = world.player;
  const steer = (input.isDown('left') ? -1 : 0) + (input.isDown('right') ? 1 : 0)
    + (input.touchLeft ? -1 : 0) + (input.touchRight ? 1 : 0);
  const throttle = input.isDown('up') || input.touchGas;
  const brake = input.isDown('down') || input.touchBrake;
  const drift = input.isDown('drift');

  stepVehicle(world, p, dt, clamp(steer, -1, 1), throttle, brake, drift);
  for (const v of world.vehicles) {
    if (!v.isPlayer && !v.finished) aiControl(world, v, dt);
    else if (!v.isPlayer && v.finished) {
      // 冲线后的 AI 继续慢速巡航
      stepVehicle(world, v, dt, 0, true, false, false);
      if (v.speed > 130) v.speed = 130;
    }
    checkLap(world, v);
    checkItems(world, v);
  }

  // 车与车之间简单推开
  const vs = world.vehicles;
  for (let i = 0; i < vs.length; i++) {
    for (let j = i + 1; j < vs.length; j++) {
      const a = vs[i], b = vs[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < 34) {
        const push = (34 - d) / 2;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        a.speed *= 0.985; b.speed *= 0.985;
      }
    }
  }

  updatePositions(world);

  // 超车提示音
  if (p.position < world.playerPrevPos) {
    if (audio) audio.overtake();
    world.popups.push({ x: p.x, y: p.y - 34, text: `P${p.position}`, life: 1.0, color: '#ffd23e' });
  }
  world.playerPrevPos = p.position;

  // 漂移加分：漂移满 1 秒给分
  if (p.drifting) {
    p.driftScoreAcc = (p.driftScoreAcc || 0) + dt;
    if (p.driftScoreAcc >= 1) {
      p.driftScoreAcc = 0;
      p.score += 25;
      world.popups.push({ x: p.x, y: p.y - 30, text: '漂移 +25', life: 1.0, color: '#7ddc5a' });
    }
  }

  // 彩球飞行动画
  for (const b of world.track.balls) {
    if (b.flying) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vx *= 0.94; b.vy *= 0.94;
      if (Math.hypot(b.vx, b.vy) < 20) { b.flying = false; b.gone = true; }
    }
  }
  // 粽子重生
  for (const z of world.track.zongzi) {
    if (z.taken) {
      z.respawn -= dt;
      if (z.respawn <= 0) z.taken = false;
    }
  }
  // 粒子与胎痕衰减
  for (const pt of world.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
  }
  world.particles = world.particles.filter((pt) => pt.life > 0);
  for (const m of world.skidMarks) m.life -= dt;
  world.skidMarks = world.skidMarks.filter((m) => m.life > 0);
  for (const pop of world.popups) {
    pop.y -= 26 * dt;
    pop.life -= dt;
  }
  world.popups = world.popups.filter((pop) => pop.life > 0);

  if (world.audioEvent === 'pickup' && audio) {
    audio.pickup();
    world.audioEvent = null;
  }
  if (world.playerHitWall && audio) {
    audio.bump();
    world.playerHitWall = false;
  }

  // 玩家冲线：结算
  if (world.raceOver) {
    world.state = 'finished';
    updatePositions(world);
    world.finishRank = p.position;
    if (audio) audio.gong();
  }

  if (audio) {
    audio.updateEngine(clamp(p.speed / p.topSpeed, 0, 1.2), p.drifting, true);
  }
}

export function kmh(v) {
  return Math.round(Math.abs(v.speed) * KMH_PER_PX);
}

export function formatTime(t) {
  if (!t || !isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}
