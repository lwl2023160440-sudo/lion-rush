// input.js — 键盘 + 鼠标/触摸输入。方向键/WASD 转向与油门刹车，空格漂移，
// P 暂停，M 静音，R 重开。屏幕上的油门/刹车按钮由 main.js 用 pointer 命中检测。

export function createInput(canvas) {
  const keys = new Set();
  const pointer = { x: 0, y: 0, down: false };
  const pressed = new Set(); // 本帧新按下的键（供菜单确认用）

  const keyMap = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    Space: 'drift',
    KeyP: 'pause',
    KeyM: 'mute',
    KeyR: 'restart',
    Enter: 'confirm',
  };

  function onKeyDown(e) {
    const action = keyMap[e.code];
    if (!action) return;
    if (['up', 'down', 'left', 'right', 'drift'].includes(action)) e.preventDefault();
    if (!keys.has(action)) pressed.add(action);
    keys.add(action);
  }
  function onKeyUp(e) {
    const action = keyMap[e.code];
    if (action) keys.delete(action);
  }
  function updatePointer(e) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = (e.clientX - rect.left) * (canvas.width / rect.width);
    pointer.y = (e.clientY - rect.top) * (canvas.height / rect.height);
  }
  function onPointerDown(e) {
    updatePointer(e);
    pointer.down = true;
  }
  function onPointerMove(e) {
    if (pointer.down) updatePointer(e);
    else updatePointer(e);
  }
  function onPointerUp() {
    pointer.down = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);

  return {
    isDown(action) { return keys.has(action); },
    // 消费一次“新按下”：菜单里按任意键开始就靠它。
    wasPressed(action) {
      if (pressed.has(action)) { pressed.delete(action); return true; }
      return false;
    },
    anyPressed() {
      if (pressed.size === 0) return false;
      pressed.clear();
      return true;
    },
    pointer,
    endFrame() { pressed.clear(); },
  };
}
