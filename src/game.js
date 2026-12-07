// «Зоряний збирач» — версія 0.1
// FR-1: корабель рухається ← → / A D у межах поля.
// FR-2: зверху падають зірки; спіймана зірка = +1 очко, рахунок на екрані.

(() => {
  'use strict';

  // ---------- Налаштування ----------
  const CONFIG = {
    shipWidth: 50,
    shipHeight: 24,
    shipSpeed: 320,          // пікселів за секунду
    starRadius: 10,
    starSpeed: 140,          // пікселів за секунду
    starSpawnInterval: 0.8,  // секунд між появою зірок
    maxFrameTime: 0.05,      // обмеження кроку часу (якщо вкладка «заснула»)
  };

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  // ---------- Стан гри ----------
  const state = {
    ship: {
      x: (W - CONFIG.shipWidth) / 2,           // лівий край корабля
      y: H - CONFIG.shipHeight - 16,           // верхній край корабля
      w: CONFIG.shipWidth,
      h: CONFIG.shipHeight,
    },
    stars: [],          // { x, y, r } — центр і радіус
    score: 0,
    spawnTimer: 0,      // скільки секунд минуло від появи останньої зірки
  };

  // ---------- Керування ----------
  // Використовуємо event.code (фізична клавіша), щоб A/D працювали
  // за будь-якої розкладки клавіатури (укр./рос./англ.).
  const pressed = new Set();
  const LEFT_KEYS = ['ArrowLeft', 'KeyA'];
  const RIGHT_KEYS = ['ArrowRight', 'KeyD'];

  window.addEventListener('keydown', (e) => {
    if (LEFT_KEYS.includes(e.code) || RIGHT_KEYS.includes(e.code)) {
      pressed.add(e.code);
      e.preventDefault(); // стрілки не повинні прокручувати сторінку
    }
  });
  window.addEventListener('keyup', (e) => pressed.delete(e.code));
  // Якщо вікно втратило фокус, відпускаємо всі клавіші, щоб корабель не «їхав» сам.
  window.addEventListener('blur', () => pressed.clear());

  const isDown = (keys) => keys.some((k) => pressed.has(k));

  // ---------- Логіка ----------
  function updateShip(dt) {
    let dir = 0;
    if (isDown(LEFT_KEYS)) dir -= 1;
    if (isDown(RIGHT_KEYS)) dir += 1;

    const ship = state.ship;
    ship.x += dir * CONFIG.shipSpeed * dt;
    // FR-1: не виходимо за межі поля.
    ship.x = Math.max(0, Math.min(W - ship.w, ship.x));
  }

  function spawnStar() {
    const r = CONFIG.starRadius;
    state.stars.push({
      x: r + Math.random() * (W - 2 * r), // випадкова позиція по горизонталі
      y: -r,                              // з'являється трохи вище поля
      r,
    });
  }

  // Чи перетинається коло (зірка) з прямокутником (корабель).
  function circleHitsRect(c, rect) {
    const nearestX = Math.max(rect.x, Math.min(c.x, rect.x + rect.w));
    const nearestY = Math.max(rect.y, Math.min(c.y, rect.y + rect.h));
    const dx = c.x - nearestX;
    const dy = c.y - nearestY;
    return dx * dx + dy * dy <= c.r * c.r;
  }

  function updateStars(dt) {
    state.spawnTimer += dt;
    if (state.spawnTimer >= CONFIG.starSpawnInterval) {
      state.spawnTimer -= CONFIG.starSpawnInterval;
      spawnStar();
    }

    for (const star of state.stars) star.y += CONFIG.starSpeed * dt;

    // Залишаємо лише зірки, які не спіймані і ще не впали за нижній край.
    state.stars = state.stars.filter((star) => {
      if (circleHitsRect(star, state.ship)) {
        state.score += 1; // FR-2: +1 очко за зірку
        return false;
      }
      return star.y - star.r <= H;
    });
  }

  function update(dt) {
    updateShip(dt);
    updateStars(dt);
  }

  // ---------- Малювання ----------
  function drawShip() {
    const { x, y, w, h } = state.ship;
    ctx.fillStyle = '#4fc3f7';
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);      // ніс
    ctx.lineTo(x + w, y + h);      // правий кут
    ctx.lineTo(x, y + h);          // лівий кут
    ctx.closePath();
    ctx.fill();
  }

  // П'ятикутна зірка з центром (cx, cy).
  function drawStar(cx, cy, outer) {
    const inner = outer * 0.45;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const radius = i % 2 === 0 ? outer : inner;
      const angle = -Math.PI / 2 + (i * Math.PI) / 5;
      ctx.lineTo(cx + radius * Math.cos(angle), cy + radius * Math.sin(angle));
    }
    ctx.closePath();
    ctx.fill();
  }

  function drawHud() {
    ctx.fillStyle = '#e6e9f5';
    ctx.font = 'bold 20px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Рахунок: ${state.score}`, 12, 10);
  }

  function render() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#ffd84d';
    for (const star of state.stars) drawStar(star.x, star.y, star.r);
    drawShip();
    drawHud();
  }

  // ---------- Ігровий цикл ----------
  // NFR-3: рух множиться на dt (секунди між кадрами), тому швидкість
  // однакова і при 60, і при 144 кадрах за секунду.
  let lastTime = performance.now();

  function frame(now) {
    const dt = Math.min((now - lastTime) / 1000, CONFIG.maxFrameTime);
    lastTime = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);

  // Доступ до стану для налагодження в консолі браузера.
  window.starCatcher = { state, CONFIG, update };
})();
