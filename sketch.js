// tomato & egg, again
// A stop-motion game about cooking the same dinner over and over.
// Every scene only moves while you press the right keys, and every scene
// ends after N seconds whether you finish or not. Each time you cook it,
// N goes down by one: 10 mississippi, 9 mississippi ... 1.
//
// Frames live in assets/frames/sNN/0001.jpg … and SCENE_FRAMES (in frames.js) lists which ones each scene plays.
// Footage always plays at its real speed (FPS frames per second), never faster.

// ---------- scenes ----------
// type:
//   hold  - hold every key in `keys` together; footage plays while held
//   swing - hold the key to play forward; let go and it plays backward (a door closing)
//   alt   - alternate between the keys (← → ← →); each switch plays a little more
//   tap   - press the key again and again; each press plays a little more
//   seq   - press the keys in order, round and round; each right key plays a little more
// (named KEY_… so they don't clash with p5's own LEFT / RIGHT / UP / DOWN constants)
const KEY_UP = 38, KEY_DOWN = 40, KEY_LEFT = 37, KEY_RIGHT = 39, SPACE = 32;
const K = c => c.charCodeAt(0);

const SCENES = [
  { caption: 'open the fridge',       type: 'swing', keys: [KEY_UP] },
  { caption: 'two eggs',              type: 'hold',  keys: [K('E'), K('G')] },
  { caption: 'whisk',                 type: 'alt',   keys: [KEY_LEFT, KEY_RIGHT] },
  { caption: 'chop the spring onion', type: 'tap',   keys: [K('C')] },
  { caption: 'slice the tomato',      type: 'seq',   keys: [K('T'), K('O'), K('M'), K('A'), K('T'), K('O')] },
  { caption: 'oil in the pan',        type: 'hold',  keys: [K('O'), K('I'), K('L')] },
  { caption: 'scramble',              type: 'alt',   keys: [K('A'), K('D')] },
  { caption: 'the onion sizzles',     type: 'hold',  keys: [K('S')] },
  { caption: 'stir, and stir',        type: 'seq',   keys: [KEY_UP, KEY_RIGHT, KEY_DOWN, KEY_LEFT] },
  { caption: 'everything together',   type: 'hold',  keys: [KEY_LEFT, KEY_RIGHT] },
  { caption: 'dinner',                type: 'hold',  keys: [SPACE] },
];

const START_TIME = 10;     // seconds per scene on the first day
const CUT_MS = 900;        // black between scenes
const FPS = 8;             // frames per second of footage (must match how the frames were extracted)
const PRESS_SECONDS = 0.4; // footage one correct press plays
const MAX_AHEAD = 1.0;     // presses can bank at most this many seconds of footage

let sceneTime = START_TIME;
let sceneIdx = 0;
let frame = 0;             // fractional frame index in the current scene
let sceneClock = 0;        // seconds spent in the current scene (pauses when unfocused)
let state = 'title';       // title | scene | cut | interlude | end
let stateClock = 0;
let seqPos = 0;            // which key is next in alt / seq scenes
let titleHold = 0;
let target = 0;            // in press scenes, the frame the footage is playing toward
let frames = [];           // frames[i] = array of Image, or null when unloaded
let lastTick = 0;
let audio = null;

function setup() {
  createCanvas(16, 9);
  sizeCanvas();
  textFont('Helvetica');
  for (let i = 0; i < SCENES.length; i++) {
    const n = SCENE_FRAMES[i].length;
    const s = SCENES[i];
    s.n = n;
  }
  loadScene(0);
  loadScene(1);
}

function windowResized() { sizeCanvas(); }
function sizeCanvas() {
  const w = min(windowWidth, windowHeight * 16 / 9);
  resizeCanvas(floor(w), floor(w * 9 / 16));
}

// ---------- frames ----------

function framePath(si, fileNum) {
  return `assets/frames/s${nf(si + 1, 2)}/${nf(fileNum, 4)}.jpg`;
}

function loadScene(si) {
  if (frames[si]) return;
  frames[si] = [];
  for (const fileNum of SCENE_FRAMES[si]) {
    const img = new Image();   // plain <img>, so it also works when opened as a file
    img.decoding = 'async';
    img.src = framePath(si, fileNum);
    frames[si].push(img);
  }
}

function unloadScene(si) { frames[si] = null; }

function drawFrame(si, f, alpha = 1) {
  const list = frames[si];
  if (!list) return;
  // show the nearest frame at or before f that has finished loading
  for (let k = constrain(floor(f), 0, list.length - 1); k >= 0; k--) {
    const img = list[k];
    if (img.complete && img.naturalWidth) {
      drawingContext.globalAlpha = alpha;
      drawingContext.drawImage(img, 0, 0, width, height);
      drawingContext.globalAlpha = 1;
      return;
    }
  }
}

// ---------- main loop ----------

function draw() {
  background(0);
  const dt = min(deltaTime / 1000, 0.1);
  const u = width / 1280;

  if (!focused && state !== 'title') {
    drawFrame(sceneIdx, frame, 0.35);
    drawCaption('paused', u, 255);
    return;
  }
  stateClock += dt;

  if (state === 'title') drawTitle(dt, u);
  else if (state === 'scene') updateScene(dt, u);
  else if (state === 'cut') updateCut();
  else if (state === 'interlude') drawInterlude(u);
  else if (state === 'end') drawEnd(u);
}

function setState(s) { state = s; stateClock = 0; }

// ---------- title ----------

function drawTitle(dt, u) {
  const held = keyIsDown(SPACE);
  titleHold = constrain(titleHold + (held ? dt : -dt * 1.5), 0, 2);
  const p = titleHold / 2;

  // the first frame fades up while you hold space, like opening your eyes
  drawFrame(0, 0, p * 0.9);
  drawLids(p, u);

  noStroke(); fill(255, 230 * (1 - p)); textAlign(CENTER, CENTER);
  textSize(30 * u); text('tomato & egg, again', width / 2, height * 0.3);
  fill(255, 120 * (1 - p)); textSize(16 * u);
  text('hold the keys to move.  every scene ends when the count runs out.', width / 2, height * 0.3 + 40 * u);

  const keys = [{ code: SPACE, x: width / 2, y: height - 150 * u, wide: true }];
  drawKeys(keys, u);

  if (titleHold >= 2) { initAudio(); startDay(); }
}

function drawLids(p, u) {
  const gap = height * 0.5 * easeInOut(p);
  noStroke(); fill(0);
  rect(0, 0, width, height / 2 - gap);
  rect(0, height / 2 + gap, width, height / 2 - gap);
}

// ---------- scenes ----------

function startDay() {
  sceneIdx = 0;
  enterScene(0);
}

function enterScene(i) {
  sceneIdx = i;
  frame = 0;
  sceneClock = 0;
  seqPos = 0;
  lastTick = 0;
  target = 0;
  loadScene(i);
  loadScene((i + 1) % SCENES.length);   // load ahead so frames are ready in time
  loadScene((i + 2) % SCENES.length);
  const old = (i + SCENES.length - 2) % SCENES.length;
  if (old !== 0 && old !== 1) unloadScene(old); // keep the opening scenes for the next day
  setState('scene');
}

function updateScene(dt, u) {
  const s = SCENES[sceneIdx];
  sceneClock += dt;

  const allDown = s.keys.every(c => keyIsDown(c));
  let moving = false;
  if (s.type === 'hold' && allDown) { frame += FPS * dt; moving = true; }
  else if (s.type === 'swing') { frame += (allDown ? 1 : -1) * FPS * dt; moving = allDown; }
  else if (frame < target) { frame = min(target, frame + FPS * dt); moving = true; }
  frame = constrain(frame, 0, s.n - 1);
  if (audio) audio.setActivity(moving ? 1 : 0);

  // one quiet tick per mississippi
  const sec = floor(sceneClock);
  if (sec > lastTick) { lastTick = sec; if (audio) audio.tick(); }

  drawFrame(sceneIdx, frame);
  drawShade(u);
  drawSceneKeys(s, u);
  drawCaption(s.caption, u, 110);

  if (sceneClock >= sceneTime) {
    if (audio) { audio.setActivity(0); audio.breath(); }
    setState('cut');
  }
}

function updateCut() {
  if (stateClock * 1000 < CUT_MS) return;
  if (sceneIdx + 1 < SCENES.length) return enterScene(sceneIdx + 1);
  // the day is over
  if (sceneTime <= 1) return setState('end');
  sceneTime--;
  setState('interlude');
}

function drawInterlude(u) {
  const t = stateClock;
  const a = 255 * min(1, t / 0.8) * min(1, max(0, 3.2 - t) / 0.8);
  noStroke(); fill(255, a); textAlign(CENTER, CENTER);
  textSize(54 * u); text(`${sceneTime} mississippi`, width / 2, height / 2);
  if (t > 3.4) startDay();
}

function drawEnd(u) {
  const last = SCENES.length - 1;
  drawFrame(last, SCENES[last].n - 1, min(1, stateClock / 3));
  if (stateClock > 3) {
    const a = 255 * min(1, (stateClock - 3) / 2);
    noStroke(); fill(0, a * 0.5); rect(0, 0, width, height);
    fill(255, a); textAlign(CENTER, CENTER); textSize(40 * u);
    text('same time tomorrow.', width / 2, height * 0.45);
    textSize(18 * u); fill(255, a * 0.6);
    text('press space to cook it again', width / 2, height * 0.45 + 50 * u);
  }
}

// ---------- input ----------

function keyPressed(e) {
  if (e && e.repeat) return false;
  if (audio) audio.click();

  if (state === 'end' && keyCode === SPACE && stateClock > 3) {
    sceneTime = START_TIME;
    titleHold = 0;
    setState('title');
    return false;
  }
  if (state !== 'scene') return false;

  const s = SCENES[sceneIdx];
  if (s.type === 'tap' && keyCode === s.keys[0]) advance(s);
  if ((s.type === 'alt' || s.type === 'seq') && keyCode === s.keys[seqPos]) {
    seqPos = (seqPos + 1) % s.keys.length;
    advance(s);
  }
  return false; // stop arrows / space from scrolling the page
}

function advance(s) {
  // each press lets a little more footage play, at normal speed
  target = min(s.n - 1, frame + FPS * MAX_AHEAD, max(target, frame) + FPS * PRESS_SECONDS);
}

// ---------- drawing: keys and hands ----------

function sceneKeyLayout(s, u) {
  const y = height - 140 * u;
  const gap = 104 * u;
  if (s.keys.length === 4 && s.keys[0] === KEY_UP) {
    // arrow cluster for stirring in a circle
    const cx = width / 2;
    return [
      { code: KEY_UP, x: cx, y: y - gap * 0.95 },
      { code: KEY_RIGHT, x: cx + gap, y },
      { code: KEY_DOWN, x: cx, y },
      { code: KEY_LEFT, x: cx - gap, y },
    ];
  }
  const n = s.keys.length;
  const keys = s.keys.map((code, i) => ({ code, x: width / 2 + (i - (n - 1) / 2) * gap, y, wide: code === SPACE }));
  if (s.type === 'alt') { keys[0].x -= gap * 0.6; keys[1].x += gap * 0.6; }
  return keys;
}

function drawSceneKeys(s, u) {
  const keys = sceneKeyLayout(s, u);
  drawKeys(keys, u, s.type === 'seq' || s.type === 'alt' ? seqPos : -1);
}

function drawKeys(keys, u, nextIdx = -1) {
  rectMode(CENTER);
  keys.forEach((k, i) => {
    const down = keyIsDown(k.code);
    const w = (k.wide ? 300 : 80) * u, h = 80 * u, depth = 7 * u;
    noStroke();
    fill(20); rect(k.x, k.y + depth, w, h, 12 * u);
    fill(down ? 70 : 48); rect(k.x, k.y + (down ? depth - 2 * u : 0), w, h, 12 * u);
    stroke(255, i === nextIdx ? 200 : 60); strokeWeight(1.5 * u); noFill();
    rect(k.x, k.y + (down ? depth - 2 * u : 0), w - 8 * u, h - 8 * u, 9 * u);
    noStroke(); fill(235); textAlign(CENTER, CENTER); textSize((k.wide ? 22 : 30) * u);
    text(keyLabel(k.code), k.x, k.y + (down ? depth - 2 * u : 0) - 2 * u);
  });
  rectMode(CORNER);
}

function keyLabel(c) {
  return { 38: '↑', 40: '↓', 37: '←', 39: '→', 32: 'space' }[c] || String.fromCharCode(c);
}

function drawShade(u) {
  // darken the bottom so keys read over the photo
  const g = drawingContext.createLinearGradient(0, height * 0.6, 0, height);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.75)');
  drawingContext.fillStyle = g;
  drawingContext.fillRect(0, height * 0.6, width, height * 0.4);
}

function drawCaption(t, u, a) {
  noStroke(); fill(255, a); textAlign(LEFT, TOP); textSize(16 * u);
  text(t, 28 * u, 24 * u);
}

function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - pow(-2 * t + 2, 2) / 2; }

// ---------- sound: room tone, breath, key clicks ----------

function initAudio() {
  if (audio) return;
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; } // brown noise

  const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500;
  const room = ctx.createGain(); room.gain.value = 0.12;
  noise.connect(lp).connect(room).connect(ctx.destination);
  noise.start();

  // a brighter layer that swells while you're "doing" something (sizzle / movement)
  const n2 = ctx.createBufferSource(); n2.buffer = buf; n2.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 0.6;
  const act = ctx.createGain(); act.gain.value = 0;
  n2.connect(bp).connect(act).connect(ctx.destination);
  n2.start();

  const blip = (freq, dur, vol) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = freq; o.type = 'triangle';
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + dur);
  };

  audio = {
    setActivity(v) { act.gain.setTargetAtTime(v * 0.25, ctx.currentTime, 0.08); },
    click() { blip(1800 + Math.random() * 400, 0.03, 0.05); },
    tick() { blip(900, 0.05, 0.025); },
    breath() {
      room.gain.cancelScheduledValues(ctx.currentTime);
      room.gain.setValueAtTime(0.12, ctx.currentTime);
      room.gain.linearRampToValueAtTime(0.35, ctx.currentTime + 0.4);
      room.gain.linearRampToValueAtTime(0.12, ctx.currentTime + 1.0);
    },
  };
}
