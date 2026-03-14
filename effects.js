/* ===== EFFECTS: Sound, Particles, Haptics ===== */

// ---- SOUND ENGINE ----
const Sound = (() => {
  let ctx = null;
  let muted = false;

  function getCtx() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function osc(type, freq, duration, startTime, gain = 0.3) {
    if (muted) return;
    const c = getCtx();
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, startTime || c.currentTime);
    g.gain.setValueAtTime(gain, startTime || c.currentTime);
    g.gain.linearRampToValueAtTime(0, (startTime || c.currentTime) + duration);
    o.connect(g).connect(c.destination);
    o.start(startTime || c.currentTime);
    o.stop((startTime || c.currentTime) + duration);
  }

  return {
    get muted() { return muted; },
    set muted(v) { muted = v; },

    unlock() { getCtx(); },

    tap() {
      if (muted) return;
      osc('triangle', 600, 0.03);
    },

    whistle() {
      if (muted) return;
      const c = getCtx();
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(800, c.currentTime);
      o.frequency.linearRampToValueAtTime(2000, c.currentTime + 0.3);
      g.gain.setValueAtTime(0.25, c.currentTime);
      g.gain.linearRampToValueAtTime(0, c.currentTime + 0.35);
      o.connect(g).connect(c.destination);
      o.start();
      o.stop(c.currentTime + 0.35);
    },

    buzzer() {
      if (muted) return;
      osc('sawtooth', 150, 0.25, undefined, 0.2);
    },

    countdown(n) {
      if (muted) return;
      osc('sine', 400 + n * 200, 0.1, undefined, 0.2);
    },

    win() {
      if (muted) return;
      const c = getCtx();
      const t = c.currentTime;
      osc('sine', 523, 0.15, t, 0.25);
      osc('sine', 659, 0.15, t + 0.15, 0.25);
      osc('sine', 784, 0.25, t + 0.3, 0.25);
    },

    drink() {
      if (muted) return;
      const c = getCtx();
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(400, c.currentTime);
      o.frequency.linearRampToValueAtTime(100, c.currentTime + 0.5);
      g.gain.setValueAtTime(0.15, c.currentTime);
      const lfo = c.createOscillator();
      const lfoGain = c.createGain();
      lfo.frequency.setValueAtTime(8, c.currentTime);
      lfoGain.gain.setValueAtTime(0.15, c.currentTime);
      lfo.connect(lfoGain).connect(g.gain);
      o.connect(g).connect(c.destination);
      lfo.start();
      o.start();
      o.stop(c.currentTime + 0.5);
      lfo.stop(c.currentTime + 0.5);
    },

    gameOver() {
      if (muted) return;
      const c = getCtx();
      const t = c.currentTime;
      osc('sine', 523, 0.2, t, 0.25);
      osc('sine', 659, 0.2, t + 0.2, 0.25);
      osc('sine', 784, 0.2, t + 0.4, 0.25);
      osc('sine', 1047, 0.4, t + 0.6, 0.3);
    }
  };
})();


// ---- PARTICLE SYSTEM ----
const Particles = (() => {
  let canvas, ctx;
  let particles = [];
  let running = false;
  const MAX = 200;

  function init() {
    canvas = document.getElementById('particles');
    ctx = canvas.getContext('2d');
    resize();
    window.addEventListener('resize', resize);
  }

  function resize() {
    if (!canvas) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }

  function spawn(p) {
    if (particles.length >= MAX) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    particles.push(p);
    if (!running) { running = true; loop(); }
  }

  function loop() {
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life++;
      if (p.life > p.maxLife) { particles.splice(i, 1); continue; }
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity || 0;
      p.rotation += p.rotSpeed || 0;
      const alpha = 1 - p.life / p.maxLife;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation || 0);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      }
      ctx.restore();
    }
    if (particles.length > 0) {
      requestAnimationFrame(loop);
    } else {
      running = false;
    }
  }

  const COLORS = ['#d4a843', '#f0d78c', '#f5f5f0', '#40916c', '#c0392b'];

  return {
    init,

    confetti(x, y, count = 60) {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 2 + Math.random() * 6;
        spawn({
          x, y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 3,
          gravity: 0.15,
          size: 4 + Math.random() * 6,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
          shape: Math.random() > 0.5 ? 'circle' : 'rect',
          rotation: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * 0.2,
          life: 0,
          maxLife: 60 + Math.random() * 40
        });
      }
    },

    burst(x, y, count = 12) {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1 + Math.random() * 3;
        spawn({
          x, y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          gravity: 0,
          size: 2 + Math.random() * 3,
          color: COLORS[Math.floor(Math.random() * 2)],
          shape: 'circle',
          rotation: 0,
          rotSpeed: 0,
          life: 0,
          maxLife: 20 + Math.random() * 15
        });
      }
    },

    clear() {
      particles = [];
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      running = false;
    }
  };
})();


// ---- HAPTICS ----
const Haptics = {
  canVibrate: typeof navigator !== 'undefined' && 'vibrate' in navigator,
  tap()  { this.canVibrate && navigator.vibrate(15); },
  win()  { this.canVibrate && navigator.vibrate([50, 30, 100]); },
  lose() { this.canVibrate && navigator.vibrate([200, 50, 200, 50, 200]); },
  buzz() { this.canVibrate && navigator.vibrate(100); }
};
