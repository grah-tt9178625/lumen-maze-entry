/* LUMEN MAZE — maze-audio.js (v3.3 final sprint)
   Tiny synthesized sound effects via WebAudio. No audio files, so the game
   stays fully offline. Every effect is a short oscillator envelope. */
'use strict';

var MazeAudio = (function () {
  var ctx = null, muted = false;
  function ensure() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(freq, dur, type, vol, slideTo) {
    if (muted || !ensure()) return;
    var t = ctx.currentTime, osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol || 0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  return {
    step: function () { tone(220, 0.05, 'triangle', 0.05); },
    bump: function () { tone(90, 0.09, 'square', 0.08, 60); },
    gem: function () { tone(880, 0.12, 'sine', 0.12, 1320); setTimeout(function () { tone(1320, 0.14, 'sine', 0.1, 1760); }, 60); setTimeout(function () { tone(2093, 0.1, 'sine', 0.06); }, 130); },
    key: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { setTimeout(function () { tone(f, 0.16, 'triangle', 0.12); }, i * 80); }); },
    trap: function () { tone(160, 0.22, 'sawtooth', 0.14, 55); },
    teleport: function () { tone(300, 0.28, 'sine', 0.12, 1400); },
    hurt: function () { tone(200, 0.2, 'square', 0.12, 70); },
    alert: function () { tone(740, 0.09, 'square', 0.07, 988); },
    unlock: function () { tone(660, 0.15, 'triangle', 0.12, 990); },
    /* Flare: a bright whoosh up, a crystalline ping, then a soft freeze
       shimmer as the sentries lock in place. */
    flare: function () {
      tone(240, 0.30, 'sine', 0.14, 1800);
      setTimeout(function () { tone(1568, 0.20, 'triangle', 0.12); }, 90);
      setTimeout(function () { tone(2093, 0.34, 'sine', 0.07, 1175); }, 170);
    },
    win: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { setTimeout(function () { tone(f, 0.3, 'triangle', 0.13); }, i * 110); }); },
    lose: function () { [392, 330, 262, 196].forEach(function (f, i) { setTimeout(function () { tone(f, 0.28, 'sawtooth', 0.09); }, i * 140); }); },
    toggleMute: function () { muted = !muted; return muted; },
    isMuted: function () { return muted; }
  };
})();
