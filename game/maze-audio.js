// LUMEN MAZE — Procedural Audio & Persistence (audio half).
// Every sound is synthesized with WebAudio oscillators at play time: no
// audio files, no network, and the game stays silent until the first key
// press or click satisfies the browser autoplay policy. M toggles mute.

(function (global) {
  'use strict';

  var ctx = null;
  var master = null;
  var enabled = true;
  var lastStepAt = 0;

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    return ctx;
  }

  // One enveloped oscillator note. `slideTo` bends the pitch for whooshes
  // and chimes; `delay` staggers notes into little arpeggios.
  function tone(freq, duration, options) {
    if (!enabled) return;
    var ac = ensureContext();
    if (!ac) return;
    var opts = options || {};
    var start = ac.currentTime + (opts.delay || 0);
    var osc = ac.createOscillator();
    var gain = ac.createGain();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(freq, start);
    if (opts.slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.slideTo), start + duration);
    }
    var peak = opts.volume || 0.16;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  function noiseBurst(duration, volume, filterFreq) {
    if (!enabled) return;
    var ac = ensureContext();
    if (!ac) return;
    var start = ac.currentTime;
    var length = Math.max(1, Math.floor(ac.sampleRate * duration));
    var buffer = ac.createBuffer(1, length, ac.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }
    var src = ac.createBufferSource();
    src.buffer = buffer;
    var filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq || 1200;
    var gain = ac.createGain();
    gain.gain.setValueAtTime(volume || 0.1, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(start);
  }

  var MazeAudio = {
    unlock: function () {
      ensureContext();
    },

    isEnabled: function () {
      return enabled;
    },

    setEnabled: function (value) {
      enabled = !!value;
      if (enabled) ensureContext();
      return enabled;
    },

    toggle: function () {
      return MazeAudio.setEnabled(!enabled);
    },

    // Soft footfall, throttled so held-key movement does not machine-gun.
    step: function () {
      var now = Date.now();
      if (now - lastStepAt < 70) return;
      lastStepAt = now;
      tone(180 + Math.random() * 40, 0.05, { type: 'triangle', volume: 0.05 });
    },

    bump: function () {
      tone(90, 0.08, { type: 'square', volume: 0.05, slideTo: 60 });
    },

    gem: function (grand) {
      if (grand) {
        tone(880, 0.14, { type: 'sine', volume: 0.16 });
        tone(1318, 0.18, { type: 'sine', volume: 0.14, delay: 0.06 });
        tone(1760, 0.24, { type: 'sine', volume: 0.12, delay: 0.12 });
      } else {
        tone(1174, 0.12, { type: 'sine', volume: 0.14 });
        tone(1568, 0.16, { type: 'sine', volume: 0.1, delay: 0.05 });
      }
    },

    key: function () {
      tone(659, 0.12, { type: 'triangle', volume: 0.16 });
      tone(988, 0.14, { type: 'triangle', volume: 0.16, delay: 0.08 });
      tone(1318, 0.3, { type: 'triangle', volume: 0.15, delay: 0.16 });
      tone(2637, 0.34, { type: 'sine', volume: 0.06, delay: 0.16 });
    },

    alert: function () {
      tone(740, 0.09, { type: 'sawtooth', volume: 0.07 });
      tone(740, 0.09, { type: 'sawtooth', volume: 0.07, delay: 0.13 });
    },

    hurt: function () {
      tone(320, 0.22, { type: 'sawtooth', volume: 0.14, slideTo: 90 });
      noiseBurst(0.16, 0.08, 700);
    },

    flare: function () {
      tone(240, 0.4, { type: 'sine', volume: 0.15, slideTo: 1400 });
      noiseBurst(0.3, 0.05, 2400);
    },

    freeze: function () {
      tone(1568, 0.2, { type: 'sine', volume: 0.09, slideTo: 2093 });
      tone(2093, 0.26, { type: 'sine', volume: 0.07, delay: 0.07 });
    },

    teleport: function () {
      tone(520, 0.28, { type: 'sine', volume: 0.13, slideTo: 1560 });
      tone(1560, 0.2, { type: 'sine', volume: 0.08, delay: 0.16, slideTo: 780 });
    },

    portalLocked: function () {
      tone(196, 0.16, { type: 'square', volume: 0.07 });
      tone(147, 0.2, { type: 'square', volume: 0.07, delay: 0.1 });
    },

    portal: function () {
      tone(523, 0.2, { type: 'sine', volume: 0.14 });
      tone(784, 0.24, { type: 'sine', volume: 0.14, delay: 0.09 });
      tone(1046, 0.34, { type: 'sine', volume: 0.14, delay: 0.18 });
    },

    victory: function () {
      var notes = [523, 659, 784, 1046, 784, 1046, 1318];
      for (var i = 0; i < notes.length; i++) {
        tone(notes[i], 0.26, { type: 'triangle', volume: 0.15, delay: i * 0.11 });
      }
      tone(2093, 0.5, { type: 'sine', volume: 0.08, delay: notes.length * 0.11 });
    },

    defeat: function () {
      var notes = [392, 330, 262, 196];
      for (var i = 0; i < notes.length; i++) {
        tone(notes[i], 0.3, { type: 'triangle', volume: 0.13, delay: i * 0.16 });
      }
    },

    click: function () {
      tone(660, 0.05, { type: 'triangle', volume: 0.07 });
    },

    hint: function () {
      tone(988, 0.1, { type: 'sine', volume: 0.09 });
      tone(1318, 0.14, { type: 'sine', volume: 0.07, delay: 0.06 });
    }
  };

  global.MazeAudio = MazeAudio;
})(typeof window !== 'undefined' ? window : globalThis);
