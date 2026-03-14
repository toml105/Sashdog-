/* ===== MINI-GAMES ===== */

// Base class
class MiniGame {
  constructor() {
    this.name = '';
    this.description = '';
    this.ac = new AbortController();
    this.timers = [];
    this.rafs = [];
  }

  start(zone1, zone2, onComplete) {}

  cleanup() {
    this.ac.abort();
    this.timers.forEach(clearTimeout);
    this.timers.forEach(clearInterval);
    this.rafs.forEach(cancelAnimationFrame);
    this.timers = [];
    this.rafs = [];
  }

  setTimeout(fn, ms) {
    const id = setTimeout(fn, ms);
    this.timers.push(id);
    return id;
  }

  setInterval(fn, ms) {
    const id = setInterval(fn, ms);
    this.timers.push(id);
    return id;
  }

  raf(fn) {
    const id = requestAnimationFrame(fn);
    this.rafs.push(id);
    return id;
  }
}


// ===== 1. SPEED TAP =====
class SpeedTap extends MiniGame {
  constructor() {
    super();
    this.name = 'Speed Tap';
    this.description = 'Tap as fast as you can!';
  }

  start(zone1, zone2, onComplete) {
    const DURATION = 5000;
    const counts = [0, 0];
    const signal = this.ac.signal;
    const startTime = performance.now();

    [zone1, zone2].forEach((zone, idx) => {
      const counter = document.createElement('div');
      counter.className = 'game-counter';
      counter.textContent = '0';
      counter.setAttribute('aria-live', 'off');

      const timer = document.createElement('div');
      timer.className = 'game-timer';
      timer.textContent = '5.0s';

      zone.appendChild(timer);
      zone.appendChild(counter);

      zone.addEventListener('pointerdown', e => {
        e.preventDefault();
        counts[idx]++;
        counter.textContent = counts[idx];
        Sound.tap();
        Haptics.tap();
        const rect = zone.getBoundingClientRect();
        // For P2, the zone is rotated, so adjust coords
        Particles.burst(e.clientX, e.clientY, 6);
      }, { signal });
    });

    // Timer update
    const updateTimer = () => {
      const elapsed = performance.now() - startTime;
      const remaining = Math.max(0, (DURATION - elapsed) / 1000);
      const timeStr = remaining.toFixed(1) + 's';
      zone1.querySelector('.game-timer').textContent = timeStr;
      zone2.querySelector('.game-timer').textContent = timeStr;

      if (elapsed < DURATION) {
        this.raf(updateTimer);
      }
    };
    this.raf(updateTimer);

    // End
    this.setTimeout(() => {
      this.ac.abort();
      let winner;
      if (counts[0] > counts[1]) winner = 0;
      else if (counts[1] > counts[0]) winner = 1;
      else winner = -1;
      if (typeof announce === 'function') announce(`Speed Tap: ${counts[0]} vs ${counts[1]}`);
      onComplete(winner);
    }, DURATION);
  }
}


// ===== 2. QUICK DRAW =====
class QuickDraw extends MiniGame {
  constructor() {
    super();
    this.name = 'Quick Draw';
    this.description = 'Wait for the whistle... then tap!';
  }

  start(zone1, zone2, onComplete) {
    const signal = this.ac.signal;
    let phase = 'WAITING'; // WAITING -> READY -> DONE
    const delay = 2000 + Math.random() * 3000;

    const labels = [];
    [zone1, zone2].forEach(zone => {
      const label = document.createElement('div');
      label.className = 'game-label game-label-wait';
      label.textContent = 'WAIT...';
      zone.appendChild(label);
      labels.push(label);
    });

    const finish = (winner, msg) => {
      if (phase === 'DONE') return;
      phase = 'DONE';
      this.ac.abort();
      if (typeof announce === 'function') announce(msg);
      this.setTimeout(() => onComplete(winner), 500);
    };

    // Listen for taps
    [zone1, zone2].forEach((zone, idx) => {
      zone.addEventListener('pointerdown', e => {
        e.preventDefault();
        if (phase === 'WAITING') {
          // False start!
          Sound.buzzer();
          Haptics.buzz();
          labels[idx].textContent = 'TOO EARLY!';
          labels[idx].className = 'game-label game-label-fail';
          finish(idx === 0 ? 1 : 0, `${idx === 0 ? 'Player 1' : 'Player 2'} jumped early!`);
        } else if (phase === 'READY') {
          Sound.tap();
          Haptics.tap();
          Particles.burst(e.clientX, e.clientY, 15);
          finish(idx, `${idx === 0 ? 'Player 1' : 'Player 2'} was fastest!`);
        }
      }, { signal });
    });

    // Reveal
    this.setTimeout(() => {
      if (phase !== 'WAITING') return;
      phase = 'READY';
      Sound.whistle();
      Haptics.buzz();
      labels.forEach(l => {
        l.textContent = 'TAP!';
        l.className = 'game-label game-label-go';
      });

      // Timeout if nobody taps in 5s
      this.setTimeout(() => {
        if (phase === 'READY') finish(-1, 'Nobody tapped!');
      }, 5000);
    }, delay);
  }
}


// ===== 3. TUG OF WAR =====
class TugOfWar extends MiniGame {
  constructor() {
    super();
    this.name = 'Tug of War';
    this.description = 'Tap to pull the ball your way!';
  }

  start(zone1, zone2, onComplete) {
    const DURATION = 8000;
    const signal = this.ac.signal;
    let pos = 0.5; // 0 = P1 wins, 1 = P2 wins
    const STEP = 0.012;
    let done = false;
    const startTime = performance.now();

    // Build UI in game screen (shared across both zones)
    // We use zone1's parent (the game screen) for the track
    const gameScreen = zone1.parentElement;

    // Labels in each zone
    const makeLabel = (zone, text) => {
      const l = document.createElement('div');
      l.className = 'game-label';
      l.textContent = text;
      l.style.color = 'var(--gold-light)';
      l.style.opacity = '0.7';
      zone.appendChild(l);
      return l;
    };

    makeLabel(zone1, 'TAP! TAP! TAP!');
    makeLabel(zone2, 'TAP! TAP! TAP!');

    // Track and ball (in game divider's place, or overlay)
    const track = document.createElement('div');
    track.className = 'tow-track';
    const ball = document.createElement('div');
    ball.className = 'tow-ball';
    ball.style.left = '50%';
    track.appendChild(ball);
    gameScreen.appendChild(track);

    // Goal markers
    const goalP1 = document.createElement('div');
    goalP1.className = 'tow-goal tow-goal-p1';
    const goalP2 = document.createElement('div');
    goalP2.className = 'tow-goal tow-goal-p2';
    track.appendChild(goalP1);
    track.appendChild(goalP2);

    const finish = (winner) => {
      if (done) return;
      done = true;
      this.ac.abort();
      // Cleanup extra elements
      this.setTimeout(() => {
        track.remove();
        onComplete(winner);
      }, 300);
    };

    // Tap handlers
    zone1.addEventListener('pointerdown', e => {
      e.preventDefault();
      pos -= STEP;
      Sound.tap();
      Haptics.tap();
      Particles.burst(e.clientX, e.clientY, 4);
      if (pos <= 0.15) finish(0);
    }, { signal });

    zone2.addEventListener('pointerdown', e => {
      e.preventDefault();
      pos += STEP;
      Sound.tap();
      Haptics.tap();
      Particles.burst(e.clientX, e.clientY, 4);
      if (pos >= 0.85) finish(1);
    }, { signal });

    // Animate ball
    const animate = () => {
      if (done) return;
      const pct = 10 + pos * 80; // 10% to 90% range
      ball.style.left = pct + '%';
      this.raf(animate);
    };
    this.raf(animate);

    // Timer
    const timerLabel1 = document.createElement('div');
    timerLabel1.className = 'game-timer';
    zone1.appendChild(timerLabel1);
    const timerLabel2 = document.createElement('div');
    timerLabel2.className = 'game-timer';
    zone2.appendChild(timerLabel2);

    const updateTimer = () => {
      if (done) return;
      const elapsed = performance.now() - startTime;
      const remaining = Math.max(0, (DURATION - elapsed) / 1000);
      const t = remaining.toFixed(1) + 's';
      timerLabel1.textContent = t;
      timerLabel2.textContent = t;
      if (elapsed < DURATION) this.raf(updateTimer);
    };
    this.raf(updateTimer);

    // Timeout
    this.setTimeout(() => {
      if (pos < 0.5) finish(0);
      else if (pos > 0.5) finish(1);
      else finish(-1);
    }, DURATION);
  }
}


// ===== 4. MEMORY MATCH =====
class MemoryMatch extends MiniGame {
  constructor() {
    super();
    this.name = 'Memory Match';
    this.description = 'Repeat the flashing pattern!';
  }

  start(zone1, zone2, onComplete) {
    const signal = this.ac.signal;
    const SEQ_LEN = 4;
    const sequence = Array.from({ length: SEQ_LEN }, () => Math.floor(Math.random() * 4));
    const progress = [0, 0]; // how far each player is
    const locked = [false, false];
    let done = false;

    const finish = (winner) => {
      if (done) return;
      done = true;
      this.ac.abort();
      if (typeof announce === 'function') announce(`Memory Match complete`);
      this.setTimeout(() => onComplete(winner), 500);
    };

    // Build grids
    const grids = [zone1, zone2].map((zone, zoneIdx) => {
      const grid = document.createElement('div');
      grid.className = 'memory-grid';
      const btns = [];
      for (let i = 0; i < 4; i++) {
        const btn = document.createElement('button');
        btn.className = `memory-btn memory-c${i}`;
        btn.setAttribute('aria-label', ['Green', 'Gold', 'White', 'Red'][i]);
        btn.addEventListener('pointerdown', e => {
          e.preventDefault();
          if (locked[zoneIdx] || !grid.classList.contains('active')) return;
          Sound.tap();
          Haptics.tap();
          if (i === sequence[progress[zoneIdx]]) {
            btn.classList.add('correct');
            this.setTimeout(() => btn.classList.remove('correct'), 200);
            progress[zoneIdx]++;
            if (progress[zoneIdx] >= SEQ_LEN) {
              finish(zoneIdx);
            }
          } else {
            btn.classList.add('wrong');
            this.setTimeout(() => btn.classList.remove('wrong'), 300);
            Sound.buzzer();
            locked[zoneIdx] = true;
            // Check if both locked
            if (locked[0] && locked[1]) {
              // Who got further?
              if (progress[0] > progress[1]) finish(0);
              else if (progress[1] > progress[0]) finish(1);
              else finish(-1);
            }
          }
        }, { signal });
        btns.push(btn);
        grid.appendChild(btn);
      }
      zone.appendChild(grid);

      // Instruction
      const label = document.createElement('div');
      label.className = 'game-label';
      label.textContent = 'Watch closely...';
      label.style.color = 'var(--gold-light)';
      label.style.marginTop = '0.5rem';
      zone.appendChild(label);

      return { grid, btns, label };
    });

    // Flash sequence
    let flashIdx = 0;
    const flashNext = () => {
      if (flashIdx >= SEQ_LEN) {
        // Activate grids
        grids.forEach(g => {
          g.grid.classList.add('active');
          g.label.textContent = 'Your turn!';
          g.label.style.color = 'var(--gold)';
        });
        // Timeout after 10s
        this.setTimeout(() => {
          if (progress[0] > progress[1]) finish(0);
          else if (progress[1] > progress[0]) finish(1);
          else finish(-1);
        }, 10000);
        return;
      }

      const colorIdx = sequence[flashIdx];
      grids.forEach(g => {
        g.btns[colorIdx].classList.add('flash');
      });
      Sound.countdown(colorIdx + 1);

      this.setTimeout(() => {
        grids.forEach(g => g.btns[colorIdx].classList.remove('flash'));
        flashIdx++;
        this.setTimeout(flashNext, 300);
      }, 500);
    };

    this.setTimeout(flashNext, 800);
  }
}


// ===== 5. HOLD STEADY =====
class HoldSteady extends MiniGame {
  constructor() {
    super();
    this.name = 'Hold Steady';
    this.description = 'Hold for exactly the target time!';
  }

  start(zone1, zone2, onComplete) {
    const signal = this.ac.signal;
    const targets = [2.0, 2.5, 3.0, 3.5, 4.0];
    const target = targets[Math.floor(Math.random() * targets.length)];
    const results = [null, null];
    const holding = [false, false];
    const startTimes = [0, 0];
    let done = false;

    const finish = () => {
      if (done) return;
      done = true;
      this.ac.abort();
      if (results[0] === null && results[1] === null) { onComplete(-1); return; }
      if (results[0] === null) { onComplete(1); return; }
      if (results[1] === null) { onComplete(0); return; }
      const diff0 = Math.abs(results[0] - target);
      const diff1 = Math.abs(results[1] - target);
      if (diff0 < diff1) onComplete(0);
      else if (diff1 < diff0) onComplete(1);
      else onComplete(-1);
    };

    [zone1, zone2].forEach((zone, idx) => {
      const targetEl = document.createElement('div');
      targetEl.className = 'hold-target';
      targetEl.textContent = `Target: ${target.toFixed(2)}s`;

      const timerEl = document.createElement('div');
      timerEl.className = 'hold-timer';
      timerEl.textContent = '0.00';

      const promptEl = document.createElement('div');
      promptEl.className = 'hold-prompt';
      promptEl.textContent = 'Press & hold';

      const resultEl = document.createElement('div');
      resultEl.className = 'hold-result';
      resultEl.hidden = true;

      zone.appendChild(targetEl);
      zone.appendChild(timerEl);
      zone.appendChild(promptEl);
      zone.appendChild(resultEl);

      // Running timer display
      let animId;
      const updateDisplay = () => {
        if (!holding[idx]) return;
        const elapsed = (performance.now() - startTimes[idx]) / 1000;
        timerEl.textContent = elapsed.toFixed(2);
        animId = requestAnimationFrame(updateDisplay);
        this.rafs.push(animId);
      };

      zone.addEventListener('pointerdown', e => {
        e.preventDefault();
        if (results[idx] !== null) return;
        holding[idx] = true;
        startTimes[idx] = performance.now();
        Sound.tap();
        Haptics.tap();
        promptEl.textContent = 'Release!';
        promptEl.style.color = 'var(--gold)';
        updateDisplay();
      }, { signal });

      zone.addEventListener('pointerup', e => {
        e.preventDefault();
        if (!holding[idx] || results[idx] !== null) return;
        holding[idx] = false;
        const elapsed = (performance.now() - startTimes[idx]) / 1000;
        results[idx] = elapsed;
        timerEl.textContent = elapsed.toFixed(2);
        cancelAnimationFrame(animId);

        const diff = Math.abs(elapsed - target);
        resultEl.hidden = false;
        resultEl.textContent = `Off by ${diff.toFixed(2)}s`;
        promptEl.textContent = 'Done!';

        // Check if both done
        if (results[0] !== null && results[1] !== null) {
          this.setTimeout(finish, 800);
        }
      }, { signal });

      // Also handle pointer leaving the zone
      zone.addEventListener('pointerleave', e => {
        if (holding[idx] && results[idx] === null) {
          zone.dispatchEvent(new PointerEvent('pointerup'));
        }
      }, { signal });
    });

    // Timeout: 12 seconds max
    this.setTimeout(() => {
      // Stop any active holds
      [0, 1].forEach(idx => {
        if (holding[idx] && results[idx] === null) {
          holding[idx] = false;
          results[idx] = (performance.now() - startTimes[idx]) / 1000;
        }
      });
      finish();
    }, 12000);
  }
}
