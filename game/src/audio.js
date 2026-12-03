// audio.js — 全合成音效：没有音频文件，全部用 WebAudio 现场合成。
// 引擎轰鸣随速度变调、漂移摩擦声、超车提示音、冲线锣声、倒数哔声。

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let engineFilter = null;
  let noiseNode = null;
  let noiseGain = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (started) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      // 引擎：两个锯齿波 + 低通，音高跟速度走。
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 900;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      engineOsc2.start();
      // 漂移摩擦：循环白噪声 + 带通。
      const len = ctx.sampleRate * 1;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      noiseNode = ctx.createBufferSource();
      noiseNode.buffer = buf;
      noiseNode.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1400;
      bp.Q.value = 0.8;
      noiseGain = ctx.createGain();
      noiseGain.gain.value = 0;
      noiseNode.connect(bp);
      bp.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noiseNode.start();
      started = true;
      return true;
    } catch {
      return false;
    }
  }

  function blip(freq, dur, type, vol, when = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  return {
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
    setMuted(m) {
      muted = m;
      if (engineGain) engineGain.gain.value = 0;
      if (noiseGain) noiseGain.gain.value = 0;
    },
    isMuted() { return muted; },
    // 每帧调用：speedRatio 0..1，drifting 是否漂移中。
    updateEngine(speedRatio, drifting, racing) {
      if (!ctx || muted || !started) return;
      const target = racing ? 0.05 + speedRatio * 0.075 : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      const freq = 55 + speedRatio * 165 + (drifting ? 18 : 0);
      engineOsc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.05);
      engineOsc2.frequency.setTargetAtTime(freq * 1.5 + 3, ctx.currentTime, 0.05);
      engineFilter.frequency.setTargetAtTime(500 + speedRatio * 2400, ctx.currentTime, 0.1);
      noiseGain.gain.setTargetAtTime(drifting ? 0.05 : 0, ctx.currentTime, 0.05);
    },
    countBeep(final) {
      if (!ensure()) return;
      blip(final ? 880 : 440, final ? 0.5 : 0.18, 'sine', 0.25);
    },
    overtake() {
      if (!ensure()) return;
      blip(660, 0.1, 'triangle', 0.16);
      blip(990, 0.14, 'triangle', 0.16, 0.09);
    },
    pickup() {
      if (!ensure()) return;
      blip(523, 0.09, 'sine', 0.2);
      blip(784, 0.12, 'sine', 0.2, 0.07);
    },
    bump() {
      if (!ensure()) return;
      blip(120, 0.12, 'sawtooth', 0.22);
    },
    // 冲线锣声：几个失谐正弦分音叠加，慢慢衰减。
    gong() {
      if (!ensure()) return;
      const base = 196;
      [1, 1.51, 2.09, 2.94].forEach((mult, i) => {
        if (!ctx) return;
        const t = ctx.currentTime;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = base * mult;
        g.gain.setValueAtTime(0.22 / (i + 1), t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 1.6 - i * 0.25);
        o.connect(g);
        g.connect(ctx.destination);
        o.start(t);
        o.stop(t + 1.8);
      });
    },
  };
}
