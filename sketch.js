// tomato & egg
// A stop-motion cooking game. Every step only moves while you press the right keys,
// and a step ends once its footage has played to the end. There is no time limit.
// You cook dinner once, step by step, and then it's served.
// The look is plain and black: the footage in a box, with the keys underneath it so they never cover it.
//
// Frames live in assets/frames/sNN/0001.jpg … and SCENE_FRAMES (in frames.js) lists which ones each scene plays.
// Footage always plays at its real speed (FPS frames per second), never faster.
// The scenes, their keys and sounds, and FPS are in scenes.js; sounds are in sfx.js, music in music.js.

const CUT_MS = 1400;       // the black "step 4 of 11" card between steps
const PRESS_SECONDS = 0.4; // footage one correct press plays
const MAX_AHEAD = 1.0;     // presses can bank at most this many seconds of footage
const TITLE_HOLD = 2;      // seconds of holding space to start
const DONE_PAUSE = 0.8;    // seconds to linger on a finished step before moving on
// where the footage goes, in a 1280 x 720 frame: smaller than the screen, leaving the bottom for the keys
const VIDEO = { x: 200, y: 24, w: 880, h: 495 };
const KEY_ROW = 622;       // where the row of keys sits, below the video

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
let doneClock = 0;         // seconds since the current step's footage finished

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

function videoBox() {
  const u = width / 1280;
  return { x: VIDEO.x * u, y: VIDEO.y * u, w: VIDEO.w * u, h: VIDEO.h * u };
}

function drawFrame(si, f, alpha = 1) {
  const list = frames[si];
  if (!list) return;
  // show the nearest frame at or before f that has finished loading
  for (let k = constrain(floor(f), 0, list.length - 1); k >= 0; k--) {
    const img = list[k];
    if (img.complete && img.naturalWidth) {
      drawingContext.globalAlpha = alpha;
      const b = videoBox();
      drawingContext.drawImage(img, b.x, b.y, b.w, b.h);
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
  text('press the keys to cook.  each step finishes when you do.', width / 2, height * 0.3 + 40 * u);

  drawKeys([{ code: SPACE, x: width / 2, y: KEY_ROW * u, wide: true }], u);

  if (titleHold >= TITLE_HOLD) {
    titleHold = 0;
    initAudio();
    enterScene(0);
  }
}

function drawLids(p, u) {
  // black lids over the video box that open from the middle
  const b = videoBox();
  const gap = b.h * 0.5 * easeInOut(p);
  noStroke(); fill(0);
  rect(b.x, b.y, b.w, b.h / 2 - gap);
  rect(b.x, b.y + b.h / 2 + gap, b.w, b.h / 2 - gap);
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
  doneClock = 0;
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
  drawSceneKeys(s, u);
  drawCaption(`${sceneIdx + 1} / ${SCENES.length}    ${s.caption}`, u, 200);

  // the step is done once its footage reaches the end; linger a moment, then move on
  if (frame >= s.n - 1) doneClock += dt;
  if (doneClock >= DONE_PAUSE) {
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
    noStroke(); fill(255, a); textAlign(CENTER, CENTER); textSize(36 * u);
    text('dinner is served.', width / 2, (KEY_ROW - 22) * u);
    textSize(16 * u); fill(255, a * 0.6);
    text('press space to play again', width / 2, (KEY_ROW + 30) * u);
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
  const y = KEY_ROW * u;
  const gap = 104 * u;
  if (s.keys.length === 4 && s.keys[0] === KEY_UP) {
    // arrow cluster for stirring in a circle, a little lower so the ↑ key stays under the video
    const cx = width / 2, low = (KEY_ROW + 46) * u;
    return [
      { code: KEY_UP, x: cx, y: low - 92 * u },
      { code: KEY_RIGHT, x: cx + gap, y: low },
      { code: KEY_DOWN, x: cx, y: low },
      { code: KEY_LEFT, x: cx - gap, y: low },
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

function drawCaption(t, u, a) {
  // just under the video, on the left
  noStroke(); fill(255, a); textAlign(LEFT, TOP); textSize(16 * u);
  text(t, VIDEO.x * u, (VIDEO.y + VIDEO.h + 12) * u);
}

function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - pow(-2 * t + 2, 2) / 2; }
