// Sound effects, all made with WebAudio (no sound files), plus the music from music.js.
// initAudio() is called on the first key press (browsers only allow sound after one).
//
// audio.sfx(name) plays one sound:
//   door, thud, crack, whisk, chop, slice, glug, scrape, ding, pop, boop, jingle, fanfare
// audio.setSizzle(0..1) sets the frying-pan sizzle that runs underneath.

let audio = null;

function initAudio() {
  if (audio) return;
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const out = ctx.createGain();
  out.gain.value = 0.9;
  out.connect(ctx.destination);

  // one second of white noise, reused by most effects
  const noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const nd = noiseBuf.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  // a pitched blip: frequency slides from f0 to f1
  function tone(type, f0, f1, dur, vol, at = 0) {
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t); o.stop(t + dur + 0.02);
  }

  // a burst of filtered noise: filter frequency slides from f0 to f1
  function hiss(filter, f0, f1, q, dur, vol, at = 0, attack = 0.004) {
    const t = ctx.currentTime + at;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = filter; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(out);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }

  const midi = m => 440 * Math.pow(2, (m - 69) / 12);
  const notes = (list, step, type, vol, len) =>
    list.forEach((m, i) => m && tone(type, midi(m), midi(m), len || step * 0.9, vol, i * step));

  const SFX = {
    // fridge door swinging open, and shutting
    door()   { hiss('lowpass', 300, 900, 1, 0.45, 0.35, 0, 0.15); tone('sine', 140, 90, 0.25, 0.15); },
    thud()   { tone('sine', 120, 50, 0.18, 0.6); hiss('lowpass', 600, 200, 1, 0.12, 0.3); },
    // egg cracking on the bowl
    crack()  { hiss('bandpass', 3000, 1800, 3, 0.03, 0.6); hiss('bandpass', 2200, 1200, 3, 0.04, 0.5, 0.035);
               tone('sine', 700, 250, 0.06, 0.2); },
    // chopsticks whisking in a bowl
    whisk()  { hiss('bandpass', 4000, 6000, 1.5, 0.09, 0.3); tone('triangle', 2600 + Math.random() * 300, 2400, 0.05, 0.08, 0.02); },
    // knife through spring onion onto the board
    chop()   { tone('sine', 180, 60, 0.09, 0.7); hiss('highpass', 3500, 3000, 0.7, 0.03, 0.35); },
    // knife through a juicy tomato
    slice()  { hiss('bandpass', 1400, 500, 2, 0.14, 0.45, 0, 0.02); tone('sine', 150, 55, 0.12, 0.55, 0.1); },
    // oil glugging out of the bottle
    glug()   { [0, 0.09, 0.17].forEach((at, i) => tone('sine', 260 + i * 40, 620 + i * 60, 0.07, 0.35, at)); },
    // spatula scraping the pan
    scrape() { hiss('bandpass', 1500, 2600, 4, 0.13, 0.35, 0, 0.03); },
    // dinner bell
    ding()   { tone('sine', 1760, 1760, 1.4, 0.3); tone('sine', 2640, 2640, 0.9, 0.12); tone('sine', 3520, 3520, 0.5, 0.06); },
    // little pop between steps
    pop()    { tone('sine', 500, 1100, 0.08, 0.35); },
    // gentle "nope" for a wrong key
    boop()   { tone('square', 220, 180, 0.09, 0.06); },
    // happy start jingle
    jingle() { notes([72, 76, 79, 84, 0, 79, 84], 0.09, 'square', 0.12); notes([48, 0, 55, 0, 0, 0, 60], 0.09, 'triangle', 0.4, 0.2); },
    // big finish
    fanfare() {
      notes([67, 72, 76, 79, 0, 76, 79, 84, 84, 84], 0.12, 'square', 0.13);
      notes([48, 0, 52, 0, 55, 0, 53, 0, 48, 48], 0.12, 'triangle', 0.45, 0.25);
      tone('sine', 1760, 1760, 1.6, 0.18, 1.1);
    },
  };

  // the frying-pan sizzle: hiss with random crackles, looping, faded in and out by setSizzle
  const sizLen = ctx.sampleRate * 2;
  const sizBuf = ctx.createBuffer(1, sizLen, ctx.sampleRate);
  const sd = sizBuf.getChannelData(0);
  for (let i = 0; i < sizLen; i++) {
    sd[i] = (Math.random() * 2 - 1) * 0.25;
    if (Math.random() < 0.0015) {            // a crackle of fat
      const amp = 0.5 + Math.random() * 0.5, len = 40 + Math.random() * 200;
      for (let k = 0; k < len && i + k < sizLen; k++) sd[i + k] += (Math.random() * 2 - 1) * amp * (1 - k / len);
    }
  }
  const siz = ctx.createBufferSource(); siz.buffer = sizBuf; siz.loop = true;
  const sizHp = ctx.createBiquadFilter(); sizHp.type = 'highpass'; sizHp.frequency.value = 2500;
  const sizGain = ctx.createGain(); sizGain.gain.value = 0;
  siz.connect(sizHp).connect(sizGain).connect(out);
  siz.start();

  const music = startMusic(ctx);

  audio = {
    sfx(name) { if (SFX[name]) SFX[name](); },
    setSizzle(v) { sizGain.gain.setTargetAtTime(v * 0.35, ctx.currentTime, 0.12); },
    setMusic: music.setLevel,
    setTempo: music.setTempo,
  };
}
