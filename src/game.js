// DANGEN MASTERS — версія 0.5
// FR-1: головне меню з назвою, анімованим фоном і кнопкою START (клік / Enter).
// FR-2: герой — біг, стрибок, стрільба з анімаціями, частинками і звуками.
// FR-3: бос Professor Quark — шкала здоров'я, атаки: колби-бомби з кислотою, лазер, атоми-дрони.
// FR-4: здоров'я героя (5 HP), невразливість після удару, GAME OVER з RETRY.
// FR-5: фінальний бос DANGEN — тіньовий ривок, ланцюг-батіг, вогняні стовпи; 2-га фаза — віяло вогню.
// FR-6: заставка ROUND 2 після Professor Quark, екран VICTORY після DANGEN.
// FR-7: пауза (P / Esc) і вимкнення звуку (M).
// FR-8: рекорд — найкращий час — у localStorage.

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
    gravity: 2100,        // пікс/с² — для героя
    heroSpeed: 300,       // пікс/с
    jumpSpeed: 820,       // пікс/с
    heroMaxHp: 5,
    invulnTime: 1.2,      // с невразливості після удару
    bulletSpeed: 760,     // пікс/с
    fireCooldown: 0.16,   // с між пострілами
    quarkHp: 70,
    dangenHp: 110,
    round2Heal: 2,        // скільки HP герой відновлює перед фінальним боєм
    flaskGravity: 900,    // пікс/с² — для колб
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
  // Прямокутник навколо кола — для перевірки зіткнень.
  const circleBox = (c) => ({ x: c.x - c.r, y: c.y - c.r, w: c.r * 2, h: c.r * 2 });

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
      shoot: () => tone({ freq: 920, to: 420, dur: 0.08, type: 'square', vol: 0.2 }),
      hit: () => { noise({ dur: 0.08, vol: 0.4, freq: 2200 }); tone({ freq: 300, to: 140, dur: 0.08, type: 'triangle', vol: 0.3 }); },
      jump: () => tone({ freq: 280, to: 720, dur: 0.16, type: 'sine', vol: 0.35 }),
      land: () => noise({ dur: 0.07, vol: 0.3, freq: 500 }),
      click: () => { tone({ freq: 520, to: 1040, dur: 0.12, type: 'triangle', vol: 0.4 }); tone({ freq: 780, to: 1560, dur: 0.18, type: 'sine', vol: 0.2 }); },
      hurt: () => { tone({ freq: 420, to: 90, dur: 0.3, type: 'sawtooth', vol: 0.35 }); noise({ dur: 0.2, vol: 0.4, freq: 900 }); },
      throwFlask: () => tone({ freq: 600, to: 300, dur: 0.15, type: 'sine', vol: 0.3 }),
      splash: () => { noise({ dur: 0.25, vol: 0.45, freq: 1400 }); tone({ freq: 180, to: 60, dur: 0.2, type: 'sine', vol: 0.3 }); },
      charge: () => tone({ freq: 200, to: 1200, dur: 0.85, type: 'sawtooth', vol: 0.16 }),
      laser: () => { tone({ freq: 1400, to: 300, dur: 0.45, type: 'square', vol: 0.25 }); noise({ dur: 0.45, vol: 0.3, freq: 3000 }); },
      atom: () => tone({ freq: 660, to: 990, dur: 0.12, type: 'triangle', vol: 0.25 }),
      explode: () => { noise({ dur: 0.9, vol: 0.8, freq: 700 }); tone({ freq: 120, to: 30, dur: 0.9, type: 'sine', vol: 0.6 }); },
      win: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone({ freq: f, dur: 0.25, type: 'triangle', vol: 0.35 }), i * 140)),
      lose: () => [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone({ freq: f, dur: 0.3, type: 'sawtooth', vol: 0.2 }), i * 180)),
      roar: () => { tone({ freq: 110, to: 45, dur: 1.0, type: 'sawtooth', vol: 0.45 }); noise({ dur: 0.9, vol: 0.5, freq: 400 }); },
      dash: () => noise({ dur: 0.35, vol: 0.5, freq: 2600 }),
      whip: () => { noise({ dur: 0.08, vol: 0.7, freq: 5000 }); tone({ freq: 1800, to: 400, dur: 0.1, type: 'square', vol: 0.25 }); },
      warn: () => tone({ freq: 440, to: 440, dur: 0.12, type: 'square', vol: 0.15 }),
      fire: () => { noise({ dur: 0.5, vol: 0.55, freq: 900 }); tone({ freq: 160, to: 70, dur: 0.4, type: 'sawtooth', vol: 0.3 }); },
      pause: () => tone({ freq: 660, to: 330, dur: 0.12, type: 'triangle', vol: 0.3 }),
      get muted() { return muted; },
      toggleMute() { muted = !muted; return muted; },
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
    ctx.textBaseline = 'alphabetic';
  }

  // ============================================================
  //  Фон арени: статичну частину малюємо один раз в окреме полотно
  // ============================================================
  const background = (() => {
    const bg = document.createElement('canvas');
    bg.width = W;
    bg.height = H;
    const g = bg.getContext('2d');

    const sky = g.createLinearGradient(0, 0, 0, GROUND);
    sky.addColorStop(0, '#120a24');
    sky.addColorStop(0.6, '#2a1546');
    sky.addColorStop(1, '#4a2160');
    g.fillStyle = sky;
    g.fillRect(0, 0, W, GROUND);

    const glow = g.createRadialGradient(760, 120, 10, 760, 120, 180);
    glow.addColorStop(0, 'rgba(255, 220, 170, 0.55)');
    glow.addColorStop(1, 'rgba(255, 220, 170, 0)');
    g.fillStyle = glow;
    g.fillRect(560, 0, 400, 320);
    g.fillStyle = '#ffe2b8';
    g.beginPath();
    g.arc(760, 120, 46, 0, Math.PI * 2);
    g.fill();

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

    for (const x of [40, 880]) {
      const col = g.createLinearGradient(x, 0, x + 44, 0);
      col.addColorStop(0, '#2d1d47');
      col.addColorStop(0.5, '#4b3470');
      col.addColorStop(1, '#22143a');
      g.fillStyle = col;
      g.fillRect(x, 60, 44, GROUND - 60);
      g.fillStyle = '#5c4387';
      g.fillRect(x - 8, 52, 60, 14);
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

  // Лабораторні котушки Тесли на арені Professor Quark.
  function drawLabProps(time) {
    for (const x of [250, 700]) {
      ctx.fillStyle = '#2b2440';
      ctx.fillRect(x - 18, GROUND - 16, 36, 16);
      ctx.fillStyle = '#7a5a2e';
      for (let i = 0; i < 6; i++) ctx.fillRect(x - 9, GROUND - 26 - i * 10, 18, 7);
      ctx.fillStyle = '#9aa3c7';
      ctx.beginPath();
      ctx.arc(x, GROUND - 96, 14, 0, Math.PI * 2);
      ctx.fill();
      // Іскри-блискавки.
      if (Math.sin(time * 13 + x) > 0.4) {
        ctx.strokeStyle = 'rgba(150, 230, 255, 0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        let px = x, py = GROUND - 96;
        ctx.moveTo(px, py);
        for (let i = 0; i < 4; i++) {
          px += rand(-14, 14);
          py -= rand(6, 12);
          ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    }
  }

  // Арена DANGEN: червоний туман, ланцюги зі стелі, факели і тріщини з лавою в підлозі.
  function drawDungeonProps(time) {
    const fog = ctx.createLinearGradient(0, 0, 0, GROUND);
    fog.addColorStop(0, 'rgba(60, 0, 10, 0.45)');
    fog.addColorStop(1, 'rgba(140, 20, 20, 0.35)');
    ctx.fillStyle = fog;
    ctx.fillRect(0, 0, W, GROUND);

    // Ланцюги, що звисають і хитаються.
    ctx.strokeStyle = '#3a2a2a';
    ctx.lineWidth = 3;
    for (const [x, len] of [[180, 120], [330, 80], [610, 140], [780, 95]]) {
      const sway = Math.sin(time * 1.5 + x) * 6;
      for (let i = 0; i < len; i += 12) {
        ctx.beginPath();
        ctx.ellipse(x + (sway * i) / len, i + 6, 4, 6, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Факели на колонах.
    for (const x of [62, 902]) {
      ctx.fillStyle = '#4a3320';
      ctx.fillRect(x - 5, 232, 10, 26);
      const flick = 1 + Math.sin(time * 20 + x) * 0.15 + rand(-0.05, 0.05);
      const glow = ctx.createRadialGradient(x, 222, 2, x, 222, 70 * flick);
      glow.addColorStop(0, 'rgba(255, 170, 60, 0.55)');
      glow.addColorStop(1, 'rgba(255, 90, 20, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 80, 150, 160, 150);
      ctx.fillStyle = '#ffcf5a';
      ctx.beginPath();
      ctx.moveTo(x - 8, 232);
      ctx.quadraticCurveTo(x, 200 - 10 * flick, x + 8, 232);
      ctx.fill();
      ctx.fillStyle = '#ff6b3d';
      ctx.beginPath();
      ctx.moveTo(x - 4, 232);
      ctx.quadraticCurveTo(x, 214 - 6 * flick, x + 4, 232);
      ctx.fill();
    }

    // Тріщини з лавою.
    ctx.strokeStyle = `rgba(255, 90, 30, ${0.5 + Math.sin(time * 3) * 0.2})`;
    ctx.lineWidth = 2;
    for (const [x, dir] of [[140, 1], [470, -1], [820, 1]]) {
      ctx.beginPath();
      ctx.moveTo(x, GROUND + 4);
      ctx.lineTo(x + 18 * dir, GROUND + 20);
      ctx.lineTo(x + 8 * dir, GROUND + 34);
      ctx.lineTo(x + 30 * dir, GROUND + 52);
      ctx.stroke();
    }
  }

  // ============================================================
  //  Рекорд (FR-8): зберігаємо найкращий час у localStorage
  // ============================================================
  const BEST_KEY = 'dangenMasters.bestTime';

  function loadBest() {
    try {
      const v = parseFloat(localStorage.getItem(BEST_KEY));
      return Number.isFinite(v) && v > 0 ? v : null;
    } catch (e) {
      return null; // приватний режим / заблоковане сховище — гра працює і без рекорду
    }
  }

  function saveBest(sec) {
    try { localStorage.setItem(BEST_KEY, String(sec)); } catch (e) { /* ігноруємо */ }
  }

  // ============================================================
  //  Стан гри
  // ============================================================
  const game = {
    scene: 'menu',      // 'menu' | 'fight' | 'gameover' | 'win'
    time: 0,            // загальний час (для анімацій)
    fightTime: 0,       // тривалість поточного бою
    hero: null,
    boss: null,
    bullets: [],        // снаряди героя
    flasks: [],         // колби Professor Quark
    puddles: [],        // калюжі кислоти
    atoms: [],          // атоми-дрони
    pillars: [],        // вогняні стовпи DANGEN
    fireballs: [],      // вогняні кулі DANGEN (2-га фаза)
    endTimer: 0,        // пауза між перемогою/поразкою і наступним екраном
    round: 1,           // 1 — Professor Quark, 2 — DANGEN
    paused: false,
    bestTime: loadBest(),
    newRecord: false,
  };

  function createHero() {
    return {
      x: 160, y: GROUND - 56, w: 36, h: 56,
      vx: 0, vy: 0, knock: 0, onGround: true, facing: 1,
      hp: CONFIG.heroMaxHp, invuln: 0, dead: false,
      fireTimer: 0, runPhase: 0, squash: 0, recoil: 0, muzzle: 0,
    };
  }

  // EXP-9 (виправлення бага): бос раніше літав на висоті y≈200, і снаряди героя,
  // що стоїть на землі (лінія пострілу y≈436), пролітали під ним. Тепер висота
  // польоту обчислюється так, щоб хітбокс боса завжди перетинав лінію пострілу.
  const HERO_GUN_Y = GROUND - 56 + 24;      // y пострілу героя, що стоїть на землі
  const QUARK_FLY_Y = HERO_GUN_Y - 108;     // низ хітбокса (y + 130) нижче лінії пострілу навіть з погойдуванням ±12

  function createQuark() {
    return {
      kind: 'quark',
      name: 'PROFESSOR QUARK',
      x: 720, y: -160, w: 96, h: 130,
      baseY: -160, targetX: 720, targetY: QUARK_FLY_Y,
      hp: CONFIG.quarkHp, maxHp: CONFIG.quarkHp, hpShown: CONFIG.quarkHp,
      state: 'intro', timer: 2.0, attackIndex: 0, shots: 0,
      laser: null, flash: 0, t: 0, dead: false,
    };
  }

  function createDangen() {
    return {
      kind: 'dangen',
      name: 'DANGEN',
      x: 760, y: GROUND - 150, w: 92, h: 150,
      hp: CONFIG.dangenHp, maxHp: CONFIG.dangenHp, hpShown: CONFIG.dangenHp,
      state: 'intro', timer: 2.2, attackIndex: 0, phase: 1,
      facing: -1, vx: 0, dashTarget: 0, ghosts: [], whip: null,
      flash: 0, t: 0, dead: false,
    };
  }

  function clearHazards() {
    game.bullets = [];
    game.flasks = [];
    game.puddles = [];
    game.atoms = [];
    game.pillars = [];
    game.fireballs = [];
  }

  function startFight() {
    Sound.unlock();
    Sound.click();
    game.scene = 'fight';
    game.round = 1;
    game.paused = false;
    game.newRecord = false;
    game.fightTime = 0;
    game.endTimer = 0;
    game.hero = createHero();
    game.boss = createQuark();
    clearHazards();
    particles.length = 0;
    floaters.length = 0;
  }

  // FR-6: після перемоги над Professor Quark — раунд 2 з DANGEN.
  function startRound2() {
    game.round = 2;
    game.endTimer = 0;
    clearHazards();
    const hero = game.hero;
    hero.hp = Math.min(CONFIG.heroMaxHp, hero.hp + CONFIG.round2Heal);
    hero.invuln = 2.5;           // безпечний старт раунду
    hero.x = 160;
    hero.knock = 0;
    floatText(hero.x + hero.w / 2, hero.y - 20, `+${CONFIG.round2Heal} HP`, '#7dff9a');
    game.boss = createDangen();
    Sound.roar();
    addShake(10);
  }

  // FR-6, FR-8: перемога над DANGEN — фіксуємо час і рекорд.
  function finishVictory() {
    game.scene = 'win';
    const time = game.fightTime;
    if (game.bestTime === null || time < game.bestTime) {
      game.bestTime = time;
      game.newRecord = true;
      saveBest(time);
    }
    Sound.win();
  }

  function goToMenu() {
    Sound.click();
    game.scene = 'menu';
  }

  // ============================================================
  //  Кнопки інтерфейсу (меню і екрани результату)
  // ============================================================
  function buttonsFor(scene) {
    if (scene === 'menu') {
      return [{ id: 'start', label: 'START', x: W / 2 - 130, y: 318, w: 260, h: 66 }];
    }
    if (scene === 'gameover' || scene === 'win') {
      return [
        { id: 'retry', label: 'RETRY', x: W / 2 - 230, y: 330, w: 210, h: 60 },
        { id: 'menu', label: 'MENU', x: W / 2 + 20, y: 330, w: 210, h: 60 },
      ];
    }
    return [];
  }

  const isOver = (b) => mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h;

  function pressButton(id) {
    if (id === 'start' || id === 'retry') startFight();
    if (id === 'menu') goToMenu();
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
    pause: ['KeyP', 'Escape'],
    mute: ['KeyM'],
  };
  const GAME_KEYS = new Set(Object.values(KEYS).flat());
  const pressed = new Set();
  const mouse = { x: 0, y: 0, down: false };

  const isDown = (action) => KEYS[action].some((k) => pressed.has(k));

  window.addEventListener('keydown', (e) => {
    if (!GAME_KEYS.has(e.code)) return;
    e.preventDefault();
    Sound.unlock();
    pressed.add(e.code);
    if (e.repeat) return; // утримання клавіші не повторює одноразові дії
    if (KEYS.start.includes(e.code) && game.scene !== 'fight') startFight();
    // FR-7: пауза лише під час бою.
    if (KEYS.pause.includes(e.code) && game.scene === 'fight') {
      game.paused = !game.paused;
      Sound.pause();
      if (game.paused) mouse.down = false;
    }
    // FR-7: звук.
    if (KEYS.mute.includes(e.code)) {
      Sound.toggleMute();
      floatText(W - 70, 70, Sound.muted ? 'SOUND OFF' : 'SOUND ON', '#e4d9ff');
    }
  });
  window.addEventListener('keyup', (e) => pressed.delete(e.code));
  window.addEventListener('blur', () => { pressed.clear(); mouse.down = false; });

  function toCanvas(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) * W) / rect.width;
    mouse.y = ((e.clientY - rect.top) * H) / rect.height;
  }

  canvas.addEventListener('mousemove', toCanvas);
  canvas.addEventListener('mousedown', (e) => {
    toCanvas(e);
    Sound.unlock();
    if (game.scene === 'fight') {
      mouse.down = true;
      return;
    }
    const button = buttonsFor(game.scene).find(isOver);
    if (button) pressButton(button.id);
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });

  // ============================================================
  //  Герой
  // ============================================================
  function updateHero(dt) {
    const hero = game.hero;
    const wasOnGround = hero.onGround;

    let dir = 0;
    if (isDown('left')) dir -= 1;
    if (isDown('right')) dir += 1;
    hero.vx = dir * CONFIG.heroSpeed;
    if (dir !== 0) hero.facing = dir;

    if (isDown('jump') && hero.onGround) {
      hero.vy = -CONFIG.jumpSpeed;
      hero.onGround = false;
      hero.squash = -0.25;
      Sound.jump();
      burst(hero.x + hero.w / 2, GROUND, { count: 8, colors: ['#c9a6ff', '#8a68c9'], speed: [40, 140], angle: -Math.PI / 2, spread: Math.PI, gravity: 400 });
    }

    hero.vy += CONFIG.gravity * dt;
    hero.x += (hero.vx + hero.knock) * dt;
    hero.y += hero.vy * dt;
    hero.knock *= Math.max(0, 1 - dt * 6); // відкидання після удару згасає

    if (hero.y + hero.h >= GROUND) {
      hero.y = GROUND - hero.h;
      hero.vy = 0;
      hero.onGround = true;
      if (!wasOnGround) {
        hero.squash = 0.3;
        Sound.land();
        burst(hero.x + hero.w / 2, GROUND, { count: 10, colors: ['#c9a6ff', '#8a68c9'], speed: [60, 180], angle: -Math.PI / 2, spread: Math.PI, gravity: 500 });
      }
    }

    hero.x = clamp(hero.x, 0, W - hero.w);

    hero.runPhase = dir !== 0 && hero.onGround ? hero.runPhase + dt * 14 : 0;
    hero.squash += (0 - hero.squash) * Math.min(1, dt * 12);
    hero.recoil = Math.max(0, hero.recoil - dt * 8);
    hero.muzzle = Math.max(0, hero.muzzle - dt);
    hero.invuln = Math.max(0, hero.invuln - dt);

    hero.fireTimer = Math.max(0, hero.fireTimer - dt);
    if ((isDown('shoot') || mouse.down) && hero.fireTimer === 0) {
      shoot();
      hero.fireTimer = CONFIG.fireCooldown;
    }
  }

  const gunTip = (hero) => ({ x: hero.x + hero.w / 2 + hero.facing * 34, y: hero.y + 24 });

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

  // FR-4: удар по герою. Повертає true, якщо шкоду завдано.
  function hurtHero(fromX) {
    const hero = game.hero;
    if (hero.invuln > 0 || hero.dead) return false;
    hero.hp -= 1;
    hero.invuln = CONFIG.invulnTime;
    hero.vy = -420;
    hero.onGround = false;
    hero.knock = (hero.x + hero.w / 2 < fromX ? -1 : 1) * 320;
    Sound.hurt();
    addShake(9);
    burst(hero.x + hero.w / 2, hero.y + hero.h / 2, { count: 18, colors: ['#ff3d5a', '#ffb3c0', '#ffffff'], speed: [120, 320], gravity: 700 });
    floatText(hero.x + hero.w / 2, hero.y - 10, '-1', '#ff5470');
    if (hero.hp <= 0) {
      hero.hp = 0;
      hero.dead = true;
      game.endTimer = 1.3;
      Sound.lose();
    }
    return true;
  }

  // ============================================================
  //  Professor Quark (FR-3)
  // ============================================================
  const bossBox = (b) => ({ x: b.x + 10, y: b.y + 8, w: b.w - 20, h: b.h - 8 });

  function throwFlask(b) {
    const hero = game.hero;
    const sx = b.x + 10;
    const sy = b.y + 70;
    const T = 1.0; // час польоту до цілі
    const tx = hero.x + hero.w / 2 + rand(-40, 40);
    const ty = GROUND - 8;
    game.flasks.push({
      x: sx, y: sy, r: 10,
      vx: (tx - sx) / T,
      vy: (ty - sy - 0.5 * CONFIG.flaskGravity * T * T) / T,
      rot: 0,
    });
    Sound.throwFlask();
  }

  function spawnAtoms(b, count) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      game.atoms.push({
        x: b.x + b.w / 2 + Math.cos(a) * 70, y: b.y + 60 + Math.sin(a) * 50,
        vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, r: 13, life: 6, spin: rand(0, 6),
      });
    }
    Sound.atom();
  }

  function startAttack(b) {
    const kind = ['flasks', 'laser', 'atoms'][b.attackIndex % 3];
    b.attackIndex += 1;
    if (kind === 'flasks') {
      b.state = 'flasks';
      b.shots = 3;
      b.timer = 0.25;
    } else if (kind === 'laser') {
      // Низький промінь — треба перестрибнути; високий — треба лишитися на землі.
      const low = Math.random() < 0.5;
      b.laser = { y: low ? GROUND - 24 : GROUND - 120, h: 24, firing: false };
      b.state = 'laserWarn';
      b.timer = 0.9;
      Sound.charge();
    } else {
      spawnAtoms(b, 3);
      b.state = 'atoms';
      b.timer = 1.0;
    }
  }

  function updateQuark(dt) {
    const b = game.boss;
    b.t += dt;
    b.flash = Math.max(0, b.flash - dt);
    b.hpShown += (b.hp - b.hpShown) * Math.min(1, dt * 3); // «слід» шкоди на шкалі

    // Політ на реактивному ранці: плавно до цілі з погойдуванням.
    b.baseY += (b.targetY - b.baseY) * Math.min(1, dt * 2.5);
    b.x += (b.targetX - b.x) * Math.min(1, dt * 1.8);
    b.y = b.baseY + Math.sin(b.t * 2.2) * 12;

    if (b.dead) return;

    // Дотик до боса теж шкодить.
    if (overlaps(game.hero, bossBox(b))) hurtHero(b.x + b.w / 2);

    b.timer -= dt;
    switch (b.state) {
      case 'intro':
        if (b.timer <= 0) { b.state = 'idle'; b.timer = 0.6; }
        break;
      case 'idle':
        if (b.timer <= 0) startAttack(b);
        break;
      case 'flasks':
        if (b.timer <= 0) {
          if (b.shots > 0) { throwFlask(b); b.shots -= 1; b.timer = 0.45; }
          else { b.state = 'idle'; b.timer = 1.1; b.targetX = rand(520, 800); }
        }
        break;
      case 'laserWarn':
        if (b.timer <= 0) { b.state = 'laserFire'; b.timer = 0.45; b.laser.firing = true; Sound.laser(); addShake(7); }
        break;
      case 'laserFire': {
        const beam = { x: 0, y: b.laser.y, w: W, h: b.laser.h };
        if (overlaps(game.hero, beam)) hurtHero(b.x + b.w / 2);
        if (b.timer <= 0) { b.laser = null; b.state = 'idle'; b.timer = 1.0; b.targetX = rand(520, 800); }
        break;
      }
      case 'atoms':
        if (b.timer <= 0) { b.state = 'idle'; b.timer = 1.6; }
        break;
      default:
        break;
    }
  }

  // ============================================================
  //  DANGEN (FR-5): фінальний бос, ходить по землі, 2 фази
  // ============================================================
  const phaseSpeed = (b) => (b.phase === 2 ? 0.7 : 1); // у 2-й фазі паузи коротші

  function dangenAttacks(b) {
    return b.phase === 2 ? ['dash', 'fireballs', 'whip', 'pillars', 'fireballs'] : ['dash', 'whip', 'pillars'];
  }

  function startDangenAttack(b) {
    const list = dangenAttacks(b);
    const kind = list[b.attackIndex % list.length];
    b.attackIndex += 1;
    const hero = game.hero;
    b.facing = hero.x + hero.w / 2 < b.x + b.w / 2 ? -1 : 1;

    if (kind === 'dash') {
      // Тіньовий ривок через усю арену — перестрибнути.
      b.state = 'dashWarn';
      b.timer = 0.6 * phaseSpeed(b);
      b.dashTarget = b.facing === -1 ? 30 : W - b.w - 30;
      Sound.warn();
    } else if (kind === 'whip') {
      b.state = 'whipWarn';
      b.timer = 0.5 * phaseSpeed(b);
      b.whip = { dir: b.facing, active: false };
      Sound.warn();
    } else if (kind === 'pillars') {
      // Вогняні стовпи: випадкові місця + (у 2-й фазі) під героєм.
      const count = b.phase === 2 ? 5 : 3;
      const spots = [];
      for (let i = 0; i < count; i++) spots.push(rand(40, W - 90));
      if (b.phase === 2) spots[0] = clamp(hero.x + hero.w / 2 - 25, 0, W - 50);
      for (const x of spots) game.pillars.push({ x, w: 50, warn: 0.85, fire: 0.6 });
      b.state = 'pillars';
      b.timer = 1.6;
      Sound.warn();
    } else {
      // Віяло вогняних куль у бік героя (лише 2-га фаза).
      const cx = b.x + b.w / 2;
      const cy = b.y + 40;
      const base = Math.atan2(hero.y + hero.h / 2 - cy, hero.x + hero.w / 2 - cx);
      for (let i = -2; i <= 2; i++) {
        const a = base + i * 0.22;
        game.fireballs.push({ x: cx, y: cy, vx: Math.cos(a) * 330, vy: Math.sin(a) * 330, r: 11, life: 4 });
      }
      b.state = 'cast';
      b.timer = 0.7;
      Sound.fire();
    }
  }

  // Хітбокс DANGEN: під час ривка бос пригинається, тож його можна перестрибнути.
  const dangenBox = (b) => (b.state === 'dash'
    ? { x: b.x + 8, y: GROUND - 105, w: b.w - 16, h: 105 }
    : { x: b.x + 14, y: b.y + 10, w: b.w - 28, h: b.h - 10 });

  // Зона удару батогом перед босом.
  const whipBox = (b) => ({
    x: b.whip.dir === 1 ? b.x + b.w : b.x - 230,
    y: GROUND - 78, w: 230, h: 30,
  });

  function updateDangen(dt) {
    const b = game.boss;
    const hero = game.hero;
    b.t += dt;
    b.flash = Math.max(0, b.flash - dt);
    b.hpShown += (b.hp - b.hpShown) * Math.min(1, dt * 3);
    for (const g of b.ghosts) g.life -= dt;
    b.ghosts = b.ghosts.filter((g) => g.life > 0);
    if (b.dead) return;

    if (b.state !== 'intro' && overlaps(hero, dangenBox(b))) hurtHero(b.x + b.w / 2);

    b.timer -= dt;
    switch (b.state) {
      case 'intro':
        if (b.timer <= 0) { b.state = 'idle'; b.timer = 0.8; }
        break;
      case 'idle': {
        // Повільно крокує до героя, тримаючи дистанцію.
        const dx = hero.x + hero.w / 2 - (b.x + b.w / 2);
        b.facing = dx < 0 ? -1 : 1;
        if (Math.abs(dx) > 170) b.x += Math.sign(dx) * (b.phase === 2 ? 120 : 80) * dt;
        b.x = clamp(b.x, 0, W - b.w);
        if (b.timer <= 0) startDangenAttack(b);
        break;
      }
      case 'dashWarn':
        if (b.timer <= 0) { b.state = 'dash'; Sound.dash(); addShake(5); }
        break;
      case 'dash': {
        const dir = Math.sign(b.dashTarget - b.x);
        b.x += dir * (b.phase === 2 ? 1100 : 900) * dt;
        b.ghosts.push({ x: b.x, life: 0.25 });
        if ((dir > 0 && b.x >= b.dashTarget) || (dir < 0 && b.x <= b.dashTarget) || dir === 0) {
          b.x = b.dashTarget;
          b.state = 'idle';
          b.timer = 0.9 * phaseSpeed(b);
          burst(b.x + b.w / 2, GROUND, { count: 16, colors: ['#5a2a6e', '#2a1030', '#ff5470'], speed: [80, 240], angle: -Math.PI / 2, spread: Math.PI, gravity: 500 });
        }
        break;
      }
      case 'whipWarn':
        if (b.timer <= 0) { b.state = 'whip'; b.timer = 0.3; b.whip.active = true; Sound.whip(); addShake(4); }
        break;
      case 'whip':
        if (overlaps(hero, whipBox(b))) hurtHero(b.x + b.w / 2);
        if (b.timer <= 0) { b.whip = null; b.state = 'idle'; b.timer = 1.0 * phaseSpeed(b); }
        break;
      case 'pillars':
      case 'cast':
        if (b.timer <= 0) { b.state = 'idle'; b.timer = 1.0 * phaseSpeed(b); }
        break;
      case 'roar':
        if (b.timer <= 0) { b.state = 'idle'; b.timer = 0.4; }
        break;
      default:
        break;
    }
  }

  function updateBoss(dt) {
    if (game.boss.kind === 'quark') updateQuark(dt);
    else updateDangen(dt);
  }

  const currentBossBox = (b) => (b.kind === 'quark' ? bossBox(b) : dangenBox(b));

  function damageBoss(b, x, y) {
    b.hp -= 1;
    b.flash = 0.07;
    burst(x, y, { count: 8, colors: ['#fff3b0', '#ffb347', '#ff6b3d'], speed: [80, 260], life: [0.15, 0.4], gravity: 600 });
    Sound.hit();

    // FR-5: друга фаза DANGEN на половині здоров'я.
    if (b.kind === 'dangen' && b.phase === 1 && b.hp > 0 && b.hp <= b.maxHp / 2) {
      b.phase = 2;
      b.state = 'roar';
      b.timer = 1.0;
      b.whip = null;
      Sound.roar();
      addShake(14);
      floatText(b.x + b.w / 2, b.y - 20, 'ENRAGED!', '#ff5470');
      burst(b.x + b.w / 2, b.y + 50, { count: 40, colors: ['#ff5470', '#ff9f43', '#2a1030'], speed: [120, 400], gravity: 300 });
    }

    if (b.hp <= 0) {
      b.hp = 0;
      b.dead = true;
      b.laser = null;
      b.whip = null;
      game.flasks = [];
      game.atoms = [];
      game.pillars = [];
      game.fireballs = [];
      game.endTimer = 2.0;
      Sound.explode();
      addShake(16);
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      burst(cx, cy, { count: 70, colors: ['#ffffff', '#ffe066', '#ff9f43', '#7dff9a', '#58e1ff'], speed: [150, 520], life: [0.5, 1.3], size: [3, 7], gravity: 500 });
      floatText(cx, cy - 60, 'K.O.!', '#ffe066');
    }
  }

  // ============================================================
  //  Снаряди і небезпеки
  // ============================================================
  function updateBullets(dt) {
    const b = game.boss;
    for (let i = game.bullets.length - 1; i >= 0; i--) {
      const bullet = game.bullets[i];
      bullet.trail.push({ x: bullet.x + bullet.w / 2, y: bullet.y + bullet.h / 2 });
      if (bullet.trail.length > 7) bullet.trail.shift();
      bullet.x += bullet.vx * dt;
      const cx = bullet.x + bullet.w / 2;
      const cy = bullet.y + bullet.h / 2;

      // Атоми можна збити.
      const atomIndex = game.atoms.findIndex((a) => overlaps(bullet, circleBox(a)));
      if (atomIndex !== -1) {
        const a = game.atoms[atomIndex];
        burst(a.x, a.y, { count: 14, colors: ['#ff7bf2', '#ffffff', '#b45cff'], speed: [80, 260], gravity: 300 });
        floatText(a.x, a.y - 16, 'POP', '#ff9bf5');
        Sound.hit();
        game.atoms.splice(atomIndex, 1);
        game.bullets.splice(i, 1);
        continue;
      }

      if (!b.dead && b.state !== 'intro' && overlaps(bullet, currentBossBox(b))) {
        damageBoss(b, cx, cy);
        game.bullets.splice(i, 1);
        continue;
      }

      if (bullet.x + bullet.w < 0 || bullet.x > W) game.bullets.splice(i, 1);
    }
  }

  function updateHazards(dt) {
    const hero = game.hero;

    // Вогняні стовпи DANGEN: спершу попередження, потім вогонь.
    for (let i = game.pillars.length - 1; i >= 0; i--) {
      const p = game.pillars[i];
      if (p.warn > 0) {
        p.warn -= dt;
        if (p.warn <= 0) {
          Sound.fire();
          addShake(5);
          burst(p.x + p.w / 2, GROUND, { count: 18, colors: ['#ffe066', '#ff9f43', '#ff3d1f'], speed: [150, 380], angle: -Math.PI / 2, spread: 0.6, gravity: 300 });
        }
        continue;
      }
      p.fire -= dt;
      if (overlaps(hero, { x: p.x + 6, y: GROUND - 210, w: p.w - 12, h: 210 })) hurtHero(p.x + p.w / 2);
      if (p.fire <= 0) game.pillars.splice(i, 1);
    }

    // Вогняні кулі летять прямо і зникають за ареною.
    for (let i = game.fireballs.length - 1; i >= 0; i--) {
      const f = game.fireballs[i];
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.life -= dt;
      if (Math.random() < dt * 30) burst(f.x, f.y, { count: 1, colors: ['#ff9f43', '#ff3d1f'], speed: [10, 40], life: [0.2, 0.4], gravity: -60 });
      if (overlaps(hero, circleBox(f))) {
        hurtHero(f.x);
        game.fireballs.splice(i, 1);
        continue;
      }
      if (f.life <= 0 || f.x < -30 || f.x > W + 30 || f.y > GROUND) game.fireballs.splice(i, 1);
    }

    // Колби летять по дузі; на підлозі розбиваються і лишають кислоту.
    for (let i = game.flasks.length - 1; i >= 0; i--) {
      const f = game.flasks[i];
      f.vy += CONFIG.flaskGravity * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.rot += dt * 10;
      if (overlaps(hero, circleBox(f))) {
        hurtHero(f.x);
        burst(f.x, f.y, { count: 16, colors: ['#7dff9a', '#c8ffd2'], speed: [80, 240], gravity: 600 });
        Sound.splash();
        game.flasks.splice(i, 1);
        continue;
      }
      if (f.y + f.r >= GROUND) {
        game.puddles.push({ x: f.x - 48, y: GROUND - 10, w: 96, h: 10, life: 2.6, max: 2.6 });
        burst(f.x, GROUND - 4, { count: 22, colors: ['#7dff9a', '#c8ffd2', '#3ccf6b'], speed: [100, 300], angle: -Math.PI / 2, spread: Math.PI * 0.9, gravity: 800 });
        Sound.splash();
        game.flasks.splice(i, 1);
      }
    }

    // Калюжі кислоти шкодять, поки не висохнуть.
    for (let i = game.puddles.length - 1; i >= 0; i--) {
      const p = game.puddles[i];
      p.life -= dt;
      if (p.life <= 0) { game.puddles.splice(i, 1); continue; }
      if (overlaps(hero, p)) hurtHero(p.x + p.w / 2);
    }

    // Атоми-дрони повільно наводяться на героя.
    for (let i = game.atoms.length - 1; i >= 0; i--) {
      const a = game.atoms[i];
      a.life -= dt;
      a.spin += dt * 6;
      const dx = hero.x + hero.w / 2 - a.x;
      const dy = hero.y + hero.h / 2 - a.y;
      const dist = Math.hypot(dx, dy) || 1;
      a.vx += (dx / dist) * 260 * dt;
      a.vy += (dy / dist) * 260 * dt;
      const speed = Math.hypot(a.vx, a.vy);
      const maxSpeed = 170;
      if (speed > maxSpeed) { a.vx *= maxSpeed / speed; a.vy *= maxSpeed / speed; }
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      if (overlaps(hero, circleBox(a))) {
        hurtHero(a.x);
        burst(a.x, a.y, { count: 12, colors: ['#ff7bf2', '#ffffff'], speed: [80, 220], gravity: 300 });
        game.atoms.splice(i, 1);
        continue;
      }
      if (a.life <= 0) {
        burst(a.x, a.y, { count: 8, colors: ['#ff7bf2', '#b45cff'], speed: [40, 120], gravity: 0 });
        game.atoms.splice(i, 1);
      }
    }
  }

  // ============================================================
  //  Головний update
  // ============================================================
  function update(dt) {
    game.time += dt;
    // FR-7: на паузі бій повністю зупинений (лише анімація напису «PAUSED»).
    if (game.scene === 'fight' && game.paused) return;
    updateEffects(dt);

    if (game.scene === 'menu') {
      if (Math.random() < dt * 30) {
        burst(rand(0, W), GROUND, { count: 1, colors: ['#ffb347', '#ff6b3d', '#ffd36e'], speed: [40, 120], angle: -Math.PI / 2, spread: 0.6, life: [1.2, 2.4], size: [2, 4], gravity: -20 });
      }
      return;
    }
    if (game.scene !== 'fight') return;

    game.fightTime += dt;
    if (!game.hero.dead) updateHero(dt);
    updateBoss(dt);
    updateBullets(dt);
    if (!game.boss.dead) updateHazards(dt);

    // Після нокауту — коротка пауза, потім наступний раунд або екран результату.
    if (game.endTimer > 0) {
      game.endTimer -= dt;
      if (game.endTimer <= 0) {
        if (game.hero.dead) {
          game.scene = 'gameover';
        } else if (game.boss.kind === 'quark') {
          startRound2();       // FR-6: після першого боса — DANGEN
        } else {
          finishVictory();     // FR-6, FR-8: перемога і рекорд
        }
      }
    }
  }

  // ============================================================
  //  Малювання персонажів
  // ============================================================
  function drawHero(hero) {
    // Під час невразливості герой блимає.
    if (hero.invuln > 0 && Math.floor(game.time * 20) % 2 === 0) return;
    if (hero.dead && game.endTimer < 1.0) return;

    const cx = hero.x + hero.w / 2;
    const by = hero.y + hero.h;

    const lift = clamp((GROUND - by) / 200, 0, 1);
    ctx.fillStyle = `rgba(0, 0, 0, ${0.35 * (1 - lift * 0.6)})`;
    ctx.beginPath();
    ctx.ellipse(cx, GROUND + 3, 22 * (1 - lift * 0.5), 6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(cx, by);
    ctx.scale((1 + hero.squash) * hero.facing, 1 - hero.squash);
    const t = game.time;
    const legSwing = Math.sin(hero.runPhase) * 7;
    const bob = hero.onGround ? Math.abs(Math.sin(hero.runPhase)) * -2 : 0;

    ctx.fillStyle = '#1f1638';
    if (hero.onGround) {
      ctx.fillRect(-11 + legSwing, -18, 9, 18);
      ctx.fillRect(2 - legSwing, -18, 9, 18);
      ctx.fillStyle = '#ffb347';
      ctx.fillRect(-12 + legSwing, -5, 12, 5);
      ctx.fillRect(1 - legSwing, -5, 12, 5);
    } else {
      ctx.fillRect(-12, -20, 9, 14);
      ctx.fillRect(3, -17, 9, 12);
    }

    ctx.translate(0, bob);

    ctx.fillStyle = '#ff3d5a';
    ctx.beginPath();
    ctx.moveTo(-6, -46);
    for (let i = 1; i <= 4; i++) ctx.lineTo(-6 - i * 7, -46 + Math.sin(t * 12 + i) * 3 + i * 1.5);
    ctx.lineTo(-30, -40);
    ctx.lineTo(-6, -40);
    ctx.closePath();
    ctx.fill();

    const jacket = ctx.createLinearGradient(0, -48, 0, -16);
    jacket.addColorStop(0, '#4f8dff');
    jacket.addColorStop(1, '#2a4fb8');
    ctx.fillStyle = jacket;
    roundRect(-14, -48, 28, 32, 7);
    ctx.fill();
    ctx.fillStyle = '#ffcf5a';
    ctx.fillRect(-14, -22, 28, 4);

    ctx.fillStyle = '#ffd7b0';
    ctx.beginPath();
    ctx.arc(0, -58, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2b1a12';
    ctx.beginPath();
    ctx.arc(-1, -62, 13, Math.PI * 0.95, Math.PI * 2.1);
    ctx.fill();
    ctx.fillStyle = '#ff3d5a';
    ctx.fillRect(-13, -64, 26, 5);
    ctx.fillStyle = '#fff';
    ctx.fillRect(4, -60, 6, 6);
    ctx.fillStyle = '#121';
    ctx.fillRect(7, -59, 3, 4);

    const kick = -hero.recoil * 5;
    ctx.fillStyle = '#ffd7b0';
    ctx.fillRect(6 + kick, -38, 10, 7);
    ctx.fillStyle = '#3b3f52';
    roundRect(14 + kick, -41, 20, 11, 3);
    ctx.fill();
    ctx.fillStyle = '#58e1ff';
    ctx.fillRect(30 + kick, -38, 5, 5);

    if (hero.muzzle > 0) {
      ctx.fillStyle = '#e8feff';
      ctx.beginPath();
      ctx.arc(38, -35, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawQuark(b) {
    if (b.dead && game.endTimer < 1.6) return; // після вибуху бос зникає
    const cx = b.x + b.w / 2;
    const top = b.y;
    const white = b.flash > 0;
    const col = (c) => (white ? '#ffffff' : c);
    const face = game.hero.x + game.hero.w / 2 < cx ? -1 : 1; // дивиться на героя

    // Тінь.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.beginPath();
    ctx.ellipse(cx, GROUND + 3, 44, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(cx, top);
    ctx.scale(face, 1);

    // Полум'я реактивного ранця.
    const flick = rand(0.8, 1.2);
    const flame = ctx.createLinearGradient(0, 118, 0, 118 + 50 * flick);
    flame.addColorStop(0, '#fff6b0');
    flame.addColorStop(0.4, '#ffb347');
    flame.addColorStop(1, 'rgba(255, 80, 30, 0)');
    ctx.fillStyle = flame;
    for (const fx of [-22, 22]) {
      ctx.beginPath();
      ctx.moveTo(fx - 10, 118);
      ctx.lineTo(fx + 10, 118);
      ctx.lineTo(fx, 118 + 50 * flick);
      ctx.closePath();
      ctx.fill();
    }
    // Ранець.
    ctx.fillStyle = col('#5b6178');
    roundRect(-34, 70, 68, 50, 8);
    ctx.fill();
    ctx.fillStyle = col('#3b3f52');
    ctx.fillRect(-32, 112, 20, 8);
    ctx.fillRect(12, 112, 20, 8);

    // Халат.
    ctx.fillStyle = col('#eef3f7');
    ctx.beginPath();
    ctx.moveTo(-30, 60);
    ctx.lineTo(30, 60);
    ctx.lineTo(40, 126);
    ctx.lineTo(-40, 126);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = col('#c3ccd6');
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 62);
    ctx.lineTo(0, 126);
    ctx.stroke();
    // Краватка-метелик.
    ctx.fillStyle = col('#e8364f');
    ctx.beginPath();
    ctx.moveTo(0, 66);
    ctx.lineTo(-10, 60);
    ctx.lineTo(-10, 72);
    ctx.closePath();
    ctx.moveTo(0, 66);
    ctx.lineTo(10, 60);
    ctx.lineTo(10, 72);
    ctx.closePath();
    ctx.fill();

    // Рука з колбою (з боку героя).
    ctx.fillStyle = col('#eef3f7');
    ctx.fillRect(26, 72, 22, 12);
    ctx.fillStyle = col('#ffd7b0');
    ctx.beginPath();
    ctx.arc(52, 78, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = col('#7dff9a');
    ctx.beginPath();
    ctx.arc(56, 66, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = col('#d6f5ff');
    ctx.fillRect(53, 48, 6, 12);

    // Велика голова.
    ctx.fillStyle = col('#ffd7b0');
    ctx.beginPath();
    ctx.arc(0, 30, 34, 0, Math.PI * 2);
    ctx.fill();

    // Скуйовджене біле волосся.
    ctx.fillStyle = col('#f4f6ff');
    ctx.beginPath();
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * (1.05 + i * 0.09);
      const r = i % 2 ? 50 + Math.sin(b.t * 6 + i) * 3 : 34;
      ctx.lineTo(Math.cos(a) * r, 26 + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();

    // Окуляри-гоглі; світяться, коли заряджається лазер.
    const charging = b.state === 'laserWarn' || b.state === 'laserFire';
    ctx.fillStyle = col('#3b3f52');
    ctx.fillRect(-30, 20, 60, 6);
    for (const gx of [-12, 14]) {
      ctx.fillStyle = col('#6c5a3a');
      ctx.beginPath();
      ctx.arc(gx, 24, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = charging ? '#ff5470' : col('#8fe9ff');
      ctx.beginPath();
      ctx.arc(gx, 24, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    // Вуса.
    ctx.fillStyle = col('#f4f6ff');
    ctx.beginPath();
    ctx.ellipse(-8, 44, 12, 5, 0.3, 0, Math.PI * 2);
    ctx.ellipse(10, 44, 12, 5, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // DANGEN: темний володар підземелля у рогатому шоломі з плащем і ланцюгом.
  function drawDangenBody(b, x, alpha, white) {
    const col = (c) => (white ? '#ffffff' : c);
    const t = b.t;
    const crouch = b.state === 'dash' || b.state === 'dashWarn' ? 26 : 0;
    const top = GROUND - b.h + crouch;
    const cx = x + b.w / 2;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, top);
    ctx.scale(b.facing, 1);
    const enraged = b.phase === 2;

    // Плащ, що майорить позаду.
    ctx.fillStyle = col(enraged ? '#5a0d18' : '#3a0a14');
    ctx.beginPath();
    ctx.moveTo(-26, 40);
    for (let i = 0; i <= 5; i++) {
      ctx.lineTo(-30 - i * 6 + Math.sin(t * 5 + i) * 4, 40 + i * 20);
    }
    ctx.lineTo(10, 140 - crouch);
    ctx.lineTo(10, 40);
    ctx.closePath();
    ctx.fill();

    // Ноги в бронечоботах.
    ctx.fillStyle = col('#1b1622');
    ctx.fillRect(-22, 100, 16, 50 - crouch);
    ctx.fillRect(6, 100, 16, 50 - crouch);
    ctx.fillStyle = col('#3d3448');
    ctx.fillRect(-24, 136 - crouch, 20, 14);
    ctx.fillRect(4, 136 - crouch, 20, 14);

    // Тулуб-кіраса з руною, що світиться.
    const armor = ctx.createLinearGradient(-30, 0, 30, 0);
    armor.addColorStop(0, col('#2a2433'));
    armor.addColorStop(0.5, col('#5a5068'));
    armor.addColorStop(1, col('#211c29'));
    ctx.fillStyle = armor;
    roundRect(-30, 38, 60, 66, 10);
    ctx.fill();
    ctx.strokeStyle = white ? '#ffffff' : `rgba(255, 60, 80, ${0.6 + Math.sin(t * 4) * 0.3})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-10, 56);
    ctx.lineTo(0, 80);
    ctx.lineTo(10, 56);
    ctx.moveTo(0, 62);
    ctx.lineTo(0, 92);
    ctx.stroke();

    // Наплічники з шипами.
    ctx.fillStyle = col('#3d3448');
    for (const sx of [-34, 34]) {
      ctx.beginPath();
      ctx.arc(sx, 44, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = col('#8c8fa6');
      ctx.beginPath();
      ctx.moveTo(sx - 5, 34);
      ctx.lineTo(sx, 18);
      ctx.lineTo(sx + 5, 34);
      ctx.fill();
      ctx.fillStyle = col('#3d3448');
    }

    // Рука з ланцюгом (у бік героя).
    ctx.fillStyle = col('#2a2433');
    ctx.fillRect(28, 52, 26, 14);
    ctx.fillStyle = col('#5a5068');
    ctx.beginPath();
    ctx.arc(56, 60, 9, 0, Math.PI * 2);
    ctx.fill();
    if (!b.whip || !b.whip.active) {
      ctx.strokeStyle = col('#9aa0b5');
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.ellipse(58 + Math.sin(t * 3 + i) * 2, 70 + i * 8, 3, 5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Шолом з рогами і очима, що горять.
    ctx.fillStyle = col('#2a2433');
    ctx.beginPath();
    ctx.arc(0, 22, 22, Math.PI, 0);
    ctx.lineTo(22, 40);
    ctx.lineTo(-22, 40);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = col('#d8cfc0');
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * 16, 10);
      ctx.quadraticCurveTo(s * 40, 0, s * 34, -26);
      ctx.quadraticCurveTo(s * 30, -4, s * 10, 18);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#120c18';
    ctx.fillRect(-14, 22, 28, 7);
    ctx.save();
    ctx.shadowColor = '#ff2a4a';
    ctx.shadowBlur = enraged ? 18 : 10;
    ctx.fillStyle = enraged ? '#ff9f43' : '#ff2a4a';
    ctx.fillRect(-11, 23, 8, 4);
    ctx.fillRect(4, 23, 8, 4);
    ctx.restore();
    ctx.restore();
  }

  function drawDangen(b) {
    if (b.dead && game.endTimer < 1.6) return;
    // Тінь.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(b.x + b.w / 2, GROUND + 3, 46, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Шлейф тіней під час ривка.
    for (const g of b.ghosts) drawDangenBody(b, g.x, (g.life / 0.25) * 0.35, false);

    // Попередження ривка: червоний відблиск під ногами.
    if (b.state === 'dashWarn' && Math.floor(game.time * 14) % 2 === 0) {
      ctx.fillStyle = 'rgba(255, 60, 90, 0.35)';
      const from = Math.min(b.x, b.dashTarget);
      ctx.fillRect(from, GROUND - 6, Math.abs(b.dashTarget - b.x) + b.w, 6);
    }

    // Ланцюг-батіг.
    if (b.whip) {
      const box = whipBox(b);
      if (!b.whip.active) {
        if (Math.floor(game.time * 14) % 2 === 0) {
          ctx.strokeStyle = 'rgba(255, 90, 110, 0.9)';
          ctx.setLineDash([10, 8]);
          ctx.lineWidth = 2;
          ctx.strokeRect(box.x, box.y, box.w, box.h);
          ctx.setLineDash([]);
        }
      } else {
        ctx.strokeStyle = '#c9cede';
        ctx.lineWidth = 3;
        const startX = b.whip.dir === 1 ? b.x + b.w : b.x;
        for (let i = 0; i < 22; i++) {
          const px = startX + b.whip.dir * i * 10.5;
          const py = box.y + box.h / 2 + Math.sin(i * 0.9 + game.time * 40) * 6;
          ctx.beginPath();
          ctx.ellipse(px, py, 5, 3, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    drawDangenBody(b, b.x, 1, b.flash > 0);
  }

  function drawPillar(p) {
    if (p.warn > 0) {
      // Попередження: тріщина в підлозі світиться.
      ctx.fillStyle = `rgba(255, 120, 40, ${0.35 + Math.sin(game.time * 25) * 0.25})`;
      ctx.fillRect(p.x, GROUND - 6, p.w, 8);
      return;
    }
    ctx.save();
    const h = 210 * Math.min(1, (0.6 - p.fire) * 8 + 0.3);
    const g = ctx.createLinearGradient(0, GROUND - h, 0, GROUND);
    g.addColorStop(0, 'rgba(255, 220, 120, 0)');
    g.addColorStop(0.3, '#ff9f43');
    g.addColorStop(1, '#ff3d1f');
    ctx.shadowColor = '#ff6b3d';
    ctx.shadowBlur = 24;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(p.x, GROUND);
    for (let i = 0; i <= 6; i++) {
      ctx.lineTo(p.x + (p.w * i) / 6, GROUND - h + Math.sin(game.time * 30 + i * 2) * 10 * (i % 2));
    }
    ctx.lineTo(p.x + p.w, GROUND);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawFireball(f) {
    ctx.save();
    ctx.shadowColor = '#ff6b3d';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#ff9f43';
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.r * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawLaser(b) {
    if (!b.laser) return;
    const { y, h, firing } = b.laser;
    if (!firing) {
      // Попередження: миготлива червона смуга і знаки «!».
      if (Math.floor(game.time * 12) % 2 === 0) {
        ctx.fillStyle = 'rgba(255, 60, 90, 0.25)';
        ctx.fillRect(0, y, W, h);
        ctx.strokeStyle = 'rgba(255, 90, 110, 0.9)';
        ctx.setLineDash([12, 10]);
        ctx.lineWidth = 2;
        ctx.strokeRect(0, y, W, h);
        ctx.setLineDash([]);
      }
      ctx.fillStyle = '#ff5470';
      ctx.font = '26px Impact, sans-serif';
      ctx.textAlign = 'center';
      for (const x of [60, W / 2, W - 60]) ctx.fillText('!', x, y - 8);
      return;
    }
    ctx.save();
    ctx.shadowColor = '#ff5470';
    ctx.shadowBlur = 30;
    const beam = ctx.createLinearGradient(0, y, 0, y + h);
    beam.addColorStop(0, 'rgba(255, 84, 112, 0.6)');
    beam.addColorStop(0.5, '#ffffff');
    beam.addColorStop(1, 'rgba(255, 84, 112, 0.6)');
    ctx.fillStyle = beam;
    ctx.fillRect(0, y + rand(-2, 2), W, h);
    ctx.restore();
  }

  function drawFlask(f) {
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.rot);
    ctx.shadowColor = '#7dff9a';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#7dff9a';
    ctx.beginPath();
    ctx.arc(0, 3, f.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#d6f5ff';
    ctx.fillRect(-3, -f.r - 6, 6, 10);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.beginPath();
    ctx.arc(-3, 0, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPuddle(p) {
    ctx.save();
    ctx.globalAlpha = clamp(p.life / 0.6, 0, 1) * 0.9;
    ctx.fillStyle = '#3ccf6b';
    ctx.beginPath();
    ctx.ellipse(p.x + p.w / 2, GROUND - 2, p.w / 2, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c8ffd2';
    for (let i = 0; i < 3; i++) {
      const bx = p.x + 20 + i * 28;
      const by = GROUND - 6 - ((game.time * 30 + i * 9) % 14);
      ctx.beginPath();
      ctx.arc(bx, by, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawAtom(a) {
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.shadowColor = '#ff7bf2';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#ff7bf2';
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255, 190, 250, 0.9)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(0, 0, a.r, a.r * 0.4, a.spin + (i * Math.PI) / 3, 0, Math.PI * 2);
      ctx.stroke();
      const ea = a.spin * 2 + i * 2;
      const ex = Math.cos(ea) * a.r;
      const ey = Math.sin(ea) * a.r * 0.4;
      const rot = a.spin + (i * Math.PI) / 3;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex * Math.cos(rot) - ey * Math.sin(rot), ex * Math.sin(rot) + ey * Math.cos(rot), 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBullets() {
    ctx.save();
    for (const b of game.bullets) {
      b.trail.forEach((p, i) => {
        ctx.globalAlpha = ((i + 1) / b.trail.length) * 0.35;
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
  //  Інтерфейс
  // ============================================================
  function drawTitle(text, x, y, size, colors = ['#fff2b3', '#ffb347', '#e0452b'], glow = 'rgba(255, 120, 40, 0.8)') {
    ctx.save();
    ctx.font = `${size}px Impact, "Arial Black", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const grad = ctx.createLinearGradient(0, y - size / 2, 0, y + size / 2);
    grad.addColorStop(0, colors[0]);
    grad.addColorStop(0.5, colors[1]);
    grad.addColorStop(1, colors[2]);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#2a0f1f';
    ctx.strokeText(text, x, y + 5);
    ctx.shadowColor = glow;
    ctx.shadowBlur = 28;
    ctx.fillStyle = grad;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function drawButton(b, primary) {
    const hover = isOver(b);
    const pulse = 0.5 + Math.sin(game.time * 4) * 0.5;
    ctx.save();
    ctx.shadowColor = primary ? '#ff6b3d' : '#8a68c9';
    ctx.shadowBlur = hover ? 34 : primary ? 14 + pulse * 12 : 8;
    const bg = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
    if (primary) {
      bg.addColorStop(0, hover ? '#ff8a4c' : '#ff6b3d');
      bg.addColorStop(1, hover ? '#c2321f' : '#a3261a');
    } else {
      bg.addColorStop(0, hover ? '#6a52a3' : '#4b3a78');
      bg.addColorStop(1, hover ? '#3a2b66' : '#2a1f50');
    }
    ctx.fillStyle = bg;
    roundRect(b.x, b.y, b.w, b.h, 14);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = primary ? '#ffd9a8' : '#b9a8e6';
    ctx.lineWidth = 3;
    roundRect(b.x, b.y, b.w, b.h, 14);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = `${Math.round(b.h * 0.5)}px Impact, "Arial Black", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 2);
    ctx.textBaseline = 'alphabetic';
  }

  function drawMenu() {
    ctx.fillStyle = 'rgba(8, 4, 18, 0.55)';
    ctx.fillRect(0, 0, W, H);
    drawEffects();

    drawTitle('DANGEN MASTERS', W / 2, 170 + Math.sin(game.time * 2) * 6, 92);
    ctx.fillStyle = '#d9c8ff';
    ctx.font = 'bold 18px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('A   B O S S   R U S H', W / 2, 238);

    const [start] = buttonsFor('menu');
    drawButton(start, true);
    ctx.globalAlpha = 0.5 + (0.5 + Math.sin(game.time * 4) * 0.5) * 0.5;
    ctx.fillStyle = '#e4d9ff';
    ctx.font = '15px "Segoe UI", sans-serif';
    ctx.fillText('or press ENTER', W / 2, start.y + start.h + 28);
    ctx.globalAlpha = 1;

    ctx.font = 'bold 15px "Segoe UI", sans-serif';
    ctx.fillStyle = '#58e1ff';
    ctx.fillText('VS  PROFESSOR QUARK', W / 2 - 150, 500);
    ctx.fillStyle = '#ff5470';
    ctx.fillText('VS  DANGEN', W / 2 + 170, 500);

    // FR-8: найкращий час.
    if (game.bestTime !== null) {
      ctx.fillStyle = '#ffe066';
      ctx.font = 'bold 16px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`BEST TIME  ${formatTime(game.bestTime)}`, W / 2, 276);
    }

    ctx.fillStyle = '#6f6390';
    ctx.font = '12px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('P / Esc — pause   ·   M — sound', 12, H - 10);
    ctx.textAlign = 'right';
    ctx.fillText('v0.5', W - 12, H - 10);
  }

  function drawHeart(x, y, s, filled) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.bezierCurveTo(0, 0, -6, -2, -6, 3);
    ctx.bezierCurveTo(-6, 7, 0, 10, 0, 13);
    ctx.bezierCurveTo(0, 10, 6, 7, 6, 3);
    ctx.bezierCurveTo(6, -2, 0, 0, 0, 4);
    ctx.fillStyle = filled ? '#ff3d5a' : 'rgba(255, 255, 255, 0.15)';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = filled ? '#ffb3c0' : 'rgba(255, 255, 255, 0.35)';
    ctx.stroke();
    ctx.restore();
  }

  function drawHud() {
    const hero = game.hero;
    const b = game.boss;

    // Здоров'я героя — серця.
    ctx.fillStyle = 'rgba(10, 5, 22, 0.6)';
    roundRect(14, 12, 196, 52, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(176, 124, 255, 0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#b9a8e6';
    ctx.font = 'bold 12px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('HERO', 26, 32);
    for (let i = 0; i < CONFIG.heroMaxHp; i++) drawHeart(36 + i * 34, 36, 1.6, i < hero.hp);

    // Шкала здоров'я боса.
    if (b.state !== 'intro' || b.timer < 1.2) {
      const bw = 420;
      const bx = W / 2 - bw / 2 + 60;
      const by = 26;
      ctx.fillStyle = '#e4d9ff';
      ctx.font = 'bold 14px "Segoe UI", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(b.name, bx, by - 6);
      ctx.fillStyle = 'rgba(10, 5, 22, 0.75)';
      roundRect(bx - 3, by - 3, bw + 6, 22, 6);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(bx, by, (bw * b.hpShown) / b.maxHp, 16);
      const g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      if (b.kind === 'quark') {
        g.addColorStop(0, '#3ccf6b');
        g.addColorStop(1, '#58e1ff');
      } else {
        g.addColorStop(0, '#8a0f24');
        g.addColorStop(1, b.phase === 2 ? '#ff9f43' : '#ff5470');
      }
      ctx.fillStyle = g;
      ctx.fillRect(bx, by, (bw * b.hp) / b.maxHp, 16);
      if (b.kind === 'dangen') {
        // Позначка другої фази на 50 %.
        ctx.fillStyle = '#ffe066';
        ctx.fillRect(bx + bw / 2 - 1, by - 3, 2, 22);
        ctx.textAlign = 'right';
        ctx.fillStyle = b.phase === 2 ? '#ff9f43' : '#b9a8e6';
        ctx.font = 'bold 12px "Segoe UI", sans-serif';
        ctx.fillText(b.phase === 2 ? 'PHASE 2' : 'PHASE 1', bx + bw, by - 6);
      }
    }

    // Таймер бою і звук.
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(228, 217, 255, 0.8)';
    ctx.font = '18px Impact, "Arial Black", sans-serif';
    ctx.fillText(formatTime(game.fightTime), W - 18, 36);
    ctx.font = '12px "Segoe UI", sans-serif';
    ctx.fillStyle = Sound.muted ? '#ff5470' : 'rgba(228, 217, 255, 0.6)';
    ctx.fillText(Sound.muted ? 'SOUND OFF (M)' : 'SOUND ON (M)', W - 18, 56);
    ctx.fillStyle = 'rgba(228, 217, 255, 0.6)';
    ctx.fillText(`ROUND ${game.round} / 2`, W - 18, 74);
  }

  // FR-7: екран паузи.
  function drawPause() {
    ctx.fillStyle = 'rgba(8, 4, 18, 0.6)';
    ctx.fillRect(0, 0, W, H);
    drawTitle('PAUSED', W / 2, 220 + Math.sin(game.time * 3) * 4, 84, ['#ffffff', '#d9c8ff', '#8a68c9'], 'rgba(176, 124, 255, 0.8)');
    ctx.fillStyle = '#e4d9ff';
    ctx.font = 'bold 18px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('P / Esc — resume    ·    M — sound on/off', W / 2, 300);
    ctx.fillStyle = Sound.muted ? '#ff5470' : '#7dff9a';
    ctx.fillText(Sound.muted ? 'SOUND OFF' : 'SOUND ON', W / 2, 334);
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  // Заставка на початку бою.
  function drawIntro(b) {
    if (b.state !== 'intro') return;
    const total = b.kind === 'quark' ? 2.0 : 2.2;
    const p = 1 - b.timer / total; // 0..1
    const slide = Math.min(1, p * 3);
    const quark = b.kind === 'quark';
    ctx.save();
    ctx.globalAlpha = Math.min(1, b.timer * 2);
    ctx.fillStyle = quark ? 'rgba(8, 4, 18, 0.5)' : 'rgba(30, 0, 8, 0.6)';
    ctx.fillRect(0, 190, W, 130);
    ctx.fillStyle = quark ? '#58e1ff' : '#ff9f43';
    ctx.font = 'bold 20px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(quark ? 'ROUND 1' : 'ROUND 2  ·  FINAL BOSS', W / 2, 225);
    if (quark) {
      drawTitle('PROFESSOR QUARK', W / 2 + (1 - slide) * -500, 272, 64, ['#e8feff', '#58e1ff', '#2f6fd0'], 'rgba(88, 225, 255, 0.8)');
    } else {
      drawTitle('DANGEN', W / 2 + (1 - slide) * 500, 272, 78, ['#ffd0d6', '#ff5470', '#6a0a1c'], 'rgba(255, 40, 70, 0.9)');
    }
    ctx.restore();
  }

  function drawResult() {
    const win = game.scene === 'win';
    ctx.fillStyle = win ? 'rgba(8, 4, 18, 0.65)' : 'rgba(40, 0, 10, 0.7)';
    ctx.fillRect(0, 0, W, H);
    drawEffects();
    if (win) {
      drawTitle('VICTORY!', W / 2, 130, 100, ['#fff2b3', '#ffd36e', '#e0452b'], 'rgba(255, 200, 80, 0.8)');
      ctx.fillStyle = '#d9c8ff';
      ctx.font = 'bold 18px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('YOU ARE THE TRUE DANGEN MASTER', W / 2, 200);
      ctx.fillStyle = '#e4d9ff';
      ctx.font = 'bold 22px "Segoe UI", sans-serif';
      ctx.fillText(`TIME  ${formatTime(game.fightTime)}`, W / 2, 246);
      ctx.fillStyle = '#ffe066';
      ctx.font = 'bold 18px "Segoe UI", sans-serif';
      ctx.fillText(`BEST  ${formatTime(game.bestTime)}`, W / 2, 278);
      if (game.newRecord && Math.floor(game.time * 3) % 2 === 0) {
        ctx.fillStyle = '#7dff9a';
        ctx.font = '22px Impact, "Arial Black", sans-serif';
        ctx.fillText('NEW RECORD!', W / 2, 312);
      }
    } else {
      drawTitle('GAME OVER', W / 2, 170, 96, ['#ffd0d6', '#ff5470', '#8a0f24'], 'rgba(255, 60, 90, 0.8)');
      const b = game.boss;
      ctx.fillStyle = '#ffd0d6';
      ctx.font = 'bold 18px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${b.name} HP LEFT: ${Math.ceil((b.hp / b.maxHp) * 100)}%`, W / 2, 250);
    }
    const [retry, menu] = buttonsFor(game.scene);
    drawButton(retry, true);
    drawButton(menu, false);
    ctx.fillStyle = 'rgba(228, 217, 255, 0.7)';
    ctx.font = '14px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ENTER — retry', W / 2, 420);
  }

  function drawFightScene() {
    const b = game.boss;
    if (b.kind === 'quark') drawLabProps(game.time);
    else drawDungeonProps(game.time);
    for (const p of game.puddles) drawPuddle(p);
    for (const p of game.pillars) if (p.warn > 0) drawPillar(p);
    drawLaser(b);
    if (b.kind === 'quark') drawQuark(b);
    else drawDangen(b);
    drawHero(game.hero);
    for (const p of game.pillars) if (p.warn <= 0) drawPillar(p);
    for (const f of game.flasks) drawFlask(f);
    for (const a of game.atoms) drawAtom(a);
    for (const f of game.fireballs) drawFireball(f);
    drawBullets();
    drawEffects();
    drawHud();
    drawIntro(b);
  }

  function render() {
    ctx.save();
    if (shake > 0 && !game.paused) ctx.translate(rand(-shake, shake), rand(-shake, shake));
    drawBackground(game.time);

    if (game.scene === 'menu') {
      drawMenu();
    } else {
      // Бій видно і під екранами результату.
      drawFightScene();
      if (game.scene === 'gameover' || game.scene === 'win') drawResult();
      else if (game.paused) drawPause();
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
  window.dangen = { game, CONFIG, update, startFight, startRound2, hurtHero, particles, Sound, BEST_KEY };
})();
