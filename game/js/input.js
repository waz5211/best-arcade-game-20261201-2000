// Keyboard + mouse input. One shared state object; the game loop reads it.
export const keys = Object.create(null);
export const mouse = { x: 480, y: 320, down: false, inside: false };

const GAME_KEYS = [
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ',
  'w', 'a', 's', 'd', 'W', 'A', 'S', 'D',
];

export function installInput(canvas) {
  window.addEventListener('keydown', (e) => {
    if (GAME_KEYS.includes(e.key)) e.preventDefault();
    keys[e.key] = true;
    if (e.key === ' ') keys['Space'] = true;
  });
  window.addEventListener('keyup', (e) => {
    keys[e.key] = false;
    if (e.key === ' ') keys['Space'] = false;
  });
  window.addEventListener('blur', () => {
    for (const k of Object.keys(keys)) keys[k] = false;
    mouse.down = false;
  });

  const track = (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * canvas.width;
    mouse.y = ((e.clientY - r.top) / r.height) * canvas.height;
    mouse.inside = true;
  };
  canvas.addEventListener('mousemove', track);
  canvas.addEventListener('mousedown', (e) => {
    track(e);
    mouse.down = true;
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });
  canvas.addEventListener('mouseleave', () => { mouse.inside = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

export function moveVector() {
  let x = 0;
  let y = 0;
  if (keys['a'] || keys['A'] || keys['ArrowLeft']) x -= 1;
  if (keys['d'] || keys['D'] || keys['ArrowRight']) x += 1;
  if (keys['w'] || keys['W'] || keys['ArrowUp']) y -= 1;
  if (keys['s'] || keys['S'] || keys['ArrowDown']) y += 1;
  if (x !== 0 && y !== 0) {
    const inv = 1 / Math.SQRT2;
    x *= inv;
    y *= inv;
  }
  return { x, y };
}

export function firing() {
  return mouse.down || keys['Space'];
}

export function dashPressed() {
  return keys['Shift'];
}

export function consumeKey(key) {
  if (keys[key]) {
    keys[key] = false;
    return true;
  }
  return false;
}
