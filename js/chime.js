'use strict';
// Short rising chime for a check-in.
window.EC = window.EC || {};

EC.chime = (() => {
  let ctx = null;

  // iOS allows sound only after a touch, and pauses it when the app was in the
  // background. Called on every touch.
  function unlock() {
    try {
      // "playback" also sounds when the iPhone is set to silent.
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
      ctx ||= new AudioContext();
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
    } catch { /* no sound on this device */ }
  }

  function note(freq, at, length) {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'sine'; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.5, at + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at); osc.stop(at + length);
  }

  async function play() {
    navigator.vibrate?.(120); // Safari on the iPhone does not offer this so far
    if (!ctx) return;
    try {
      if (ctx.state !== 'running') await ctx.resume();
      note(880, ctx.currentTime + 0.01, 0.18);
      note(1318.5, ctx.currentTime + 0.12, 0.4);
    } catch { /* the check-in itself is saved and shown */ }
  }

  document.addEventListener('pointerup', unlock);
  document.addEventListener('click', unlock);
  return { play };
})();
