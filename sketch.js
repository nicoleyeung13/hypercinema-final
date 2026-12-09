// tomato & egg
// A stop-motion cooking game. Every step only moves while you press the right keys,
// and every step ends after START_TIME seconds whether you finish or not.
// You cook dinner once, step by step, and then it's served.
// The look is plain and black: the footage, small white text, a timer and the keys.
//
// Frames live in assets/frames/sNN/0001.jpg … and SCENE_FRAMES (in frames.js) lists which ones each scene plays.
// Footage always plays at its real speed (FPS frames per second), never faster.
// The scenes, their keys and sounds, FPS and START_TIME are in scenes.js; sounds are in sfx.js, music in music.js.

const CUT_MS = 1400;       // the black "step 4 of 11" card between steps
const PRESS_SECONDS = 0.4; // footage one correct press plays
const MAX_AHEAD = 1.0;     // presses can bank at most this many seconds of footage
const TITLE_HOLD = 2;      // seconds of holding space to start

let sceneTime = START_TIME;
let sceneIdx = 0;
let frame = 0;             // fractional frame index in the current scene
let sceneClock = 0;        // seconds spent in the current scene (pauses when unfocused)
let state = 'title';       // title | scene | cut | end
let stateClock = 0;
let seqPos = 0;            // which key is next in alt / seq scenes
let titleHold = 0;
let target = 0;            // in press scenes, the frame the footage is playing toward
let frames = [];           // frames[i] = array of Image, or null when unloaded
let holdSfxClock = 0;
let endSfxDone = false;

function setup() {
  createCanvas(16, 9);
  sizeCanvas();
  textFont('Helvetica');
  for (let i = 0; i < SCENES.length; i++) SCENES[i].n = SCENE_FRAMES[i].length;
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

  if (audio) {
    audio.setMusic(!focused ? 0 : state === 'scene' ? 0.8 : 1);
    if (!focused || state !== 'scene') audio.setSizzle(0);
  }

  if (!focused && state !== 'title') {
    drawFrame(sceneIdx, frame, 0.35);
    drawCaption('paused', u, 255);
    return;
  }
  stateClock += dt;

  if (state === 'title') drawTitle(dt, u);
  else if (state === 'scene') updateScene(dt, u);
  else if (state === 'cut') drawCut(u);
  else if (state === 'end') drawEnd(u);
}

function setState(s) { state = s; stateClock = 0; }

// ---------- title ----------

function drawTitle(dt, u) {
  const held = keyIsDown(SPACE);
  titleHold = constrain(titleHold + (held ? dt : -dt * 1.5), 0, TITLE_HOLD);
  const p = titleHold / TITLE_HOLD;

  // the first frame fades up while you hold space, like opening your eyes
  drawFrame(0, 0, p * 0.9);
  drawLids(p, u);

  noStroke(); fill(255, 230 * (1 - p)); textAlign(CENTER, CENTER);
  textSize(30 * u); text('tomato & egg', width / 2, height * 0.3);
  fill(255, 120 * (1 - p)); textSize(16 * u);
  text(`press the keys to cook.  each step ends after ${START_TIME} seconds.`, width / 2, height * 0.3 + 40 * u);

  drawKeys([{ code: SPACE, x: width / 2, y: height - 150 * u, wide: true }], u);

  if (titleHold >= TITLE_HOLD) {
    titleHold = 0;
    initAudio();
    enterScene(0);
  }
}

function drawLids(p, u) {
  const gap = height * 0.5 * easeInOut(p);
  noStroke(); fill(0);
  rect(0, 0, width, height / 2 - gap);
  rect(0, height / 2 + gap, width, height / 2 - gap);
}

// ---------- scenes ----------

function enterScene(i) {
  sceneIdx = i;
  frame = 0;
  sceneClock = 0;
  seqPos = 0;
  target = 0;
  holdSfxClock = 0;
  endSfxDone = false;
  loadScene(i);
  loadScene((i + 1) % SCENES.length);   // load ahead so frames are ready in time
  loadScene((i + 2) % SCENES.length);
  const old = (i + SCENES.length - 2) % SCENES.length;
  if (old !== 0 && old !== 1) unloadScene(old); // keep the opening scenes for playing again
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
  if (frame >= s.n - 1) moving = false;

  if (audio) {
    // the pan keeps sizzling quietly, and louder while you cook
    audio.setSizzle(s.sizzle ? s.sizzle * (moving ? 1 : 0.35) : 0);
    if (s.holdSfx && moving) {
      holdSfxClock -= dt;
      if (holdSfxClock <= 0) { audio.sfx(s.holdSfx); holdSfxClock = 0.45 + random(0.25); }
    }
    if (s.endSfx && !endSfxDone && frame >= s.n - 1) {
      endSfxDone = true;
      audio.sfx(s.endSfx);
    }
  }

  drawFrame(sceneIdx, frame);
  drawShade(u);
  drawSceneKeys(s, u);
  drawCaption(`${sceneIdx + 1} / ${SCENES.length}    ${s.caption}`, u, 200);
  drawTimer(u);

  if (sceneClock >= sceneTime) {
    if (audio) audio.sfx('pop');
    setState('cut');
  }
}

function drawCut(u) {
  // black, then the next step's name fades in and out
  const t = stateClock;
  const a = 255 * min(1, t / 0.35) * min(1, max(0, CUT_MS / 1000 - t) / 0.35);
  noStroke(); textAlign(CENTER, CENTER);
  if (sceneIdx + 1 < SCENES.length) {
    fill(255, a * 0.5); textSize(16 * u);
    text(`step ${sceneIdx + 2} of ${SCENES.length}`, width / 2, height / 2 - 34 * u);
    fill(255, a); textSize(36 * u);
    text(SCENES[sceneIdx + 1].caption, width / 2, height / 2 + 6 * u);
  }
  if (t * 1000 < CUT_MS) return;
  if (sceneIdx + 1 < SCENES.length) return enterScene(sceneIdx + 1);
  // dinner is done: the game plays once, it doesn't loop
  setState('end');
}

function drawEnd(u) {
  // the dinner fades up, then a few quiet words
  const last = SCENES.length - 1;
  drawFrame(last, SCENES[last].n - 1, min(1, stateClock / 2));
  if (stateClock > 2) {
    const a = 255 * min(1, (stateClock - 2) / 1.5);
    noStroke(); fill(0, a * 0.5); rect(0, 0, width, height);
    fill(255, a); textAlign(CENTER, CENTER); textSize(40 * u);
    text('dinner is served.', width / 2, height * 0.45);
    textSize(18 * u); fill(255, a * 0.6);
    text('press space to play again', width / 2, height * 0.45 + 50 * u);
  }
}

// ---------- input ----------

function keyPressed(e) {
  if (e && e.repeat) return false;
  initAudio();   // sound can only start after a key press

  if (state === 'end' && keyCode === SPACE && stateClock > 3) {
    titleHold = 0;
    setState('title');
    return false;
  }
  if (state !== 'scene') return false;

  const s = SCENES[sceneIdx];
  let right = false;
  if (s.type === 'swing' && keyCode === s.keys[0]) right = true;
  else if (s.type === 'hold' && s.keys.includes(keyCode)) right = true;
  else if (s.type === 'tap' && keyCode === s.keys[0]) right = advance(s);
  else if ((s.type === 'alt' || s.type === 'seq') && keyCode === s.keys[seqPos]) {
    right = advance(s);
    if (right) seqPos = (seqPos + 1) % s.keys.length;
  }

  if (right && s.sfx && frame < s.n - 1) audio.sfx(s.sfx);
  else if (!right && !s.keys.includes(keyCode)) audio.sfx('boop');
  return false; // stop arrows / space from scrolling the page
}

function keyReleased() {
  // the fridge door shuts when you let go
  const s = SCENES[sceneIdx];
  if (audio && state === 'scene' && s.type === 'swing' && keyCode === s.keys[0] && frame > 4) audio.sfx('thud');
  return false;
}

function advance(s) {
  if (s.beats) {
    // each right key plays one whole action (one knife cut), at normal speed.
    // You can be at most one action ahead; until then the key isn't taken, so letters and cuts stay in step.
    const playing = s.beats.find(b => b > frame + 0.01);
    const next = s.beats.find(b => b > target + 0.01);
    if (next === undefined || (playing !== undefined && target > playing)) return false;
    target = next;
    return true;
  }
  // each press lets a little more footage play, at normal speed
  target = min(s.n - 1, frame + FPS * MAX_AHEAD, max(target, frame) + FPS * PRESS_SECONDS);
  return true;
}

// ---------- drawing ----------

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
  drawKeys(sceneKeyLayout(s, u), u, s.type === 'seq' || s.type === 'alt' ? seqPos : -1);
}

function drawKeys(keys, u, nextIdx = -1) {
  rectMode(CENTER);
  keys.forEach((k, i) => {
    const down = keyIsDown(k.code);
    const w = (k.wide ? 300 : 80) * u, h = 80 * u, depth = 7 * u;
    const y = k.y + (down ? depth - 2 * u : 0);
    noStroke();
    fill(20); rect(k.x, k.y + depth, w, h, 12 * u);
    fill(down ? 70 : 48); rect(k.x, y, w, h, 12 * u);
    stroke(255, i === nextIdx ? 200 : 60); strokeWeight(1.5 * u); noFill();
    rect(k.x, y, w - 8 * u, h - 8 * u, 9 * u);
    noStroke(); fill(235); textAlign(CENTER, CENTER); textSize((k.wide ? 22 : 30) * u);
    text(keyLabel(k.code), k.x, y - 2 * u);
  });
  rectMode(CORNER);
}

function drawTimer(u) {
  // a thin ring that runs out, with the seconds left in the middle, top right
  const left = max(0, sceneTime - sceneClock);
  const r = 26 * u, x = width - 28 * u - r, y = 24 * u + r;
  noFill(); strokeWeight(3 * u);
  stroke(255, 50); circle(x, y, r * 2);
  stroke(255, left < 3 ? 255 : 200);
  if (left > 0) arc(x, y, r * 2, r * 2, -HALF_PI, -HALF_PI + TWO_PI * (left / sceneTime));
  noStroke(); fill(255, 220); textAlign(CENTER, CENTER); textSize(18 * u);
  text(ceil(left), x, y);
}

function drawShade(u) {
  // darken the top and bottom so the text and keys read over the photo
  const g = drawingContext.createLinearGradient(0, height * 0.6, 0, height);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.75)');
  drawingContext.fillStyle = g;
  drawingContext.fillRect(0, height * 0.6, width, height * 0.4);
  const t = drawingContext.createLinearGradient(0, 0, 0, height * 0.2);
  t.addColorStop(0, 'rgba(0,0,0,0.5)');
  t.addColorStop(1, 'rgba(0,0,0,0)');
  drawingContext.fillStyle = t;
  drawingContext.fillRect(0, 0, width, height * 0.2);
}

function drawCaption(t, u, a) {
  noStroke(); fill(255, a); textAlign(LEFT, TOP); textSize(16 * u);
  text(t, 28 * u, 24 * u);
}

function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - pow(-2 * t + 2, 2) / 2; }
