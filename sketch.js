// tomato & egg!
// A stop-motion cooking game. Every step only moves while you press the right keys,
// and every step ends after N seconds whether you finish or not. Each round you cook
// the same dinner again with one second less per step: 10, 9, 8 ... 1.
//
// Frames live in assets/frames/sNN/0001.jpg … and SCENE_FRAMES (in frames.js) lists which ones each scene plays.
// Footage always plays at its real speed (FPS frames per second), never faster.
// The scenes, their keys and sounds, FPS and START_TIME are in scenes.js; sounds are in sfx.js, music in music.js.

const CUT_MS = 1100;       // the "next: …" card between steps
const PRESS_SECONDS = 0.4; // footage one correct press plays
const MAX_AHEAD = 1.0;     // presses can bank at most this many seconds of footage
const ROUNDS = START_TIME; // 10 seconds a step, then 9 … down to 1

// a bright kitchen palette
const C = {
  cream: [255, 246, 226], red: [232, 68, 58], yolk: [255, 201, 60], green: [93, 187, 99],
  sky: [126, 200, 227], pink: [255, 143, 163], brown: [90, 58, 46], white: [255, 255, 255],
};
const BOUNCE = [C.red, C.yolk, C.green, C.sky, C.pink];
const FONT = 'Fredoka';

let sceneTime = START_TIME;
let sceneIdx = 0;
let frame = 0;             // fractional frame index in the current scene
let sceneClock = 0;        // seconds spent in the current scene (pauses when unfocused)
let state = 'title';       // title | ready | scene | cut | interlude | end
let stateClock = 0;
let clock = 0;             // seconds since the page opened, for bouncing things
let seqPos = 0;            // which key is next in alt / seq scenes
let titleHold = 0;
let target = 0;            // in press scenes, the frame the footage is playing toward
let frames = [];           // frames[i] = array of Image, or null when unloaded
let holdSfxClock = 0;
let endSfxDone = false;
let confetti = [];

function setup() {
  createCanvas(16, 9);
  sizeCanvas();
  textFont(FONT);
  if (document.fonts) document.fonts.load(`700 20px ${FONT}`);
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
  clock += dt;

  if (audio) {
    audio.setMusic(!focused ? 0 : state === 'scene' ? 0.8 : 1);
    if (!focused || state !== 'scene') audio.setSizzle(0);
  }

  if (!focused && state !== 'title') {
    drawFrame(sceneIdx, frame, 0.35);
    drawBouncy('paused', width / 2, height * 0.45, 64 * u, u);
    drawPill('click here to keep cooking', width / 2, height * 0.45 + 70 * u, 20 * u, u);
    return;
  }
  stateClock += dt;

  if (state === 'title') drawTitle(dt, u);
  else if (state === 'ready') drawReady(u);
  else if (state === 'scene') updateScene(dt, u);
  else if (state === 'cut') drawCut(u);
  else if (state === 'interlude') drawInterlude(u);
  else if (state === 'end') drawEnd(u);

  updateConfetti(dt, u);
}

function setState(s) { state = s; stateClock = 0; }

// ---------- title ----------

function drawTitle(dt, u) {
  const held = keyIsDown(SPACE);
  titleHold = constrain(titleHold + (held ? dt : -dt * 1.5), 0, 1.2);
  const p = titleHold / 1.2;

  drawGingham(u);

  // tomato and egg bounce on either side
  drawTomato(width * 0.15, height * 0.6 + bob(0) * 18 * u, 120 * u, 0);
  drawEgg(width * 0.85, height * 0.6 + bob(1.5) * 18 * u, 120 * u, 1.5);
  drawSparkles(u);

  drawBouncy('tomato & egg!', width / 2, height * 0.3, 112 * u, u);
  drawPill('press the keys to cook dinner.  every round, a little faster!', width / 2, height * 0.3 + 100 * u, 21 * u, u);

  // the space key fills up while you hold it
  const kx = width / 2, ky = height * 0.74, kw = 340 * u, kh = 84 * u;
  noStroke(); rectMode(CENTER);
  fill(...C.brown); rect(kx, ky + 8 * u, kw, kh, 22 * u);
  fill(...C.white); rect(kx, ky + (held ? 5 * u : 0), kw, kh, 22 * u);
  if (p > 0) {
    rectMode(CORNER); fill(...C.yolk);
    rect(kx - kw / 2, ky - kh / 2 + (held ? 5 * u : 0), kw * p, kh, 22 * u);
    rectMode(CENTER);
  }
  noFill(); stroke(...C.brown); strokeWeight(4 * u);
  rect(kx, ky + (held ? 5 * u : 0), kw, kh, 22 * u);
  rectMode(CORNER);
  noStroke(); fill(...C.brown); textAlign(CENTER, CENTER); textStyle(BOLD); textSize(30 * u);
  text('space', kx, ky + (held ? 5 * u : 0) - 2 * u);
  textStyle(NORMAL); textSize(20 * u);
  text('hold to start cooking!', kx, ky + kh / 2 + 36 * u);

  if (titleHold >= 1.2) {
    titleHold = 0;
    initAudio();
    audio.sfx('jingle');
    burstConfetti(width / 2, height * 0.4, 90, u);
    setState('ready');
  }
}

function drawReady(u) {
  // "let's cook!" over the first picture, then go
  drawFrame(0, 0, 1);
  noStroke(); fill(255, 246, 226, 160); rect(0, 0, width, height);
  const s = easeOutBack(min(1, stateClock / 0.4));
  drawBouncy("let's cook!", width / 2, height * 0.45, 120 * u * s, u);
  if (stateClock > 1.4) startDay();
}

// ---------- scenes ----------

function startDay() {
  // the music gets a little faster every round, as the time gets shorter
  if (audio) audio.setTempo(132 + (START_TIME - sceneTime) * 7);
  enterScene(0);
}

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
  if (old !== 0 && old !== 1) unloadScene(old); // keep the opening scenes for the next round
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
      burstConfetti(width / 2, height * 0.3, 60, u);
    }
  }

  drawFrame(sceneIdx, frame);
  drawShade(u);
  drawSceneKeys(s, u);
  drawStepLabel(s, u);
  drawTimer(u);

  if (sceneClock >= sceneTime) {
    if (audio) audio.sfx('pop');
    setState('cut');
  }
}

function updateCutState() {
  if (sceneIdx + 1 < SCENES.length) return enterScene(sceneIdx + 1);
  // the round is over
  if (sceneTime <= 1) {
    if (audio) audio.sfx('fanfare');
    burstConfetti(width / 2, height * 0.3, 160, width / 1280);
    return setState('end');
  }
  sceneTime--;
  if (audio) audio.sfx('jingle');
  setState('interlude');
}

function drawCut(u) {
  // a quick bright card: what's next
  drawGingham(u);
  const last = sceneIdx + 1 >= SCENES.length;
  const s = easeOutBack(min(1, stateClock / 0.35));
  if (last) drawBouncy('done!', width / 2, height * 0.47, 110 * u * s, u);
  else {
    drawPill(`step ${sceneIdx + 2} of ${SCENES.length}`, width / 2, height * 0.33, 22 * u, u);
    drawBouncy(SCENES[sceneIdx + 1].caption + '!', width / 2, height * 0.5, 84 * u * s, u);
  }
  if (stateClock * 1000 >= CUT_MS) updateCutState();
}

function drawInterlude(u) {
  // between rounds: same dinner, one second less per step
  drawGingham(u);
  drawTomato(width * 0.18, height * 0.55 + bob(0) * 14 * u, 90 * u, 0);
  drawEgg(width * 0.82, height * 0.55 + bob(1.5) * 14 * u, 90 * u, 1.5);
  const round = START_TIME - sceneTime + 1;
  const s = easeOutBack(min(1, stateClock / 0.4));
  drawBouncy(`round ${round}!`, width / 2, height * 0.4, 110 * u * s, u);
  drawPill(`cook it again, ${sceneTime} second${sceneTime === 1 ? '' : 's'} a step`, width / 2, height * 0.4 + 100 * u, 24 * u, u);
  if (stateClock > 2.6) startDay();
}

function drawEnd(u) {
  // the dinner, with a ribbon and confetti
  const last = SCENES.length - 1;
  drawFrame(last, SCENES[last].n - 1, 1);
  noStroke(); fill(255, 246, 226, 90); rect(0, 0, width, height);
  if (random() < 0.15) burstConfetti(random(width), -10 * u, 4, u);

  const s = easeOutBack(min(1, stateClock / 0.5));
  drawRibbon(width / 2, height * 0.3, 760 * u * s, 130 * u * s, u);
  drawBouncy('dinner is served!', width / 2, height * 0.3 - 4 * u, 78 * u * s, u, true);
  if (stateClock > 1.2) {
    drawPill(`you cooked it ${ROUNDS} times!`, width / 2, height * 0.3 + 108 * u, 26 * u, u);
    drawPill('press space to cook again', width / 2, height * 0.8 + bob(0) * 6 * u, 22 * u, u, C.yolk);
  }
}

// ---------- input ----------

function keyPressed(e) {
  if (e && e.repeat) return false;
  initAudio();   // sound can only start after a key press

  if (state === 'end' && keyCode === SPACE && stateClock > 1.2) {
    sceneTime = START_TIME;
    titleHold = 0;
    confetti = [];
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

// ---------- drawing: keys, labels, timer ----------

function sceneKeyLayout(s, u) {
  const y = height - 120 * u;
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
    const next = i === nextIdx;
    const w = (k.wide ? 300 : 80) * u, h = 80 * u, depth = 8 * u;
    const y = k.y + (down ? depth - 3 * u : next ? bob(0) * 4 * u : 0);
    noStroke();
    fill(...C.brown); rect(k.x, k.y + depth, w, h, 18 * u);
    fill(...(next ? C.yolk : down ? [255, 232, 190] : C.white)); rect(k.x, y, w, h, 18 * u);
    noFill(); stroke(...C.brown); strokeWeight(4 * u); rect(k.x, y, w, h, 18 * u);
    noStroke(); fill(...C.brown); textAlign(CENTER, CENTER); textStyle(BOLD); textSize((k.wide ? 28 : 36) * u);
    text(keyLabel(k.code), k.x, y - 3 * u);
    textStyle(NORMAL);
  });
  rectMode(CORNER);
}

function drawStepLabel(s, u) {
  // "3  whisk" in a pill, top left
  textSize(24 * u); textStyle(BOLD);
  const label = s.caption;
  const w = textWidth(label) + 84 * u, h = 50 * u, x = 24 * u, y = 22 * u;
  noStroke(); fill(...C.brown); rect(x, y + 5 * u, w, h, h / 2);
  fill(...C.cream); rect(x, y, w, h, h / 2);
  fill(...C.red); circle(x + h / 2, y + h / 2, h - 12 * u);
  fill(...C.white); textAlign(CENTER, CENTER); textSize(20 * u);
  text(sceneIdx + 1, x + h / 2, y + h / 2 - 2 * u);
  fill(...C.brown); textAlign(LEFT, CENTER); textSize(24 * u);
  text(label, x + h + 4 * u, y + h / 2 - 2 * u);
  textStyle(NORMAL);
}

function drawTimer(u) {
  // a little pie that runs out, top right
  const left = max(0, sceneTime - sceneClock);
  const r = 40 * u, x = width - 24 * u - r, y = 22 * u + r;
  const hurry = left < 3;
  const pulse = hurry ? 1 + 0.08 * sin(clock * 18) : 1;
  noStroke(); fill(...C.brown); circle(x, y + 5 * u, r * 2 * pulse);
  fill(...C.cream); circle(x, y, r * 2 * pulse);
  fill(...(hurry ? C.red : C.green));
  arc(x, y, (r * 2 - 14 * u) * pulse, (r * 2 - 14 * u) * pulse, -HALF_PI, -HALF_PI + TWO_PI * (left / sceneTime), PIE);
  fill(...C.white); stroke(...C.brown); strokeWeight(5 * u); textStyle(BOLD);
  textAlign(CENTER, CENTER); textSize(32 * u);
  text(ceil(left), x, y - 2 * u);
  noStroke(); textStyle(NORMAL);
}

function drawShade(u) {
  // darken the bottom a little so the keys read over the photo
  const g = drawingContext.createLinearGradient(0, height * 0.65, 0, height);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.45)');
  drawingContext.fillStyle = g;
  drawingContext.fillRect(0, height * 0.65, width, height * 0.35);
}

// ---------- drawing: the cheerful bits ----------

function bob(phase) { return sin(clock * 5 + phase); }
function easeOutBack(t) { const c = 1.9; return 1 + (c + 1) * pow(t - 1, 3) + c * pow(t - 1, 2); }

function drawGingham(u) {
  // a red and cream checked tablecloth, drifting slowly
  background(...C.cream);
  const cell = 64 * u, off = (clock * 12 * u) % (cell * 2);
  noStroke(); fill(232, 68, 58, 45);
  for (let x = -cell * 2 + off; x < width; x += cell * 2) rect(x, 0, cell, height);
  for (let y = -cell * 2 + off; y < height; y += cell * 2) rect(0, y, width, cell);
}

function drawBouncy(str, x, y, size, u, white = false) {
  // each letter its own colour, bobbing in a wave, with a thick brown outline
  if (size <= 1) return;
  textSize(size); textStyle(BOLD); textAlign(LEFT, CENTER);
  const total = textWidth(str);
  let cx = x - total / 2;
  strokeJoin(ROUND);
  [...str].forEach((ch, i) => {
    const dy = sin(clock * 6 - i * 0.55) * size * 0.07;
    stroke(...C.brown); strokeWeight(size * 0.13);
    fill(...(white ? C.white : BOUNCE[i % BOUNCE.length]));
    text(ch, cx, y + dy);
    cx += textWidth(ch);
  });
  noStroke(); textStyle(NORMAL);
}

function drawPill(str, x, y, size, u, bg = C.white) {
  textSize(size); textStyle(BOLD);
  const w = textWidth(str) + size * 1.8, h = size * 2;
  rectMode(CENTER); noStroke();
  fill(...C.brown); rect(x, y + 4 * u, w, h, h / 2);
  fill(...bg); rect(x, y, w, h, h / 2);
  rectMode(CORNER);
  fill(...C.brown); textAlign(CENTER, CENTER);
  text(str, x, y - size * 0.08);
  textStyle(NORMAL);
}

function drawRibbon(x, y, w, h, u) {
  if (w <= 1) return;
  noStroke(); rectMode(CENTER);
  // tails
  fill(180, 40, 36);
  for (const side of [-1, 1]) {
    const tx = x + side * (w / 2 + h * 0.3);
    beginShape();
    vertex(tx - side * h * 0.5, y - h * 0.3);
    vertex(tx + side * h * 0.45, y - h * 0.3);
    vertex(tx + side * h * 0.2, y + h * 0.05);
    vertex(tx + side * h * 0.45, y + h * 0.4);
    vertex(tx - side * h * 0.5, y + h * 0.4);
    endShape(CLOSE);
  }
  fill(...C.brown); rect(x, y + 6 * u, w, h, 16 * u);
  fill(...C.red); rect(x, y, w, h, 16 * u);
  rectMode(CORNER);
}

function drawTomato(x, y, r, phase) {
  // a round, happy tomato
  const sq = 1 + 0.05 * sin(clock * 10 + phase);
  push(); translate(x, y); scale(1 / sq, sq);
  stroke(...C.brown); strokeWeight(r * 0.06);
  fill(...C.red); ellipse(0, 0, r * 2, r * 1.8);
  noStroke(); fill(255, 255, 255, 120); ellipse(-r * 0.45, -r * 0.4, r * 0.4, r * 0.25);
  // leaves
  fill(...C.green); stroke(...C.brown); strokeWeight(r * 0.04);
  for (let k = 0; k < 5; k++) {
    push(); translate(0, -r * 0.85); rotate(k * TWO_PI / 5 - HALF_PI); ellipse(r * 0.22, 0, r * 0.45, r * 0.16); pop();
  }
  drawFace(0, r * 0.15, r);
  pop();
}

function drawEgg(x, y, r, phase) {
  // a fried egg, wobbly white with a sunny yolk
  const sq = 1 + 0.05 * sin(clock * 10 + phase);
  push(); translate(x, y); scale(sq, 1 / sq);
  stroke(...C.brown); strokeWeight(r * 0.06); fill(...C.white);
  beginShape();
  for (let a = 0; a < TWO_PI; a += 0.3) {
    const rr = r * (1 + 0.12 * sin(a * 3 + 1) + 0.06 * sin(a * 5));
    curveVertex(cos(a) * rr * 1.1, sin(a) * rr * 0.85);
  }
  for (let a = 0; a < 0.9; a += 0.3) {
    const rr = r * (1 + 0.12 * sin(a * 3 + 1) + 0.06 * sin(a * 5));
    curveVertex(cos(a) * rr * 1.1, sin(a) * rr * 0.85);
  }
  endShape();
  fill(...C.yolk); circle(r * 0.05, -r * 0.05, r * 1.0);
  noStroke(); fill(255, 255, 255, 150); ellipse(-r * 0.15, -r * 0.28, r * 0.25, r * 0.15);
  drawFace(r * 0.05, 0, r * 0.75);
  pop();
}

function drawFace(x, y, r) {
  // dot eyes that blink, pink cheeks, a smile
  const blink = (clock % 3.2) < 0.12;
  noStroke(); fill(...C.brown);
  if (blink) { rectMode(CENTER); rect(x - r * 0.3, y, r * 0.18, r * 0.04); rect(x + r * 0.3, y, r * 0.18, r * 0.04); rectMode(CORNER); }
  else { ellipse(x - r * 0.3, y, r * 0.14, r * 0.18); ellipse(x + r * 0.3, y, r * 0.14, r * 0.18); }
  fill(...C.pink); ellipse(x - r * 0.52, y + r * 0.2, r * 0.22, r * 0.13); ellipse(x + r * 0.52, y + r * 0.2, r * 0.22, r * 0.13);
  noFill(); stroke(...C.brown); strokeWeight(r * 0.06);
  arc(x, y + r * 0.12, r * 0.3, r * 0.25, 0.2, PI - 0.2);
  noStroke();
}

function drawSparkles(u) {
  const spots = [[0.1, 0.18], [0.33, 0.12], [0.9, 0.2], [0.66, 0.1], [0.08, 0.82], [0.93, 0.8], [0.36, 0.6], [0.64, 0.62]];
  spots.forEach(([sx, sy], i) => {
    const s = (0.5 + 0.5 * sin(clock * 3 + i * 1.7)) * 22 * u;
    push(); translate(sx * width, sy * height); rotate(clock + i);
    noStroke(); fill(...BOUNCE[i % BOUNCE.length]);
    beginShape();
    for (let k = 0; k < 8; k++) { const rr = k % 2 ? s * 0.3 : s; vertex(cos(k * PI / 4) * rr, sin(k * PI / 4) * rr); }
    endShape(CLOSE);
    pop();
  });
}

function burstConfetti(x, y, count, u) {
  for (let i = 0; i < count; i++) {
    const a = random(TWO_PI), sp = random(150, 650) * u;
    confetti.push({ x, y, vx: cos(a) * sp, vy: sin(a) * sp - 300 * u, r: random(TWO_PI), vr: random(-8, 8),
                    c: BOUNCE[floor(random(BOUNCE.length))], w: random(8, 16) * u, life: random(2, 3.5) });
  }
}

function updateConfetti(dt, u) {
  noStroke(); rectMode(CENTER);
  for (const p of confetti) {
    p.vy += 900 * u * dt; p.vx *= 0.99;
    p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; p.life -= dt;
    push(); translate(p.x, p.y); rotate(p.r); fill(...p.c); rect(0, 0, p.w, p.w * 0.55); pop();
  }
  rectMode(CORNER);
  confetti = confetti.filter(p => p.life > 0 && p.y < height + 40);
}
