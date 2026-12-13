// LUMEN MAZE — Procedural Audio & Persistence (audio half).
// Every sound is synthesized with WebAudio oscillators: no audio files,
// no network. Sounds are created lazily on the first user gesture so
// browser autoplay policies stay satisfied.
(function (global) {
  'use strict';

  let audioContext = null;
  let masterGain = null;
  let muted = false;
  let stepFlip = false;

  function ensureAudioContext() {
    if (audioContext) {
      if (audioContext.state === 'suspended') audioContext.resume();
      return audioContext;
    }
    const Factory = global.AudioContext || global.webkitAudioContext;
    if (!Factory) return null;
    audioContext = new Factory();
    masterGain = audioContext.createGain();
    masterGain.gain.value = 0.5;
    masterGain.connect(audioContext.destination);
    return audioContext;
  }

  function playTone(frequency, durationMs, waveType, volume, slideTo) {
    if (muted) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const startAt = ctx.currentTime;
    const oscillator = ctx.createOscillator();
    const envelope = ctx.createGain();
    oscillator.type = waveType || 'sine';
    oscillator.frequency.setValueAtTime(frequency, startAt);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), startAt + durationMs / 1000);
    envelope.gain.setValueAtTime(0.0001, startAt);
    envelope.gain.exponentialRampToValueAtTime(volume || 0.2, startAt + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.0001, startAt + durationMs / 1000);
    oscillator.connect(envelope);
    envelope.connect(masterGain);
    oscillator.start(startAt);
    oscillator.stop(startAt + durationMs / 1000 + 0.05);
  }

  function playChord(frequencies, durationMs, waveType, volume, staggerMs) {
    frequencies.forEach(function (frequency, index) {
      setTimeout(function () { playTone(frequency, durationMs, waveType, volume); }, index * (staggerMs || 0));
    });
  }

  function playStepSound() {
    stepFlip = !stepFlip;
    playTone(stepFlip ? 196 : 175, 55, 'triangle', 0.07);
  }

  function playBumpSound() {
    playTone(96, 90, 'square', 0.08, 64);
  }

  function playGemSound(isRare) {
    if (isRare) {
      playChord([880, 1174.66, 1567.98], 260, 'sine', 0.16, 55);
    } else {
      playChord([659.25, 987.77], 180, 'sine', 0.14, 45);
    }
  }

  function playKeySound() {
    playChord([523.25, 783.99, 1046.5, 1318.5], 420, 'triangle', 0.18, 70);
  }

  function playAlertSound() {
    playTone(740, 140, 'sawtooth', 0.12, 1180);
    setTimeout(function () { playTone(1180, 120, 'sawtooth', 0.1, 740); }, 130);
  }

  function playFlareSound() {
    playTone(240, 520, 'sine', 0.2, 1440);
    playTone(120, 620, 'triangle', 0.1, 720);
  }

  function playHurtSound() {
    playTone(320, 300, 'sawtooth', 0.18, 70);
  }

  function playTrapSound() {
    playTone(1560, 70, 'square', 0.09, 980);
    setTimeout(function () { playTone(1240, 60, 'square', 0.07, 760); }, 70);
  }

  function playTeleportSound() {
    playTone(420, 320, 'sine', 0.16, 1680);
    setTimeout(function () { playTone(1680, 240, 'sine', 0.12, 420); }, 150);
  }

  function playPortalSound() {
    playChord([392, 523.25, 659.25, 783.99], 700, 'sine', 0.16, 90);
    playTone(196, 800, 'triangle', 0.1, 392);
  }

  function playVictorySound() {
    playChord([523.25, 659.25, 783.99, 1046.5, 1318.5], 650, 'triangle', 0.18, 110);
    setTimeout(function () { playChord([783.99, 1046.5, 1567.98], 800, 'sine', 0.14, 90); }, 520);
  }

  function playDefeatSound() {
    playChord([392, 329.63, 261.63, 196], 700, 'triangle', 0.16, 160);
  }

  function toggleMute() {
    muted = !muted;
    if (!muted) ensureAudioContext();
    return muted;
  }

  function isMuted() {
    return muted;
  }

  function setMuted(value) {
    muted = !!value;
    return muted;
  }

  global.LumenAudio = {
    ensureAudioContext: ensureAudioContext,
    playTone: playTone,
    playStepSound: playStepSound,
    playBumpSound: playBumpSound,
    playGemSound: playGemSound,
    playKeySound: playKeySound,
    playAlertSound: playAlertSound,
    playFlareSound: playFlareSound,
    playHurtSound: playHurtSound,
    playTrapSound: playTrapSound,
    playTeleportSound: playTeleportSound,
    playPortalSound: playPortalSound,
    playVictorySound: playVictorySound,
    playDefeatSound: playDefeatSound,
    toggleMute: toggleMute,
    isMuted: isMuted,
    setMuted: setMuted
  };
})(typeof window !== 'undefined' ? window : globalThis);
