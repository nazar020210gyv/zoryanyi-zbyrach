// Boss Brawl — версія 0.1 (прототип)
// FR-1: герой бігає (← → / A D) і стрибає (Space / W / ↑) з гравітацією в межах арени.
// FR-2: герой стріляє (J / X) у напрямку погляду; влучання в манекен рахуються (Hits).

(() => {
  'use strict';

  // ---------- Налаштування ----------
  const CONFIG = {
    groundY: 390,          // висота підлоги (верх землі)
    gravity: 2000,         // пікс/с² — прискорення вниз
    heroSpeed: 280,        // пікс/с — швидкість бігу
    jumpSpeed: 760,        // пікс/с — початкова швидкість стрибка вгору
    bulletSpeed: 650,      // пікс/с
    fireCooldown: 0.18,    // с — мінімальна пауза між пострілами
    maxFrameTime: 0.05,    // с — обмеження кроку часу (якщо вкладка «заснула»)
  };

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  // ---------- Стан гри ----------
  const state = {
    hero: {
      x: 120, y: CONFIG.groundY - 48, // лівий верхній кут
      w: 32, h: 48,
      vx: 0, vy: 0,                  // швидкість
      onGround: true,
      facing: 1,                     // 1 — праворуч, -1 — ліворуч
      fireTimer: 0,                  // скільки ще чекати до наступного пострілу
    },
    bullets: [],                     // { x, y, w, h, vx }
    dummy: { x: 620, y: CONFIG.groundY - 90, w: 50, h: 90, flash: 0 },
    hits: 0,
    time: 0,
  };

  // ---------- Керування ----------
  // event.code — фізична клавіша, тому A/D/J/X працюють за будь-якої розкладки.
  const KEYS = {
    left: ['ArrowLeft', 'KeyA'],
    right: ['ArrowRight', 'KeyD'],
    jump: ['Space', 'KeyW', 'ArrowUp'],
    shoot: ['KeyJ', 'KeyX'],
  };
  const GAME_KEYS = new Set(Object.values(KEYS).flat());
  const pressed = new Set();

  window.addEventListener('keydown', (e) => {
    if (!GAME_KEYS.has(e.code)) return;
    pressed.add(e.code);
    e.preventDefault(); // стрілки і пробіл не прокручують сторінку
  });
  window.addEventListener('keyup', (e) => pressed.delete(e.code));
  window.addEventListener('blur', () => pressed.clear()); // втрата фокусу — відпускаємо все

  const isDown = (action) => KEYS[action].some((k) => pressed.has(k));

  // Перетин двох прямокутників (AABB).
  const overlaps = (a, b) =>
    a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  // ---------- Логіка героя ----------
  function updateHero(dt) {
    const hero = state.hero;

    // Біг: напрямок від натиснутих клавіш.
    let dir = 0;
    if (isDown('left')) dir -= 1;
    if (isDown('right')) dir += 1;
    hero.vx = dir * CONFIG.heroSpeed;
    if (dir !== 0) hero.facing = dir;

    // Стрибок лише з землі (подвійного стрибка немає).
    if (isDown('jump') && hero.onGround) {
      hero.vy = -CONFIG.jumpSpeed;
      hero.onGround = false;
    }

    // Гравітація і переміщення.
    hero.vy += CONFIG.gravity * dt;
    hero.x += hero.vx * dt;
    hero.y += hero.vy * dt;

    // Підлога.
    if (hero.y + hero.h >= CONFIG.groundY) {
      hero.y = CONFIG.groundY - hero.h;
      hero.vy = 0;
      hero.onGround = true;
    }

    // FR-1: межі арени.
    hero.x = Math.max(0, Math.min(W - hero.w, hero.x));

    // FR-2: стрільба з перезарядкою.
    hero.fireTimer = Math.max(0, hero.fireTimer - dt);
    if (isDown('shoot') && hero.fireTimer === 0) {
      shoot();
      hero.fireTimer = CONFIG.fireCooldown;
    }
  }

  function shoot() {
    const hero = state.hero;
    const w = 14, h = 6;
    state.bullets.push({
      x: hero.facing === 1 ? hero.x + hero.w : hero.x - w, // з «руки» героя
      y: hero.y + 20,
      w, h,
      vx: hero.facing * CONFIG.bulletSpeed,
    });
  }

  // ---------- Снаряди і манекен ----------
  function updateBullets(dt) {
    const dummy = state.dummy;
    dummy.flash = Math.max(0, dummy.flash - dt);

    for (const b of state.bullets) b.x += b.vx * dt;

    state.bullets = state.bullets.filter((b) => {
      if (overlaps(b, dummy)) {
        state.hits += 1;      // FR-2: влучання рахується
        dummy.flash = 0.1;    // манекен коротко «блимає»
        return false;         // снаряд зникає
      }
      return b.x + b.w > 0 && b.x < W; // видаляємо снаряди за межами арени
    });
  }

  function update(dt) {
    state.time += dt;
    updateHero(dt);
    updateBullets(dt);
  }

  // ---------- Малювання ----------
  function drawArena() {
    // Небо з «плівковим» відтінком.
    const sky = ctx.createLinearGradient(0, 0, 0, CONFIG.groundY);
    sky.addColorStop(0, '#f7e7c3');
    sky.addColorStop(1, '#e8c98f');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, CONFIG.groundY);

    // Підлога.
    ctx.fillStyle = '#7a4a2a';
    ctx.fillRect(0, CONFIG.groundY, W, H - CONFIG.groundY);
    ctx.fillStyle = '#5c361d';
    for (let x = 0; x < W; x += 40) ctx.fillRect(x, CONFIG.groundY, 20, 6);
  }

  function drawHero() {
    const { x, y, w, h, facing } = state.hero;
    const cx = x + w / 2;

    // Тіло.
    ctx.fillStyle = '#d94f3d';
    ctx.fillRect(x + 4, y + 18, w - 8, h - 26);
    // Ноги.
    ctx.fillStyle = '#2b2b2b';
    ctx.fillRect(x + 6, y + h - 10, 8, 10);
    ctx.fillRect(x + w - 14, y + h - 10, 8, 10);
    // Голова.
    ctx.fillStyle = '#fbe3c4';
    ctx.beginPath();
    ctx.arc(cx, y + 12, 12, 0, Math.PI * 2);
    ctx.fill();
    // Кепка козирком у бік погляду.
    ctx.fillStyle = '#2f5fd0';
    ctx.fillRect(cx - 12, y - 1, 24, 7);
    ctx.fillRect(facing === 1 ? cx + 6 : cx - 18, y + 3, 12, 4);
    // Око.
    ctx.fillStyle = '#111';
    ctx.fillRect(cx + facing * 5 - 2, y + 11, 3, 4);
  }

  function drawDummy() {
    const { x, y, w, h, flash } = state.dummy;
    // Стійка.
    ctx.fillStyle = '#6b4a2b';
    ctx.fillRect(x + w / 2 - 4, y + h - 30, 8, 30);
    // Мішок (при влучанні — білий).
    ctx.fillStyle = flash > 0 ? '#ffffff' : '#c9a86a';
    ctx.fillRect(x, y, w, h - 30);
    // Мішень.
    ctx.strokeStyle = '#b3261e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x + w / 2, y + 30, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + w / 2, y + 30, 5, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawBullets() {
    ctx.fillStyle = '#ff8c1a';
    for (const b of state.bullets) ctx.fillRect(b.x, b.y, b.w, b.h);
  }

  function drawHud() {
    ctx.fillStyle = '#3b2a1e';
    ctx.font = 'bold 22px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Hits: ${state.hits}`, 14, 12);
    ctx.textAlign = 'right';
    ctx.font = '16px "Segoe UI", sans-serif';
    ctx.fillText('TRAINING ROOM — v0.1', W - 14, 16);
  }

  function render() {
    drawArena();
    drawDummy();
    drawHero();
    drawBullets();
    drawHud();
  }

  // ---------- Ігровий цикл ----------
  // NFR-3: усі рухи множаться на dt (секунди між кадрами).
  let lastTime = performance.now();

  function frame(now) {
    const dt = Math.min((now - lastTime) / 1000, CONFIG.maxFrameTime);
    lastTime = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);

  // Доступ до стану для налагодження і тестів у консолі браузера.
  window.bossBrawl = { state, CONFIG, update };
})();
