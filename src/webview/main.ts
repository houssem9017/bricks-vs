/// <reference lib="dom" />

/* ── Types ── */
interface BallData { x: number; y: number; dx: number; dy: number; radius: number; speed: number; }
interface PaddleData { x: number; y: number; width: number; height: number; }
interface BrickData { x: number; y: number; width: number; height: number; hp: number; color: string; alive: boolean; }
interface PowerUpData { x: number; y: number; type: string; active: boolean; }

interface BricksStateData {
  ball: BallData;
  paddle: PaddleData;
  bricks: BrickData[];
  powerUps: PowerUpData[];
  score: number;
  lives: number;
  level: number;
  status: string;
  difficulty: string;
  time: number;
  combo: number;
}

/* ── VS Code bridge ── */
declare const acquireVsCodeApi: () => {
  postMessage: (msg: unknown) => void;
  getState: () => unknown;
  setState: (s: unknown) => void;
};
const vscode = acquireVsCodeApi();

/* ── State ── */
let game: BricksStateData | null = null;
let canvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;

/* ── Init ── */
function init() {
  buildUI();
  bindEvents();
  showMenu();
  vscode.postMessage({ type: 'ready' });
  requestAnimationFrame(renderLoop);
}

function buildUI() {
  const root = document.getElementById('root')!;
  root.innerHTML = '';

  const wrap = el('div', 'bricks-wrap');

  // Header bar
  const bar = el('div', 'bricks-bar hidden');
  bar.id = 'bar';
  bar.innerHTML = `
    <div class="bricks-bar-left">
      <span class="bricks-score" id="score">Score: 0</span>
      <span class="bricks-combo" id="combo">x1</span>
    </div>
    <div class="bricks-bar-right">
      <span class="bricks-lives" id="lives">❤❤❤</span>
      <span class="bricks-timer" id="timer">00:00</span>
    </div>
  `;
  wrap.appendChild(bar);

  // Canvas
  canvas = el('canvas', 'bricks-canvas hidden') as HTMLCanvasElement;
  canvas.id = 'canvas';
  canvas.width = 300;
  canvas.height = 400;
  ctx = canvas.getContext('2d')!;
  wrap.appendChild(canvas);

  // Overlay
  const overlay = el('div', 'bricks-overlay hidden');
  overlay.id = 'overlay';
  wrap.appendChild(overlay);

  // Toolbar
  const toolbar = el('div', 'bricks-toolbar hidden');
  toolbar.id = 'toolbar';
  toolbar.innerHTML = `
    <button class="bricks-tbtn" id="btn-menu" title="Menu (M)"><span>☰</span></button>
    <button class="bricks-tbtn" id="btn-pause" title="Pause (P/ESC)"><span>⏸</span></button>
    <button class="bricks-tbtn" id="btn-restart" title="Restart"><span>↻</span></button>
  `;
  wrap.appendChild(toolbar);

  // Controls
  const controls = el('div', 'bricks-controls');
  controls.innerHTML = `
    <kbd>←</kbd> <kbd>→</kbd> or <kbd>A</kbd> <kbd>D</kbd> to move &nbsp;·&nbsp;
    <kbd>Space</kbd> to launch &nbsp;·&nbsp;
    <kbd>P</kbd> / <kbd>ESC</kbd> to pause &nbsp;·&nbsp;
    <kbd>M</kbd> for menu
  `;
  wrap.appendChild(controls);

  // Menu
  const menu = el('div', 'bricks-menu');
  menu.id = 'menu';
  menu.innerHTML = `
    <div style="text-align:center;margin-bottom:8px;">
      <div style="font-size:24px;font-weight:700;letter-spacing:2px;">🧱 BRICKS</div>
      <div style="font-size:10px;color:var(--vscode-descriptionForeground);">VS Code Edition</div>
    </div>
    <div class="bricks-diff-row" id="diff-row">
      <button class="bricks-diff-btn" data-diff="easy">Easy</button>
      <button class="bricks-diff-btn active" data-diff="normal">Normal</button>
      <button class="bricks-diff-btn" data-diff="hard">Hard</button>
    </div>
    <button class="bricks-mbtn" id="m-new">Start Game</button>
    <button class="bricks-mbtn" id="m-highscores">High Scores</button>
    <button class="bricks-mbtn" id="m-settings">Settings</button>
  `;
  wrap.appendChild(menu);

  root.appendChild(wrap);
}

function bindEvents() {
  byId('btn-menu').addEventListener('click', () => post('menu'));
  byId('btn-pause').addEventListener('click', () => post('pause'));
  byId('btn-restart').addEventListener('click', () => post('restart'));

  byId('m-new').addEventListener('click', () => post('newGame'));
  byId('m-highscores').addEventListener('click', () => post('highScores'));
  byId('m-settings').addEventListener('click', () => post('settings'));

  document.querySelectorAll('.bricks-diff-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.bricks-diff-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  // Mouse/touch for paddle
  canvas?.addEventListener('mousemove', (e) => {
    if (!game || game.status === 'won' || game.status === 'lost') {return;}
    const rect = canvas!.getBoundingClientRect();
    const x = e.clientX - rect.left;
    post('movePaddle', x);
  });

  canvas?.addEventListener('click', () => {
    if (game && game.status === 'idle') {post('launch');}
  });

  document.addEventListener('keydown', onKey);

  window.addEventListener('message', (ev) => {
    const msg = ev.data;
    if (msg.type === 'gameState') {
      game = msg.payload as BricksStateData;
      if (game.status === 'idle') {
        canvas?.classList.remove('hidden');
        byId('toolbar').classList.remove('hidden');
        byId('bar').classList.remove('hidden');
        document.querySelector('.bricks-controls')?.classList.remove('hidden');
        byId('menu').classList.add('hidden');
      } else {
        showGame();
      }
    } else if (msg.type === 'welcome') {
      showMenu();
    } else if (msg.type === 'highScores') {
      showHighScores(msg.payload as { score: number; level: number; date: string }[]);
    }
  });
}

function onKey(e: KeyboardEvent) {
  const k = e.key;
  if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
    e.preventDefault();
    if (game && canvas) {
      const newX = Math.max(12, game.paddle.x + game.paddle.width / 2 - 15);
      const rect = canvas.getBoundingClientRect();
      const x = (newX / canvas.width) * rect.width;
      post('movePaddle', x);
    }
    return;
  }
  if (k === 'ArrowRight' || k === 'd' || k === 'D') {
    e.preventDefault();
    if (game && canvas) {
      const newX = Math.min(288, game.paddle.x + game.paddle.width / 2 + 15);
      const rect = canvas.getBoundingClientRect();
      const x = (newX / canvas.width) * rect.width;
      post('movePaddle', x);
    }
    return;
  }
  if (k === ' ' || k === 'Space') { e.preventDefault(); if (game && game.status === 'idle') {post('launch');} return; }
  if (k === 'p' || k === 'P' || k === 'Escape') { e.preventDefault(); post('pause'); return; }
  if (k === 'm' || k === 'M') { e.preventDefault(); post('menu'); return; }
}

function post(type: string, ...args: unknown[]) {
  vscode.postMessage({ type, payload: args });
}

function showMenu() {
  byId('menu').classList.remove('hidden');
  canvas?.classList.add('hidden');
  byId('toolbar').classList.add('hidden');
  byId('bar').classList.add('hidden');
  byId('overlay').classList.add('hidden');
  document.querySelector('.bricks-controls')?.classList.add('hidden');
  game = null;
}

function showGame() {
  byId('menu').classList.add('hidden');
  canvas?.classList.remove('hidden');
  byId('toolbar').classList.remove('hidden');
  byId('bar').classList.remove('hidden');
  document.querySelector('.bricks-controls')?.classList.remove('hidden');
}

/* ── Render loop ── */
function renderLoop() {
  if (game && ctx && canvas) {
    renderCanvas();
    renderBar();
    renderOverlay();
  }
  requestAnimationFrame(renderLoop);
}

function renderCanvas() {
  if (!game || !ctx || !canvas) {return;}

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Draw bricks
  for (const b of game.bricks) {
    if (!b.alive) {continue;}
    ctx.fillStyle = b.color;
    ctx.fillRect(b.x, b.y, b.width, b.height);
    if (b.hp > 1) {
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.fillRect(b.x + 2, b.y + 2, b.width - 4, b.height - 4);
    }
  }

  // Draw paddle
  const p = game.paddle;
  ctx.fillStyle = 'var(--vscode-button-background, #0e639c)';
  ctx.fillRect(p.x, p.y, p.width, p.height);

  // Draw ball
  const ball = game.ball;
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
  ctx.fillStyle = 'var(--vscode-foreground)';
  ctx.fill();

  // Draw powerups
  for (const pu of game.powerUps) {
    ctx.fillStyle = pu.type === 'wide' ? '#4ec9b0' : pu.type === 'multi' ? '#dcdcaa' : '#3794ff';
    ctx.fillRect(pu.x - 4, pu.y - 4, 8, 8);
    ctx.fillStyle = '#fff';
    ctx.font = '7px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(pu.type[0].toUpperCase(), pu.x, pu.y + 3);
  }
}

function renderBar() {
  if (!game) {return;}
  byId('score').textContent = `Score: ${game.score}`;
  byId('lives').textContent = '❤'.repeat(game.lives) + '🖤'.repeat(Math.max(0, 3 - game.lives));
  byId('timer').textContent = fmt(game.time);
  byId('combo').textContent = `x${game.combo || 1}`;
}

function renderOverlay() {
  if (!game) {return;}
  const ov = byId('overlay');
  ov.className = 'bricks-overlay';

  if (game.status === 'won') {
    ov.classList.add('won');
    ov.innerHTML = `<div class="overlay-box"><div class="overlay-title">You Won!</div><div class="overlay-sub">Score: ${game.score}</div><div class="overlay-buttons"><button class="bricks-mbtn" id="ov-new">Play Again</button><button class="bricks-mbtn" id="ov-menu">Return to Menu</button></div></div>`;
    ov.classList.remove('hidden');
    byId('ov-new').addEventListener('click', () => post('newGame'));
    byId('ov-menu').addEventListener('click', () => post('menu'));
  } else if (game.status === 'lost') {
    ov.classList.add('lost');
    ov.innerHTML = `<div class="overlay-box"><div class="overlay-title">Game Over</div><div class="overlay-sub">Score: ${game.score}</div><div class="overlay-buttons"><button class="bricks-mbtn" id="ov-new">Try Again</button><button class="bricks-mbtn" id="ov-menu">Return to Menu</button></div></div>`;
    ov.classList.remove('hidden');
    byId('ov-new').addEventListener('click', () => post('newGame'));
    byId('ov-menu').addEventListener('click', () => post('menu'));
  } else if (game.status === 'paused') {
    ov.innerHTML = `<div class="overlay-box"><div class="overlay-title">Paused</div><button class="bricks-mbtn" id="ov-resume">Resume</button></div>`;
    ov.classList.remove('hidden');
    byId('ov-resume').addEventListener('click', () => post('pause'));
  } else {
    ov.classList.add('hidden');
  }
}

function showHighScores(scores: { score: number; level: number; date: string }[]) {
  const ov = byId('overlay');
  let rows = '';
  if (scores.length === 0) {
    rows = '<div style="font-size:12px;color:var(--vscode-descriptionForeground);padding:8px;">No scores yet!</div>';
  } else {
    const sorted = [...scores].sort((a, b) => b.score - a.score).slice(0, 10);
    sorted.forEach((s, i) => {
      const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '';
      rows += `<div class="highscore-row"><span class="highscore-rank">${medal || `#${i + 1}`}</span><span class="highscore-val">${s.score}</span><span class="highscore-lvl">${s.date}</span></div>`;
    });
  }

  ov.innerHTML = `<div class="overlay-box highscore-overlay">
    <div class="overlay-title">High Scores</div>
    <div class="highscore-list">${rows}</div>
    <button class="bricks-mbtn" id="hs-close">Close</button>
  </div>`;
  ov.classList.remove('hidden');
  byId('hs-close').addEventListener('click', () => ov.classList.add('hidden'));
}

function el(tag: string, cls: string): HTMLElement {
  const e = document.createElement(tag);
  e.className = cls;
  return e;
}

function byId(id: string): HTMLElement {
  return document.getElementById(id)!;
}

function fmt(s: number): string {
  return `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;
}

/* ── Go ── */
init();
