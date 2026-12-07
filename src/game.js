// DANGEN MASTERS — версія 0.1 (прототип)
// FR-1: головне меню з назвою, анімованим фоном і кнопкою START (клік / Enter).
// FR-2: герой на арені — біг, стрибок, стрільба з анімаціями, частинками і звуками;
//       тренувальний робот-манекен рахує влучання (HITS).

(() => {
  'use strict';

  // ============================================================
  //  Налаштування
  // ============================================================
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const W = canvas.width;   // 960
  const H = canvas.height;  // 540
  const GROUND = 468;       // y верхнього краю підлоги

  const CONFIG = {
    gravity: 2100,        // пікс/с²
    heroSpeed: 300,       // пікс/с
    jumpSpeed: 820,       // пікс/с
    bulletSpeed: 760,     // пікс/с
    fireCooldown: 0.16,   // с між пострілами
    maxFrameTime: 0.05,   // с — обмеження кроку, якщо вкладка «заснула»
  };

  // ============================================================
  //  Утиліти
  // ============================================================
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const overlaps = (a, b) =>
    a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // ============================================================
  //  Звук: синтез через Web Audio API (без аудіофайлів)
  // ============================================================
  const Sound = (() => {
    let ac = null;
    let master = null;
    let muted = false;

    // Браузер дозволяє звук лише після дії користувача — тому створюємо контекст ліниво.
    function ensure() {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ac = new AC();
        master = ac.createGain();
        master.gain.value = 0.22;
        master.connect(ac.destination);
      }
      if (ac.state === 'suspended') ac.resume();
      return ac;
    }

    // Короткий тон зі зміною частоти (свист, «піу», «бум»).
    function tone({ freq = 440, to = freq, dur = 0.1, type = 'square', vol = 0.5 }) {
      const a = ensure();
      if (!a || muted) return;
      const t = a.currentTime;
      const osc = a.createOscillator();
      const gain = a.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + dur);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain).connect(master);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }

    // Шум (удари, вибухи), що затухає.
    function noise({ dur = 0.15, vol = 0.5, freq = 1200 }) {
      const a = ensure();
      if (!a || muted) return;
      const len = Math.floor(a.sampleRate * dur);
      const buffer = a.createBuffer(1, len, a.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = a.createBufferSource();
      src.buffer = buffer;
      const filter = a.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = freq;
      const gain = a.createGain();
      gain.gain.value = vol;
      src.connect(filter).connect(gain).connect(master);
      src.start();
    }

    return {
      unlock: ensure,
      shoot: () => tone({ freq: 920, to: 420, dur: 0.08, type: 'square', vol: 0.22 }),
      hit: () => { noise({ dur: 0.12, vol: 0.55, freq: 2000 }); tone({ freq: 240, to: 90, dur: 0.12, type: 'triangle', vol: 0.4 }); },
      jump: () => tone({ freq: 280, to: 720, dur: 0.16, type: 'sine', vol: 0.35 }),
      land: () => noise({ dur: 0.07, vol: 0.3, freq: 500 }),
      click: () => { tone({ freq: 520, to: 1040, dur: 0.12, type: 'triangle', vol: 0.4 }); tone({ freq: 780, to: 1560, dur: 0.18, type: 'sine', vol: 0.2 }); },
    };
  })();

  // ============================================================
  //  Ефекти: частинки, спливаючий текст, тремтіння екрана
  // ============================================================
  const particles = [];
  const floaters = [];
  let shake = 0;

  function burst(x, y, opts = {}) {
    const {
      count = 12, colors = ['#ffffff'], speed = [80, 260], life = [0.3, 0.7],
      size = [2, 5], gravity = 600, angle = 0, spread = Math.PI * 2,
    } = opts;
    for (let i = 0; i < count; i++) {
      const a = angle + rand(-spread / 2, spread / 2);
      const s = rand(speed[0], speed[1]);
      const l = rand(life[0], life[1]);
      particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: l, max: l, size: rand(size[0], size[1]), color: pick(colors), gravity,
      });
    }
  }

  function floatText(x, y, text, color = '#ffe066') {
    floaters.push({ x, y, text, color, life: 0.8, max: 0.8 });
  }

  function addShake(amount) { shake = Math.max(shake, amount); }

  function updateEffects(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i];
      f.life -= dt;
      f.y -= 50 * dt;
      if (f.life <= 0) floaters.splice(i, 1);
    }
    shake = Math.max(0, shake - 40 * dt);
  }

  function drawEffects() {
    for (const p of particles) {
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 22px Impact, "Arial Black", sans-serif';
    for (const f of floaters) {
      ctx.globalAlpha = clamp(f.life / f.max, 0, 1);
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#1a0a2a';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  // ============================================================
  //  Фон арени: статичну частину малюємо один раз в окреме полотно
  // ============================================================
  const background = (() => {
    const bg = document.createElement('canvas');
    bg.width = W;
    bg.height = H;
    const g = bg.getContext('2d');

    // Небо.
    const sky = g.createLinearGradient(0, 0, 0, GROUND);
    sky.addColorStop(0, '#120a24');
    sky.addColorStop(0.6, '#2a1546');
    sky.addColorStop(1, '#4a2160');
    g.fillStyle = sky;
    g.fillRect(0, 0, W, GROUND);

    // Місяць зі світінням.
    const glow = g.createRadialGradient(760, 120, 10, 760, 120, 180);
    glow.addColorStop(0, 'rgba(255, 220, 170, 0.55)');
    glow.addColorStop(1, 'rgba(255, 220, 170, 0)');
    g.fillStyle = glow;
    g.fillRect(560, 0, 400, 320);
    g.fillStyle = '#ffe2b8';
    g.beginPath();
    g.arc(760, 120, 46, 0, Math.PI * 2);
    g.fill();

    // Далекі вежі (силуети).
    g.fillStyle = '#1b0f30';
    for (let i = 0; i < 9; i++) {
      const x = i * 115 - 20;
      const h = 140 + ((i * 53) % 90);
      g.fillRect(x, GROUND - h, 70, h);
      g.beginPath();
      g.moveTo(x - 8, GROUND - h);
      g.lineTo(x + 35, GROUND - h - 40);
      g.lineTo(x + 78, GROUND - h);
      g.fill();
    }

    // Колони переднього плану з прапорами.
    for (const x of [40, 880]) {
      const col = g.createLinearGradient(x, 0, x + 44, 0);
      col.addColorStop(0, '#2d1d47');
      col.addColorStop(0.5, '#4b3470');
      col.addColorStop(1, '#22143a');
      g.fillStyle = col;
      g.fillRect(x, 60, 44, GROUND - 60);
      g.fillStyle = '#5c4387';
      g.fillRect(x - 8, 52, 60, 14);
      // Прапор з емблемою «DM».
      g.fillStyle = '#7a1630';
      g.beginPath();
      g.moveTo(x + 2, 80);
      g.lineTo(x + 42, 80);
      g.lineTo(x + 42, 190);
      g.lineTo(x + 22, 172);
      g.lineTo(x + 2, 190);
      g.closePath();
      g.fill();
      g.fillStyle = '#ffcf5a';
      g.font = 'bold 18px Impact, sans-serif';
      g.textAlign = 'center';
      g.fillText('DM', x + 22, 130);
    }

    // Підлога: камінь з плитами і світною кромкою.
    const floor = g.createLinearGradient(0, GROUND, 0, H);
    floor.addColorStop(0, '#3a2653');
    floor.addColorStop(1, '#140b22');
    g.fillStyle = floor;
    g.fillRect(0, GROUND, W, H - GROUND);
    g.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    g.lineWidth = 2;
    for (let x = 0; x <= W; x += 64) {
      g.beginPath();
      g.moveTo(x, GROUND);
      g.lineTo(x - 30, H);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(0, GROUND + 34);
    g.lineTo(W, GROUND + 34);
    g.stroke();
    g.fillStyle = '#b07cff';
    g.fillRect(0, GROUND - 2, W, 3);
    g.fillStyle = 'rgba(176, 124, 255, 0.25)';
    g.fillRect(0, GROUND - 6, W, 4);

    return bg;
  })();

  // Пилинки, що повільно летять угору (анімована частина фону).
  const motes = Array.from({ length: 45 }, () => ({
    x: rand(0, W), y: rand(0, GROUND), r: rand(0.8, 2.2), speed: rand(8, 26), phase: rand(0, 6),
  }));

  function drawBackground(time) {
    ctx.drawImage(background, 0, 0);
    ctx.fillStyle = 'rgba(255, 210, 160, 0.55)';
    for (const m of motes) {
      const y = ((m.y - time * m.speed) % GROUND + GROUND) % GROUND;
      const x = m.x + Math.sin(time + m.phase) * 8;
      ctx.beginPath();
      ctx.arc(x, y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ============================================================
  //  Стан гри
  // ============================================================
  const game = {
    scene: 'menu',   // 'menu' | 'fight'
    time: 0,
    hits: 0,
    hero: null,
    bullets: [],
    dummy: null,
  };

  function createHero() {
    return {
      x: 180, y: GROUND - 56, w: 36, h: 56,
      vx: 0, vy: 0, onGround: true, facing: 1,
      fireTimer: 0, runPhase: 0, squash: 0, recoil: 0, muzzle: 0,
    };
  }

  function createDummy() {
    return { x: 700, y: GROUND - 130, w: 70, h: 130, angle: 0, spin: 0, flash: 0 };
  }

  function startFight() {
    Sound.unlock();
    Sound.click();
    game.scene = 'fight';
    game.hits = 0;
    game.bullets = [];
    game.hero = createHero();
    game.dummy = createDummy();
    particles.length = 0;
    floaters.length = 0;
  }

  // ============================================================
  //  Керування: клавіатура (event.code — за будь-якої розкладки) і миша
  // ============================================================
  const KEYS = {
    left: ['ArrowLeft', 'KeyA'],
    right: ['ArrowRight', 'KeyD'],
    jump: ['Space', 'KeyW', 'ArrowUp'],
    shoot: ['KeyJ', 'KeyX'],
    start: ['Enter', 'NumpadEnter'],
  };
  const GAME_KEYS = new Set(Object.values(KEYS).flat());
  const pressed = new Set();
  const mouse = { x: 0, y: 0, down: false };

  const isDown = (action) => KEYS[action].some((k) => pressed.has(k));

  window.addEventListener('keydown', (e) => {
    if (!GAME_KEYS.has(e.code)) return;
    e.preventDefault(); // стрілки і пробіл не прокручують сторінку
    Sound.unlock();
    pressed.add(e.code);
    if (game.scene === 'menu' && KEYS.start.includes(e.code)) startFight();
  });
  window.addEventListener('keyup', (e) => pressed.delete(e.code));
  window.addEventListener('blur', () => { pressed.clear(); mouse.down = false; });

  // Координати миші переводимо в систему canvas (полотно масштабується CSS).
  function toCanvas(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) * W) / rect.width;
    mouse.y = ((e.clientY - rect.top) * H) / rect.height;
  }

  const START_BUTTON = { x: W / 2 - 130, y: 318, w: 260, h: 66 };
  const overButton = () =>
    mouse.x >= START_BUTTON.x && mouse.x <= START_BUTTON.x + START_BUTTON.w &&
    mouse.y >= START_BUTTON.y && mouse.y <= START_BUTTON.y + START_BUTTON.h;

  canvas.addEventListener('mousemove', toCanvas);
  canvas.addEventListener('mousedown', (e) => {
    toCanvas(e);
    Sound.unlock();
    if (game.scene === 'menu') {
      if (overButton()) startFight();
    } else {
      mouse.down = true;
    }
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });

  // ============================================================
  //  Логіка бою
  // ============================================================
  function updateHero(dt) {
    const hero = game.hero;
    const wasOnGround = hero.onGround;

    let dir = 0;
    if (isDown('left')) dir -= 1;
    if (isDown('right')) dir += 1;
    hero.vx = dir * CONFIG.heroSpeed;
    if (dir !== 0) hero.facing = dir;

    // Стрибок лише з землі.
    if (isDown('jump') && hero.onGround) {
      hero.vy = -CONFIG.jumpSpeed;
      hero.onGround = false;
      hero.squash = -0.25; // витягування вгору
      Sound.jump();
      burst(hero.x + hero.w / 2, GROUND, { count: 8, colors: ['#c9a6ff', '#8a68c9'], speed: [40, 140], angle: -Math.PI / 2, spread: Math.PI, gravity: 400 });
    }

    hero.vy += CONFIG.gravity * dt;
    hero.x += hero.vx * dt;
    hero.y += hero.vy * dt;

    if (hero.y + hero.h >= GROUND) {
      hero.y = GROUND - hero.h;
      hero.vy = 0;
      hero.onGround = true;
      if (!wasOnGround) { // приземлення
        hero.squash = 0.3;
        Sound.land();
        burst(hero.x + hero.w / 2, GROUND, { count: 10, colors: ['#c9a6ff', '#8a68c9'], speed: [60, 180], angle: -Math.PI / 2, spread: Math.PI, gravity: 500 });
      }
    }

    // Межі арени.
    hero.x = clamp(hero.x, 0, W - hero.w);

    // Анімаційні таймери.
    hero.runPhase = dir !== 0 && hero.onGround ? hero.runPhase + dt * 14 : 0;
    hero.squash += (0 - hero.squash) * Math.min(1, dt * 12);
    hero.recoil = Math.max(0, hero.recoil - dt * 8);
    hero.muzzle = Math.max(0, hero.muzzle - dt);

    // Стрільба з перезарядкою.
    hero.fireTimer = Math.max(0, hero.fireTimer - dt);
    if ((isDown('shoot') || mouse.down) && hero.fireTimer === 0) {
      shoot();
      hero.fireTimer = CONFIG.fireCooldown;
    }
  }

  // Кінчик бластера — звідси вилітають снаряди.
  const gunTip = (hero) => ({
    x: hero.x + hero.w / 2 + hero.facing * 34,
    y: hero.y + 24,
  });

  function shoot() {
    const hero = game.hero;
    const tip = gunTip(hero);
    const r = 7;
    game.bullets.push({ x: tip.x - r, y: tip.y - r, w: r * 2, h: r * 2, vx: hero.facing * CONFIG.bulletSpeed, trail: [] });
    hero.recoil = 1;
    hero.muzzle = 0.06;
    Sound.shoot();
    burst(tip.x, tip.y, { count: 5, colors: ['#bffcff', '#58e1ff'], speed: [60, 200], angle: hero.facing === 1 ? 0 : Math.PI, spread: 0.9, life: [0.1, 0.25], gravity: 0 });
  }

  function updateBullets(dt) {
    const dummy = game.dummy;
    for (let i = game.bullets.length - 1; i >= 0; i--) {
      const b = game.bullets[i];
      b.trail.push({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
      if (b.trail.length > 7) b.trail.shift();
      b.x += b.vx * dt;

      if (overlaps(b, dummy)) {
        game.hits += 1;
        const cx = b.vx > 0 ? b.x + b.w : b.x;
        const cy = b.y + b.h / 2;
        dummy.flash = 0.08;
        dummy.spin += Math.sign(b.vx) * 3.2; // робот хитається від удару
        burst(cx, cy, { count: 14, colors: ['#fff3b0', '#ffb347', '#ff6b3d'], speed: [100, 320], life: [0.2, 0.5], gravity: 700 });
        floatText(cx, cy - 20, '+1');
        addShake(4);
        Sound.hit();
        game.bullets.splice(i, 1);
        continue;
      }
      if (b.x + b.w < 0 || b.x > W) game.bullets.splice(i, 1); // за межами арени
    }
  }

  function updateDummy(dt) {
    const d = game.dummy;
    // «Пружина»: кут повертається до 0 з затуханням.
    d.spin += (-d.angle * 70 - d.spin * 7) * dt;
    d.angle += d.spin * dt;
    d.flash = Math.max(0, d.flash - dt);
  }

  function update(dt) {
    game.time += dt;
    updateEffects(dt);
    if (game.scene === 'menu') {
      // Іскри в меню піднімаються від підлоги.
      if (Math.random() < dt * 30) {
        burst(rand(0, W), GROUND, { count: 1, colors: ['#ffb347', '#ff6b3d', '#ffd36e'], speed: [40, 120], angle: -Math.PI / 2, spread: 0.6, life: [1.2, 2.4], size: [2, 4], gravity: -20 });
      }
      return;
    }
    updateHero(dt);
    updateBullets(dt);
    updateDummy(dt);
  }

  // ============================================================
  //  Малювання персонажів
  // ============================================================
  function drawHero(hero) {
    const cx = hero.x + hero.w / 2;
    const by = hero.y + hero.h;

    // Тінь на підлозі (менша, коли герой у повітрі).
    const lift = clamp((GROUND - by) / 200, 0, 1);
    ctx.fillStyle = `rgba(0, 0, 0, ${0.35 * (1 - lift * 0.6)})`;
    ctx.beginPath();
    ctx.ellipse(cx, GROUND + 3, 22 * (1 - lift * 0.5), 6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(cx, by);
    ctx.scale((1 + hero.squash) * hero.facing, 1 - hero.squash); // сплющення/витягування + напрямок
    const t = game.time;
    const legSwing = Math.sin(hero.runPhase) * 7;
    const bob = hero.onGround ? Math.abs(Math.sin(hero.runPhase)) * -2 : 0;

    // Ноги.
    ctx.fillStyle = '#1f1638';
    if (hero.onGround) {
      ctx.fillRect(-11 + legSwing, -18, 9, 18);
      ctx.fillRect(2 - legSwing, -18, 9, 18);
    } else {
      ctx.fillRect(-12, -20, 9, 14); // у стрибку ноги підібгані
      ctx.fillRect(3, -17, 9, 12);
    }
    // Чоботи.
    ctx.fillStyle = '#ffb347';
    if (hero.onGround) {
      ctx.fillRect(-12 + legSwing, -5, 12, 5);
      ctx.fillRect(1 - legSwing, -5, 12, 5);
    }

    ctx.translate(0, bob);

    // Шарф, що майорить позаду.
    ctx.fillStyle = '#ff3d5a';
    ctx.beginPath();
    ctx.moveTo(-6, -46);
    for (let i = 1; i <= 4; i++) {
      ctx.lineTo(-6 - i * 7, -46 + Math.sin(t * 12 + i) * 3 + i * 1.5);
    }
    ctx.lineTo(-30, -40);
    ctx.lineTo(-6, -40);
    ctx.closePath();
    ctx.fill();

    // Тулуб (куртка).
    const jacket = ctx.createLinearGradient(0, -48, 0, -16);
    jacket.addColorStop(0, '#4f8dff');
    jacket.addColorStop(1, '#2a4fb8');
    ctx.fillStyle = jacket;
    roundRect(-14, -48, 28, 32, 7);
    ctx.fill();
    ctx.fillStyle = '#ffcf5a'; // пояс
    ctx.fillRect(-14, -22, 28, 4);

    // Голова.
    ctx.fillStyle = '#ffd7b0';
    ctx.beginPath();
    ctx.arc(0, -58, 13, 0, Math.PI * 2);
    ctx.fill();
    // Волосся.
    ctx.fillStyle = '#2b1a12';
    ctx.beginPath();
    ctx.arc(-1, -62, 13, Math.PI * 0.95, Math.PI * 2.1);
    ctx.fill();
    // Пов'язка.
    ctx.fillStyle = '#ff3d5a';
    ctx.fillRect(-13, -64, 26, 5);
    // Око.
    ctx.fillStyle = '#fff';
    ctx.fillRect(4, -60, 6, 6);
    ctx.fillStyle = '#121';
    ctx.fillRect(7, -59, 3, 4);

    // Рука з бластером (віддача зсуває назад).
    const kick = -hero.recoil * 5;
    ctx.fillStyle = '#ffd7b0';
    ctx.fillRect(6 + kick, -38, 10, 7);
    ctx.fillStyle = '#3b3f52';
    roundRect(14 + kick, -41, 20, 11, 3);
    ctx.fill();
    ctx.fillStyle = '#58e1ff';
    ctx.fillRect(30 + kick, -38, 5, 5);

    // Спалах пострілу.
    if (hero.muzzle > 0) {
      ctx.fillStyle = '#e8feff';
      ctx.beginPath();
      ctx.arc(38, -35, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawDummy(d) {
    const baseX = d.x + d.w / 2;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(baseX, GROUND + 3, 40, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(baseX, GROUND);
    ctx.rotate(d.angle * 0.12);
    // Пружина-стійка.
    ctx.strokeStyle = '#8c8fa6';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i <= 6; i++) ctx.lineTo(i % 2 ? 7 : -7, -i * 6);
    ctx.stroke();
    ctx.fillStyle = '#3b3f52';
    ctx.fillRect(-26, -6, 52, 8);

    // Корпус робота.
    const body = ctx.createLinearGradient(-35, 0, 35, 0);
    body.addColorStop(0, '#6d7287');
    body.addColorStop(0.5, '#b4b9cc');
    body.addColorStop(1, '#5c6075');
    ctx.fillStyle = d.flash > 0 ? '#ffffff' : body;
    roundRect(-35, -130, 70, 92, 16);
    ctx.fill();
    // Мішень.
    for (const [r, c] of [[24, '#e8364f'], [16, '#ffffff'], [8, '#e8364f']]) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(0, -84, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Око-сенсор, що блимає.
    ctx.fillStyle = Math.sin(game.time * 6) > 0 ? '#58e1ff' : '#1f5d75';
    ctx.fillRect(-10, -124, 20, 6);
    // Антена.
    ctx.strokeStyle = '#8c8fa6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -130);
    ctx.lineTo(0, -146);
    ctx.stroke();
    ctx.fillStyle = '#ff6b3d';
    ctx.beginPath();
    ctx.arc(0, -148, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Табличка.
    ctx.fillStyle = '#ffcf5a';
    ctx.font = 'bold 12px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TRAINING BOT', baseX, GROUND + 24);
  }

  function drawBullets() {
    ctx.save();
    for (const b of game.bullets) {
      // Слід.
      b.trail.forEach((p, i) => {
        ctx.globalAlpha = (i + 1) / b.trail.length * 0.35;
        ctx.fillStyle = '#58e1ff';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3 + i * 0.6, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
      ctx.shadowColor = '#58e1ff';
      ctx.shadowBlur = 16;
      ctx.fillStyle = '#bffcff';
      ctx.beginPath();
      ctx.arc(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(b.x + b.w / 2, b.y + b.h / 2, b.w / 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // ============================================================
  //  Інтерфейс: меню і HUD
  // ============================================================
  function drawTitle(text, x, y, size) {
    ctx.save();
    ctx.font = `${size}px Impact, "Arial Black", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const grad = ctx.createLinearGradient(0, y - size / 2, 0, y + size / 2);
    grad.addColorStop(0, '#fff2b3');
    grad.addColorStop(0.5, '#ffb347');
    grad.addColorStop(1, '#e0452b');
    ctx.lineJoin = 'round';
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#2a0f1f';
    ctx.strokeText(text, x, y + 5);
    ctx.shadowColor = 'rgba(255, 120, 40, 0.8)';
    ctx.shadowBlur = 28;
    ctx.fillStyle = grad;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function drawMenu() {
    // Затемнення фону.
    ctx.fillStyle = 'rgba(8, 4, 18, 0.55)';
    ctx.fillRect(0, 0, W, H);
    drawEffects(); // іскри

    const bobY = Math.sin(game.time * 2) * 6;
    drawTitle('DANGEN MASTERS', W / 2, 170 + bobY, 92);

    ctx.fillStyle = '#d9c8ff';
    ctx.font = 'bold 18px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('A   B O S S   R U S H', W / 2, 238);

    // Кнопка START.
    const b = START_BUTTON;
    const hover = overButton();
    const pulse = 0.5 + Math.sin(game.time * 4) * 0.5;
    ctx.save();
    ctx.shadowColor = '#ff6b3d';
    ctx.shadowBlur = hover ? 34 : 14 + pulse * 12;
    const bg = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
    bg.addColorStop(0, hover ? '#ff8a4c' : '#ff6b3d');
    bg.addColorStop(1, hover ? '#c2321f' : '#a3261a');
    ctx.fillStyle = bg;
    roundRect(b.x, b.y, b.w, b.h, 14);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#ffd9a8';
    ctx.lineWidth = 3;
    roundRect(b.x, b.y, b.w, b.h, 14);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = '34px Impact, "Arial Black", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('START', W / 2, b.y + b.h / 2 + 2);
    ctx.textBaseline = 'alphabetic';

    ctx.globalAlpha = 0.5 + pulse * 0.5;
    ctx.fillStyle = '#e4d9ff';
    ctx.font = '15px "Segoe UI", sans-serif';
    ctx.fillText('or press ENTER', W / 2, b.y + b.h + 28);
    ctx.globalAlpha = 1;

    // Анонс боссів.
    ctx.font = 'bold 15px "Segoe UI", sans-serif';
    ctx.fillStyle = '#58e1ff';
    ctx.fillText('VS  PROFESSOR QUARK', W / 2 - 150, 500);
    ctx.fillStyle = '#ff5470';
    ctx.fillText('VS  DANGEN', W / 2 + 170, 500);
    ctx.fillStyle = '#6f6390';
    ctx.fillText('·', W / 2 + 40, 500);

    ctx.fillStyle = '#6f6390';
    ctx.font = '12px "Segoe UI", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('v0.1', W - 12, H - 10);
  }

  function drawHud() {
    // Панель зліва вгорі.
    ctx.fillStyle = 'rgba(10, 5, 22, 0.6)';
    roundRect(14, 12, 190, 58, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(176, 124, 255, 0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#b9a8e6';
    ctx.font = 'bold 12px "Segoe UI", sans-serif';
    ctx.fillText('TRAINING ROOM', 28, 34);
    ctx.fillStyle = '#ffe066';
    ctx.font = '26px Impact, "Arial Black", sans-serif';
    ctx.fillText(`HITS ${game.hits}`, 28, 61);

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(228, 217, 255, 0.6)';
    ctx.font = '13px "Segoe UI", sans-serif';
    ctx.fillText('Bosses arrive in v0.3', W - 16, 30);
  }

  function render() {
    ctx.save();
    if (shake > 0) ctx.translate(rand(-shake, shake), rand(-shake, shake));
    drawBackground(game.time);

    if (game.scene === 'menu') {
      drawMenu();
    } else {
      drawDummy(game.dummy);
      drawHero(game.hero);
      drawBullets();
      drawEffects();
      drawHud();
    }
    ctx.restore();
  }

  // ============================================================
  //  Ігровий цикл (NFR-3: усі рухи множаться на dt)
  // ============================================================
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
  window.dangen = { game, CONFIG, update, startFight, particles };
})();
