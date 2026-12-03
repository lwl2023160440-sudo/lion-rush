// main.js — 主循环与状态机：标题（选车）→ 3-2-1 倒数 → 竞速 → 冲线结算。
// 支持 ?shot=start|play|end&seed=1 摆拍模式：摆拍时冻结模拟，只渲染固定画面。

import { VIEW_W, VIEW_H, PLAYER_BIKES } from './config.js';
import { createWorld, resetRace, updateWorld } from './world.js';
import { render, touchButtonAt } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || '1') || 1;
const shot = params.get('shot');

const input = createInput(canvas);
const audio = createAudio();
const world = createWorld(seed, 0);
world.audio = audio;
// 调试句柄：自动化玩测读取用，不影响游戏本身。
window.__game = world;

let shotMode = false;
if (shot) {
  applyShot(world, shot);
  shotMode = true;
  // 摆拍：先同步画一帧，保证无头截图立刻有画面。
  render(ctx, world, input);
}

function titleCardAt(x, y) {
  const cardW = 240;
  const gap = 30;
  const total = cardW * 3 + gap * 2;
  const x0 = (VIEW_W - total) / 2;
  if (y < 310 || y > 460) return -1;
  for (let i = 0; i < 3; i++) {
    const cx = x0 + i * (cardW + gap);
    if (x >= cx && x <= cx + cardW) return i;
  }
  return -1;
}

let pointerHandled = false;

function updateTouchButtons() {
  input.touchGas = false;
  input.touchBrake = false;
  if (input.pointer.down && world.state === 'race') {
    const b = touchButtonAt(input.pointer.x, input.pointer.y);
    if (b === 'gas') input.touchGas = true;
    if (b === 'brake') input.touchBrake = true;
  }
}

let last = performance.now();

function frame(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now;

  if (!shotMode) {
    // 全局键
    if (input.wasPressed('mute')) audio.setMuted(!audio.isMuted());
    if (input.wasPressed('restart') && world.state !== 'title') {
      resetRace(world, world.selectedBike);
    }

    if (world.state === 'title') {
      world.time += dt;
      if (input.wasPressed('left')) {
        world.selectedBike = (world.selectedBike + PLAYER_BIKES.length - 1) % PLAYER_BIKES.length;
      }
      if (input.wasPressed('right')) {
        world.selectedBike = (world.selectedBike + 1) % PLAYER_BIKES.length;
      }
      if (input.pointer.down && !pointerHandled) {
        pointerHandled = true;
        audio.unlock();
        const card = titleCardAt(input.pointer.x, input.pointer.y);
        if (card >= 0) world.selectedBike = card;
        else {
          resetRace(world, world.selectedBike);
          audio.unlock();
        }
      }
      if (!input.pointer.down) pointerHandled = false;
      if (input.anyPressed()) {
        resetRace(world, world.selectedBike);
        audio.unlock();
      }
    } else if (world.state === 'race') {
      audio.unlock();
      updateTouchButtons();
      if (input.wasPressed('pause')) {
        world.state = 'paused';
        audio.updateEngine(0, false, false);
      } else {
        updateWorld(world, input, dt, audio);
      }
    } else if (world.state === 'paused') {
      if (input.wasPressed('pause')) world.state = 'race';
    } else if (world.state === 'finished') {
      world.time += dt;
      if (input.wasPressed('restart') || input.anyPressed()) {
        world.state = 'title';
        world.time = 0;
      }
      if (input.pointer.down && !pointerHandled) {
        pointerHandled = true;
        world.state = 'title';
        world.time = 0;
      }
      if (!input.pointer.down) pointerHandled = false;
    } else if (world.state === 'countdown') {
      updateWorld(world, input, dt, audio);
    }

    input.endFrame();
  }

  render(ctx, world, input);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
