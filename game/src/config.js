// config.js — 《醒狮飞驰 · Lion Rush》的全部常量：画布、世界、车辆、圈数。
// 每辆车的参数都不同：极速、加速、抓地、转向各有取舍，开起来手感不一样。

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const WORLD_W = 2600;
export const WORLD_H = 1800;
export const TRACK_WIDTH = 116;
export const TOTAL_LAPS = 3;
export const KMH_PER_PX = 0.55; // px/s 换算成 km/h 的系数
export const COUNTDOWN_SECONDS = 3;

// 三辆可选的玩家座驾：均衡 / 极速 / 操控。
export const PLAYER_BIKES = [
  {
    id: 'lion',
    name: '醒狮号',
    tag: '均衡',
    desc: '起步稳，弯道稳，样样都行',
    color: '#e23b2e',
    trim: '#ffd23e',
    topSpeed: 270,
    accel: 210,
    grip: 1.0,
    turn: 2.55,
  },
  {
    id: 'hare',
    name: '赤兔',
    tag: '极速',
    desc: '直道最快，弯道要提前刹车',
    color: '#f5a623',
    trim: '#7a3b00',
    topSpeed: 300,
    accel: 180,
    grip: 0.92,
    turn: 2.2,
  },
  {
    id: 'cat',
    name: '灵猫',
    tag: '操控',
    desc: '转向最灵，漂移最好攒',
    color: '#2ec4b6',
    trim: '#083b37',
    topSpeed: 252,
    accel: 225,
    grip: 1.14,
    turn: 3.05,
  },
];

// 7 辆 AI 对手：颜色、剪影、参数各不相同，带轻微橡皮筋保持缠斗。
export const AI_RIDERS = [
  { name: '阿强', color: '#2f6df6', trim: '#dfe9ff', topSpeed: 276, accel: 195, grip: 0.98, turn: 2.5 },
  { name: '阿珍', color: '#37b24d', trim: '#e6f9e8', topSpeed: 267, accel: 202, grip: 1.02, turn: 2.6 },
  { name: '阿紫', color: '#8b5cf6', trim: '#efe6ff', topSpeed: 271, accel: 190, grip: 0.96, turn: 2.45 },
  { name: '阿橙', color: '#f97316', trim: '#ffe8d6', topSpeed: 281, accel: 188, grip: 0.94, turn: 2.4 },
  { name: '阿白', color: '#e8e8e8', trim: '#333333', topSpeed: 263, accel: 205, grip: 1.04, turn: 2.65 },
  { name: '阿黑', color: '#222831', trim: '#ffd23e', topSpeed: 287, accel: 184, grip: 0.9, turn: 2.35 },
  { name: '阿粉', color: '#f472b6', trim: '#fff0f7', topSpeed: 269, accel: 198, grip: 1.0, turn: 2.55 },
];

export const AI_NAMES = AI_RIDERS.map((r) => r.name);
