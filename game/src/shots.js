// shots.js — ?shot=start|play|end&seed=1 的三种确定性摆拍状态。
// 不依赖真人操作：直接把世界摆成固定画面，同一颗种子永远同一张图。

import { TOTAL_LAPS } from './config.js';

function placeAt(world, v, fraction, lap, lateral) {
  const track = world.track;
  const idx = Math.floor(fraction * track.count) % track.count;
  const p = track.pts[idx];
  const t = track.tan[idx];
  v.trackIndex = idx;
  v.x = p[0] + -t[1] * lateral;
  v.y = p[1] + t[0] * lateral;
  v.angle = Math.atan2(t[1], t[0]);
  v.lap = lap;
  v.prevS = track.cum[idx];
  v.checkpoints = [true, true, true];
  v.lapStart = 0;
}

// 标题屏：选中间那辆车。
export function shotStart(world) {
  world.state = 'title';
  world.selectedBike = 1;
  world.time = 3.0;
}

// 进行中：LAP 2/3、速度 128 km/h、名次 3/8，S 弯漂移的热闹场面。
export function shotPlay(world) {
  const track = world.track;
  world.state = 'race';
  world.time = 12.5;
  world.raceTime = 75.34;
  const p = world.player;
  // S 弯大约在弧长 55% 处
  placeAt(world, p, 0.55, 2, -8);
  p.speed = 128 / 0.55; // 128 km/h
  p.drifting = true;
  p.driftTime = 1.1;
  p.boost = 0.72;
  p.score = 145;
  p.lapStart = 52.1;
  p.bestLap = 48.21;
  // 胎痕：沿身后弯道摆一串
  for (let k = 1; k <= 26; k++) {
    const idx = (p.trackIndex - k * 2 + track.count) % track.count;
    const pt = track.pts[idx];
    const t = track.tan[idx];
    world.skidMarks.push({
      x: pt[0] + -t[1] * -8,
      y: pt[1] + t[0] * -8,
      angle: Math.atan2(t[1], t[0]),
      life: 4.5,
    });
  }
  // 烟雾
  for (let k = 0; k < 10; k++) {
    world.particles.push({
      x: p.x - Math.cos(p.angle) * (20 + k * 6) + (k % 3 - 1) * 12,
      y: p.y - Math.sin(p.angle) * (20 + k * 6) + (k % 2) * 14 - 7,
      vx: 0, vy: -8, life: 0.6, maxLife: 0.7, size: 8, kind: 'smoke',
    });
  }
  // 7 辆 AI：两辆在前（第 1、2 名），五辆在后缠斗
  const aiFractions = [0.575, 0.562, 0.53, 0.512, 0.49, 0.465, 0.44];
  const aiSpeeds = [265, 260, 249, 241, 236, 228, 221];
  world.vehicles.forEach((v, i) => {
    if (v.isPlayer) return;
    const k = i; // AI 在 vehicles[0..6]
    placeAt(world, v, aiFractions[k], 2, k % 2 === 0 ? 18 : -20);
    v.speed = aiSpeeds[k];
    v.lapStart = 51.4 + k * 0.4;
    v.bestLap = 47.5 + k * 0.8;
    // 名次直接定死：两辆在前、五辆在后，玩家第 3
    v.position = k < 2 ? k + 1 : k + 2;
  });
  p.position = 3;
  world.playerPrevPos = 3;
}

// 冲线：FINISH 大字，第 2 名，总时间与最快单圈。
export function shotEnd(world) {
  world.state = 'finished';
  world.raceOver = true;
  world.time = 20.0;
  world.raceTime = 154.56;
  const p = world.player;
  p.lap = TOTAL_LAPS + 1;
  p.finished = true;
  p.finishTime = 154.56;
  p.bestLap = 48.21;
  p.lapTimes = [52.3, 51.9, 50.36];
  p.score = 320;
  p.speed = 0;
  placeAt(world, p, 0.005, TOTAL_LAPS + 1, 0);
  world.vehicles.forEach((v, i) => {
    if (v.isPlayer) return;
    if (i === 0) {
      // 冠军：比玩家快 2.4 秒
      v.finished = true;
      v.finishTime = 152.1;
      v.bestLap = 47.9;
      v.lapTimes = [51.8, 50.9, 49.4];
      v.position = 1;
      placeAt(world, v, 0.01, TOTAL_LAPS + 1, 22);
    } else {
      v.finished = false;
      v.lap = TOTAL_LAPS;
      v.lapTimes = [53.1, 52.4];
      v.bestLap = 49.2 + i * 0.7;
      v.position = i + 2; // 冠军第 1、玩家第 2，其余从第 3 排起
      placeAt(world, v, 0.92 - i * 0.03, TOTAL_LAPS, i % 2 === 0 ? 20 : -20);
      v.speed = 300 - i * 20;
    }
  });
  p.position = 2;
  world.finishRank = 2;
}

export function applyShot(world, name) {
  if (name === 'start') shotStart(world);
  else if (name === 'play') shotPlay(world);
  else if (name === 'end') shotEnd(world);
}
