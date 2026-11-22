// Pixel effects: confetti, star bursts, floating text, banners, screen flash.
// The canvas loop only runs while particles are alive, then stops.
(function () {
  'use strict';

  const PX = 2; // one confetti "pixel" = 2 CSS px
  const COLORS = ['#ffcd75', '#a7f070', '#41a6f6', '#73eff7', '#ef7d57', '#b13e53', '#f4f4f4'];

  const canvas = document.getElementById('fx');
  const layer = document.getElementById('fx-layer');
  const ctx = canvas.getContext('2d');
  let particles = [];
  let running = false;

  function resize() {
    canvas.width = Math.ceil(window.innerWidth / PX);
    canvas.height = Math.ceil(window.innerHeight / PX);
    ctx.imageSmoothingEnabled = false;
  }
  window.addEventListener('resize', resize);
  resize();

  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  function loop() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles = particles.filter((p) => p.life > 0);
    for (const p of particles) {
      p.vy += p.gravity;
      p.vx *= p.drag;
      p.vy *= p.drag;
      p.x += p.vx;
      p.y += p.vy;
      p.life--;
      if (p.life < 10 && p.life % 2) continue; // blink out at the end
      ctx.fillStyle = p.color;
      const x = Math.round(p.x);
      const y = Math.round(p.y);
      if (p.star) {
        ctx.fillRect(x - 1, y, 3, 1);
        ctx.fillRect(x, y - 1, 1, 3);
      } else {
        ctx.fillRect(x, y, p.size, p.size);
      }
    }
    if (particles.length) requestAnimationFrame(loop);
    else { running = false; ctx.clearRect(0, 0, canvas.width, canvas.height); }
  }

  function add(list) {
    if (document.hidden) return;
    particles.push(...list);
    if (!running) { running = true; requestAnimationFrame(loop); }
  }

  const Fx = {
    // Pixel-square confetti fountain from a point (CSS px).
    confetti(x, y, count = 36) {
      add(Array.from({ length: count }, () => ({
        x: x / PX, y: y / PX,
        vx: rand(-2.2, 2.2), vy: rand(-4.2, -1.5),
        gravity: 0.16, drag: 0.985,
        size: Math.random() < 0.3 ? 2 : 1,
        color: pick(COLORS),
        life: Math.round(rand(45, 75)),
      })));
    },

    // Radial burst of little stars (level-up).
    burst(x, y, count = 48) {
      add(Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2 + rand(-0.1, 0.1);
        const speed = rand(1.5, 3.5);
        return {
          x: x / PX, y: y / PX,
          vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
          gravity: 0.02, drag: 0.96,
          star: true,
          color: pick(['#ffcd75', '#f4f4f4', '#73eff7']),
          life: Math.round(rand(50, 80)),
        };
      }));
    },

    floatText(text, x, y, cls = '') {
      const el = document.createElement('div');
      el.className = `float-text ${cls}`;
      el.textContent = text;
      el.style.left = `${Math.round(x)}px`;
      el.style.top = `${Math.round(y)}px`;
      el.addEventListener('animationend', () => el.remove());
      layer.append(el);
    },

    flash() {
      const el = document.createElement('div');
      el.className = 'flash';
      el.addEventListener('animationend', () => el.remove());
      layer.append(el);
    },

    // Banner that drops in, holds, and leaves. Resolves when gone.
    banner(title, subtitle) {
      return new Promise((resolve) => {
        const el = document.createElement('div');
        el.className = 'banner';
        const t = document.createElement('div');
        t.className = 'banner-title';
        t.textContent = title;
        el.append(t);
        if (subtitle) {
          const s = document.createElement('div');
          s.className = 'banner-sub';
          s.textContent = subtitle;
          el.append(s);
        }
        el.addEventListener('animationend', () => { el.remove(); resolve(); });
        layer.append(el);
      });
    },
  };

  window.Fx = Fx;
})();
