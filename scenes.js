// The scenes, in order. Used by the game (sketch.js) and the review page (review.html).
//
// caption - the words in the top-left corner
// type    - how the keys work:
//   hold  - hold every key in `keys` together; footage plays while held
//   swing - hold the key to play forward; let go and it plays backward (a door closing)
//   alt   - alternate between the keys (← → ← →); each switch plays a little more
//   tap   - press the key again and again; each press plays a little more
//   seq   - press the keys in order, round and round; each right key plays a little more
// keys    - key codes (use K('E') for letters, or the KEY_… names below)
// clip    - where this scene's footage starts and ends in My Movie 2.mp4, in seconds
//           (the frames in assets/frames/sNN were cut from this range)
// sfx     - sound for each right key press (see sfx.js); holdSfx repeats while a hold scene plays;
//           endSfx plays once when the footage reaches its end; sizzle = how loud the pan sizzles (0..1)
// beats   - optional, for seq scenes: each right key plays exactly to the next of these frames
//           (positions in this scene's SCENE_FRAMES list, counted from 0), so each key is one action
//
// Which frames each scene actually plays is in frames.js (SCENE_FRAMES).

// (named KEY_… so they don't clash with p5's own LEFT / RIGHT / UP / DOWN constants)
const KEY_UP = 38, KEY_DOWN = 40, KEY_LEFT = 37, KEY_RIGHT = 39, SPACE = 32;
const K = c => c.charCodeAt(0);

const SCENES = [
  { caption: 'open the fridge',       type: 'swing', keys: [KEY_UP],                                     clip: [0, 16], sfx: 'door' },
  { caption: 'two eggs',              type: 'seq',   keys: [K('E'), K('G'), K('G')],                     clip: [16, 22], sfx: 'crack' },
  { caption: 'whisk',                 type: 'alt',   keys: [KEY_LEFT, KEY_RIGHT],                        clip: [22, 46], sfx: 'whisk' },
  { caption: 'chop the spring onion', type: 'tap',   keys: [K('C')],                                     clip: [46, 77], sfx: 'chop' },
  { caption: 'slice the tomato',      type: 'seq',   keys: [K('T'), K('O'), K('M'), K('A'), K('T'), K('O')], clip: [77, 107],
    beats: [12, 27, 38, 43, 51, 60], sfx: 'slice' },   // the six knife cuts through the first tomato, one per letter
  { caption: 'oil in the pan',        type: 'seq',   keys: [K('O'), K('I'), K('L')],                     clip: [107, 127], sfx: 'glug', sizzle: 0.3 },
  { caption: 'scramble',              type: 'tap',   keys: [SPACE],                                      clip: [127, 153], sfx: 'scrape', sizzle: 1 },
  { caption: 'the onion sizzles',     type: 'hold',  keys: [K('S')],                                     clip: [153, 171], sizzle: 1 },
  { caption: 'stir, and stir',        type: 'seq',   keys: [KEY_UP, KEY_RIGHT, KEY_DOWN, KEY_LEFT],      clip: [171, 208], sfx: 'scrape', sizzle: 1 },
  { caption: 'everything together',   type: 'hold',  keys: [KEY_LEFT, KEY_RIGHT],                        clip: [208, 223], holdSfx: 'scrape', sizzle: 1 },
  { caption: 'dinner',                type: 'hold',  keys: [SPACE],                                      clip: [223, 240.4], endSfx: 'ding' },
];

const FPS = 8;          // frames per second of footage (must match how the frames were extracted)
const START_TIME = 10;  // seconds per scene on the first day

function keyLabel(c) {
  return { 38: '↑', 40: '↓', 37: '←', 39: '→', 32: 'space' }[c] || String.fromCharCode(c);
}
