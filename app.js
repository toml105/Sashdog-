/* ===== RUGBY RUMBLE — App State Machine ===== */

const App = (() => {
  // State
  let state = 'WELCOME';
  let players = [{ name: 'Player 1', score: 0 }, { name: 'Player 2', score: 0 }];
  let totalRounds = 7;
  let currentRound = 0;
  let drinkMode = true;
  let gameOrder = [];
  let currentGame = null;
  let readyState = [false, false];
  let deferredInstallPrompt = null;
  let wakeLock = null;

  // Mini-game registry
  const GAMES = [
    { cls: () => new SpeedTap(),    name: 'Speed Tap',     desc: 'Tap as fast as you can!' },
    { cls: () => new QuickDraw(),   name: 'Quick Draw',    desc: 'Wait for the whistle... then tap!' },
    { cls: () => new TugOfWar(),    name: 'Tug of War',    desc: 'Tap to pull the ball your way!' },
    { cls: () => new MemoryMatch(), name: 'Memory Match',  desc: 'Repeat the flashing pattern!' },
    { cls: () => new HoldSteady(),  name: 'Hold Steady',   desc: 'Hold for exactly the target time!' },
  ];

  // DOM refs
  const $ = id => document.getElementById(id);
  const screens = {};
  const screenIds = ['screen-welcome', 'screen-setup', 'screen-scoreboard', 'screen-countdown', 'screen-game', 'screen-result', 'screen-gameover'];

  // ---- INIT ----
  function init() {
    Particles.init();
    screenIds.forEach(id => screens[id] = $(id));

    // Welcome: tap to start
    screens['screen-welcome'].addEventListener('pointerdown', onWelcomeTap, { once: true });

    // Install prompt
    window.addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      deferredInstallPrompt = e;
      const btn = $('btn-install');
      btn.hidden = false;
      btn.addEventListener('click', () => {
        deferredInstallPrompt.prompt();
        deferredInstallPrompt = null;
        btn.hidden = true;
      });
    });

    // Setup: round buttons
    document.querySelectorAll('.btn-round').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.btn-round').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        totalRounds = parseInt(btn.dataset.rounds);
      });
    });

    // Setup: kick off
    $('btn-kickoff').addEventListener('click', onKickOff);

    // Scoreboard: ready buttons
    $('btn-ready-p1').addEventListener('pointerdown', () => onReady(0));
    $('btn-ready-p2').addEventListener('pointerdown', () => onReady(1));

    // Mute toggle
    $('btn-mute').addEventListener('click', () => {
      Sound.muted = !Sound.muted;
      $('btn-mute').querySelector('.mute-icon').textContent = Sound.muted ? '\u{1F507}' : '\u{1F50A}';
      try { localStorage.setItem('rr-muted', Sound.muted); } catch {}
    });
    try { Sound.muted = localStorage.getItem('rr-muted') === 'true'; } catch {}
    $('btn-mute').querySelector('.mute-icon').textContent = Sound.muted ? '\u{1F507}' : '\u{1F50A}';

    // Result: tap to continue
    screens['screen-result'].addEventListener('pointerdown', onResultTap);

    // Game over: play again
    $('btn-playagain').addEventListener('click', () => showScreen('screen-setup'));
  }

  // ---- SCREEN TRANSITIONS ----
  function showScreen(id) {
    Object.values(screens).forEach(s => { s.classList.remove('screen-active'); });
    // Small delay for transition
    requestAnimationFrame(() => {
      screens[id].classList.add('screen-active');
      state = id;
    });
  }

  // ---- WELCOME ----
  function onWelcomeTap() {
    Sound.unlock();
    // Request fullscreen
    try { document.documentElement.requestFullscreen?.(); } catch {}
    // Request wake lock
    requestWakeLock();
    showScreen('screen-setup');
  }

  // ---- SETUP ----
  function onKickOff() {
    players[0].name = $('input-p1').value.trim() || 'Player 1';
    players[1].name = $('input-p2').value.trim() || 'Player 2';
    players[0].score = 0;
    players[1].score = 0;
    drinkMode = $('drink-mode').checked;
    currentRound = 0;

    // Build game order: shuffle, repeat to fill rounds
    const shuffled = [...GAMES].sort(() => Math.random() - 0.5);
    gameOrder = [];
    for (let i = 0; i < totalRounds; i++) {
      gameOrder.push(shuffled[i % shuffled.length]);
    }

    startScoreboard();
  }

  // ---- SCOREBOARD ----
  function startScoreboard() {
    readyState = [false, false];
    $('sb-name-p1').textContent = players[0].name;
    $('sb-name-p2').textContent = players[1].name;
    $('sb-score-p1').textContent = players[0].score;
    $('sb-score-p2').textContent = players[1].score;
    $('sb-round').textContent = `Round ${currentRound + 1} of ${totalRounds}`;
    $('sb-game-name').textContent = gameOrder[currentRound].name;
    $('sb-game-desc').textContent = gameOrder[currentRound].desc;
    $('btn-ready-p1').classList.remove('pressed');
    $('btn-ready-p2').classList.remove('pressed');
    $('btn-ready-p1').textContent = 'READY';
    $('btn-ready-p2').textContent = 'READY';
    showScreen('screen-scoreboard');
  }

  function onReady(playerIdx) {
    readyState[playerIdx] = true;
    const btn = playerIdx === 0 ? $('btn-ready-p1') : $('btn-ready-p2');
    btn.classList.add('pressed');
    btn.textContent = '\u2713';
    Sound.tap();
    Haptics.tap();
    if (readyState[0] && readyState[1]) {
      startCountdown();
    }
  }

  // ---- COUNTDOWN ----
  function startCountdown() {
    showScreen('screen-countdown');
    const numEl = $('countdown-num');
    let count = 3;
    numEl.textContent = count;
    numEl.style.animation = 'none';
    void numEl.offsetWidth;
    numEl.style.animation = '';
    Sound.countdown(count);

    const interval = setInterval(() => {
      count--;
      if (count > 0) {
        numEl.textContent = count;
        numEl.style.animation = 'none';
        void numEl.offsetWidth;
        numEl.style.animation = '';
        Sound.countdown(count);
      } else if (count === 0) {
        numEl.textContent = 'GO!';
        numEl.style.color = '#40916c';
        numEl.style.animation = 'none';
        void numEl.offsetWidth;
        numEl.style.animation = '';
        Sound.whistle();
      } else {
        clearInterval(interval);
        numEl.style.color = '';
        startGame();
      }
    }, 800);
  }

  // ---- GAME ----
  function startGame() {
    showScreen('screen-game');
    const zone1 = $('player1-zone');
    const zone2 = $('player2-zone');
    zone1.innerHTML = '';
    zone2.innerHTML = '';

    const gameDef = gameOrder[currentRound];
    currentGame = gameDef.cls();
    currentGame.start(zone1, zone2, onGameComplete);
  }

  function onGameComplete(winnerIdx) {
    if (currentGame) { currentGame.cleanup(); currentGame = null; }
    showResult(winnerIdx);
  }

  // ---- RESULT ----
  let resultReady = false;

  function showResult(winnerIdx) {
    resultReady = false;
    const winnerEl = $('result-winner');
    const drinkEl = $('result-drink');
    const drawEl = $('result-draw');
    drinkEl.hidden = true;
    drawEl.hidden = true;

    if (winnerIdx === -1) {
      // Draw
      winnerEl.textContent = 'Nobody wins!';
      drawEl.hidden = false;
      Sound.buzzer();
    } else {
      const winner = players[winnerIdx];
      const loser = players[winnerIdx === 0 ? 1 : 0];
      winner.score++;
      winnerEl.textContent = `${winner.name} wins!`;
      Sound.win();
      Haptics.win();
      Particles.confetti(window.innerWidth / 2, window.innerHeight / 2, 80);

      if (drinkMode) {
        drinkEl.hidden = false;
        drinkEl.textContent = `${loser.name} DRINKS!`;
        Sound.drink();
      }
    }

    showScreen('screen-result');
    setTimeout(() => { resultReady = true; }, 1500);
  }

  function onResultTap() {
    if (!resultReady) return;
    Particles.clear();
    currentRound++;
    if (currentRound >= totalRounds) {
      showGameOver();
    } else {
      startScoreboard();
    }
  }

  // ---- GAME OVER ----
  function showGameOver() {
    const p1 = players[0], p2 = players[1];
    $('go-name-p1').textContent = p1.name;
    $('go-name-p2').textContent = p2.name;
    $('go-score-p1').textContent = p1.score;
    $('go-score-p2').textContent = p2.score;

    const drinkEl = $('go-drink');
    drinkEl.hidden = true;

    if (p1.score > p2.score) {
      $('go-winner').textContent = `${p1.name} Wins!`;
      if (drinkMode) {
        drinkEl.hidden = false;
        $('go-drink-name').textContent = p2.name;
      }
    } else if (p2.score > p1.score) {
      $('go-winner').textContent = `${p2.name} Wins!`;
      if (drinkMode) {
        drinkEl.hidden = false;
        $('go-drink-name').textContent = p1.name;
      }
    } else {
      $('go-winner').textContent = "It's a Draw!";
    }

    // All-time tally
    try {
      const key = `rr-${[p1.name, p2.name].sort().join('-')}`;
      const tally = JSON.parse(localStorage.getItem(key) || '{}');
      const names = [p1.name, p2.name].sort();
      tally[names[0]] = (tally[names[0]] || 0) + (p1.name === names[0] ? p1.score : p2.score);
      tally[names[1]] = (tally[names[1]] || 0) + (p1.name === names[1] ? p1.score : p2.score);
      localStorage.setItem(key, JSON.stringify(tally));
      const atEl = $('go-alltime');
      atEl.hidden = false;
      atEl.textContent = `All-time: ${names[0]} ${tally[names[0]]} — ${names[1]} ${tally[names[1]]}`;
    } catch {}

    Sound.gameOver();
    Haptics.win();
    Particles.confetti(window.innerWidth / 2, window.innerHeight / 3, 100);

    showScreen('screen-gameover');
  }

  // ---- WAKE LOCK ----
  async function requestWakeLock() {
    try {
      if ('wakeLock' in navigator) {
        wakeLock = await navigator.wakeLock.request('screen');
        document.addEventListener('visibilitychange', async () => {
          if (document.visibilityState === 'visible' && !wakeLock) {
            wakeLock = await navigator.wakeLock.request('screen');
          }
        });
      }
    } catch {}
  }

  // ---- ANNOUNCE (a11y) ----
  function announce(msg) {
    const el = document.getElementById('aria-announcer');
    if (el) { el.textContent = ''; requestAnimationFrame(() => el.textContent = msg); }
  }

  // Expose announce for mini-games
  window.announce = announce;

  // Boot
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  return { announce };
})();
