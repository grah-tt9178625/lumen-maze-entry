/*
 * LUMEN MAZE — maze-audio.js
 * Procedural WebAudio sounds. No audio files, no dependencies.
 * The context is created lazily on the first user gesture so the
 * game also runs silently in headless / autoplay-blocked contexts.
 */
(function (global) {
  'use strict';

  var ctx = null;
  var master = null;
  var muted = false;
  var ambienceNodes = null;

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
      return true;
    } catch (e) {
      return false;
    }
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!ensureContext() || muted) return;
    var t0 = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain); gain.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  function noiseBurst(dur, vol, filterFreq, delay) {
    if (!ensureContext() || muted) return;
    var t0 = ctx.currentTime + (delay || 0);
    var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource(); src.buffer = buffer;
    var filter = ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = filterFreq || 1800; filter.Q.value = 0.8;
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(vol || 0.15, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter); filter.connect(gain); gain.connect(master);
    src.start(t0);
  }

  /* A soft two-oscillator pad that sits under the game, per-biome root. */
  function startAmbience(rootFreq) {
    if (!ensureContext() || muted) return;
    stopAmbience();
    var gain = ctx.createGain();
    gain.gain.value = 0.035;
    gain.connect(master);
    var o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = rootFreq || 110;
    var o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = (rootFreq || 110) * 1.5;
    var lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    var lfoGain = ctx.createGain(); lfoGain.gain.value = 0.015;
    lfo.connect(lfoGain); lfoGain.connect(gain.gain);
    o1.connect(gain); o2.connect(gain);
    o1.start(); o2.start(); lfo.start();
    ambienceNodes = { gain: gain, nodes: [o1, o2, lfo] };
  }

  function stopAmbience() {
    if (!ambienceNodes) return;
    ambienceNodes.nodes.forEach(function (n) { try { n.stop(); } catch (e) { /* already stopped */ } });
    try { ambienceNodes.gain.disconnect(); } catch (e) { /* noop */ }
    ambienceNodes = null;
  }

  var sounds = {
    step: function () { tone(180 + Math.random() * 40, 0.05, 'triangle', 0.05, 120); },
    bump: function () { tone(90, 0.08, 'square', 0.06, 60); },
    gem: function (big) {
      if (big) { tone(880, 0.14, 'sine', 0.18); tone(1318, 0.2, 'sine', 0.16, null, 0.06); tone(1760, 0.26, 'sine', 0.12, null, 0.12); }
      else { tone(1046, 0.12, 'sine', 0.15); tone(1568, 0.16, 'sine', 0.11, null, 0.05); }
    },
    key: function () {
      tone(659, 0.16, 'triangle', 0.2); tone(880, 0.18, 'triangle', 0.2, null, 0.09);
      tone(1318, 0.3, 'sine', 0.18, null, 0.18);
    },
    portalOpen: function () { tone(392, 0.5, 'sine', 0.14, 784); noiseBurst(0.4, 0.05, 2400); },
    trap: function () { noiseBurst(0.12, 0.2, 3200); tone(140, 0.16, 'sawtooth', 0.14, 70); },
    hurt: function () { tone(220, 0.22, 'sawtooth', 0.18, 80); noiseBurst(0.15, 0.1, 900); },
    alert: function () { tone(988, 0.09, 'square', 0.1); tone(988, 0.09, 'square', 0.1, null, 0.13); },
    flare: function () { noiseBurst(0.45, 0.16, 1200); tone(523, 0.4, 'sine', 0.12, 1046); },
    freeze: function () { tone(1568, 0.3, 'sine', 0.1, 2093); noiseBurst(0.25, 0.05, 5000); },
    teleport: function () { tone(440, 0.3, 'sine', 0.14, 1320); tone(1320, 0.25, 'sine', 0.08, 440, 0.12); },
    click: function () { tone(660, 0.05, 'triangle', 0.08); },
    win: function () {
      [523, 659, 784, 1046, 1318].forEach(function (f, i) { tone(f, 0.32, 'triangle', 0.16, null, i * 0.11); });
      tone(1568, 0.5, 'sine', 0.12, null, 0.6);
    },
    lose: function () { [392, 330, 262, 196].forEach(function (f, i) { tone(f, 0.3, 'triangle', 0.14, null, i * 0.14); }); }
  };

  function play(name, arg) {
    if (muted) return;
    var fn = sounds[name];
    if (fn) { try { fn(arg); } catch (e) { /* audio must never break the game */ } }
  }

  function setMuted(value) {
    muted = !!value;
    if (master) master.gain.value = muted ? 0 : 0.5;
    if (muted) stopAmbience();
    return muted;
  }

  function toggleMuted() { return setMuted(!muted); }
  function isMuted() { return muted; }

  global.MazeAudio = {
    play: play,
    setMuted: setMuted,
    toggleMuted: toggleMuted,
    isMuted: isMuted,
    startAmbience: startAmbience,
    stopAmbience: stopAmbience,
    unlock: ensureContext
  };
})(typeof window !== 'undefined' ? window : globalThis);
