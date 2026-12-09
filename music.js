// A bouncy little kitchen tune, made right here with WebAudio (no sound files).
// (or your own assets/music.mp3, if it is there; see the bottom of this file)
// An original 8-bar loop: plucky lead, bouncing bass, off-beat chords and a soft hi-hat.
// startMusic(ctx) returns { setLevel(0..1), setTempo(bpm) }.

function startMusic(ctx) {
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);

  // eighth notes, MIDI numbers, 0 = rest. Chords: C  Am  F  G  C  Am  Dm  G
  const LEAD = [
    72, 76, 79, 76, 77, 76, 74, 0,
    72, 0, 69, 72, 76, 74, 72, 0,
    77, 81, 84, 81, 79, 77, 76, 77,
    79, 0, 74, 0, 79, 81, 79, 0,
    76, 79, 84, 79, 81, 79, 76, 0,
    81, 79, 76, 72, 74, 76, 72, 0,
    74, 77, 81, 77, 76, 74, 71, 74,
    79, 0, 79, 0, 71, 74, 79, 0,
  ];
  const ROOTS = [48, 45, 41, 43, 48, 45, 50, 43];
  const CHORDS = [
    [60, 64, 67], [57, 60, 64], [57, 60, 65], [55, 59, 62],
    [60, 64, 67], [57, 60, 64], [57, 62, 65], [55, 59, 62],
  ];
  const BASS_STEP = [0, null, 12, null, 7, null, 12, null]; // root, octave, fifth, octave

  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  function note(type, midi, t, dur, vol, attack = 0.005) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.value = hz(midi);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  // short white noise for the hi-hat
  const hatBuf = ctx.createBuffer(1, ctx.sampleRate * 0.05, ctx.sampleRate);
  const hd = hatBuf.getChannelData(0);
  for (let i = 0; i < hd.length; i++) hd[i] = Math.random() * 2 - 1;
  function hat(t, vol) {
    const s = ctx.createBufferSource(); s.buffer = hatBuf;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    s.connect(f).connect(g).connect(master);
    s.start(t);
  }

  let bpm = 132;
  let step = 0;
  let nextTime = ctx.currentTime + 0.1;

  function schedule(i, t) {
    const e = 60 / bpm / 2;              // one eighth note
    const bar = Math.floor(i / 8) % 8, pos = i % 8;
    const m = LEAD[i % 64];
    if (m) note('square', m, t, e * 0.9, 0.16);
    if (BASS_STEP[pos] !== null) note('triangle', ROOTS[bar] - 12 + BASS_STEP[pos], t, e * 1.6, 0.5);
    if (pos % 2 === 1) for (const c of CHORDS[bar]) note('square', c, t, e * 0.5, 0.035);
    hat(t, pos % 2 ? 0.12 : 0.05);
  }

  // schedule a little ahead of time so the beat stays steady
  setInterval(() => {
    while (nextTime < ctx.currentTime + 0.12) {
      schedule(step, nextTime);
      nextTime += 60 / bpm / 2;
      step = (step + 1) % 64;
    }
  }, 25);

  // If you put your own track at assets/music.mp3, it plays (looping) instead of the tune above.
  // That file is listed in .gitignore, so it stays on your computer and is never uploaded to GitHub.
  let file = null, level = 0;
  const track = new Audio('assets/music.mp3');
  track.loop = true;
  track.volume = 0;
  track.addEventListener('canplaythrough', () => {
    if (file) return;
    file = track;
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    track.play().catch(() => {});
  });
  track.addEventListener('error', () => {});   // no file: keep the tune made here

  return {
    setLevel(v) {
      level = v;
      if (file) file.volume = Math.min(1, v * 0.6);
      else master.gain.setTargetAtTime(v * 0.22, ctx.currentTime, 0.15);
    },
    setTempo(b) { bpm = b; },
  };
}
