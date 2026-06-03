import { BricksGameState, Ball, Paddle, Brick, Difficulty, PaddleWidth, PowerUp } from './types';

const CANVAS_W = 300;
const CANVAS_H = 400;

const BRICK_ROWS: Record<Difficulty, number> = { easy: 6, normal: 8, hard: 10 };
const BRICK_COLS = 8;
const BRICK_W = 34;
const BRICK_H = 14;
const BRICK_PAD = 2;
const BRICK_TOP = 30;

const BRICK_COLORS = [
  '#f48771', '#ce9178', '#dcdcaa', '#4ec9b0',
  '#3794ff', '#c586c0', '#6ddfb8', '#ffcc00',
];

const PADDLE_H = 10;
const PADDLE_Y = CANVAS_H - 30;

const PADDLE_WIDTHS: Record<PaddleWidth, number> = {
  wide: 60,
  normal: 50,
  narrow: 40,
};

const BALL_RADIUS = 4;
const BALL_SPEEDS: Record<Difficulty, number> = {
  easy: 2.5,
  normal: 3.2,
  hard: 4.0,
};

export { CANVAS_W, CANVAS_H };

export function createGameState(difficulty: Difficulty, paddleWidth: PaddleWidth): BricksGameState {
  const paddle: Paddle = {
    x: CANVAS_W / 2 - PADDLE_WIDTHS[paddleWidth] / 2,
    y: PADDLE_Y,
    width: PADDLE_WIDTHS[paddleWidth],
    height: PADDLE_H,
  };

  const ballSpeed = BALL_SPEEDS[difficulty];
  const ball: Ball = {
    x: CANVAS_W / 2,
    y: paddle.y - BALL_RADIUS,
    dx: ballSpeed * (Math.random() > 0.5 ? 1 : -1),
    dy: -ballSpeed,
    radius: BALL_RADIUS,
    speed: ballSpeed,
  };

  const bricks = generateBricks(difficulty);
  return {
    ball,
    paddle,
    bricks,
    powerUps: [],
    score: 0,
    lives: 3,
    level: 1,
    status: 'idle',
    difficulty,
    paddleWidth,
    time: 0,
    combo: 0,
  };
}

function generateBricks(difficulty: Difficulty): Brick[] {
  const rows = BRICK_ROWS[difficulty];
  const bricks: Brick[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < BRICK_COLS; c++) {
      const hp = difficulty === 'hard' && r < 2 ? 2 : 1;
      bricks.push({
        x: c * (BRICK_W + BRICK_PAD) + BRICK_PAD,
        y: r * (BRICK_H + BRICK_PAD) + BRICK_TOP,
        width: BRICK_W,
        height: BRICK_H,
        hp,
        color: BRICK_COLORS[r % BRICK_COLORS.length],
        alive: true,
      });
    }
  }
  return bricks;
}

export function tick(state: BricksGameState): BricksGameState {
  if (state.status !== 'playing') {return state;}

  let s = { ...state };
  let { ball, paddle, bricks, powerUps } = s;

  // Move ball
  let newBall = { ...ball, x: ball.x + ball.dx, y: ball.y + ball.dy };

  // Wall collisions
  if (newBall.x - newBall.radius <= 0 || newBall.x + newBall.radius >= CANVAS_W) {
    newBall.dx = -newBall.dx;
    newBall.x = ball.x; // prevent sticking
  }
  if (newBall.y - newBall.radius <= 0) {
    newBall.dy = -newBall.dy;
    newBall.y = ball.y;
  }

  // Bottom collision (lose life)
  if (newBall.y + newBall.radius >= CANVAS_H) {
    const newLives = s.lives - 1;
    if (newLives <= 0) {
      return { ...s, status: 'lost' };
    }
    // Reset ball
    const ballSpeed = BALL_SPEEDS[s.difficulty];
    newBall = {
      x: paddle.x + paddle.width / 2,
      y: paddle.y - BALL_RADIUS,
      dx: ballSpeed * (Math.random() > 0.5 ? 1 : -1),
      dy: -ballSpeed,
      radius: BALL_RADIUS,
      speed: ballSpeed,
    };
    s = { ...s, lives: newLives, combo: 0 };
  }

  // Paddle collision
  if (
    newBall.y + newBall.radius >= paddle.y &&
    newBall.y + newBall.radius <= paddle.y + paddle.height &&
    newBall.x >= paddle.x &&
    newBall.x <= paddle.x + paddle.width
  ) {
    // Calculate angle based on where ball hits paddle
    const hitPos = (newBall.x - paddle.x) / paddle.width; // 0..1
    const angle = (hitPos - 0.5) * Math.PI * 0.7; // -63..63 degrees
    const speed = Math.sqrt(ball.dx * ball.dx + ball.dy * ball.dy);
    newBall.dx = speed * Math.sin(angle);
    newBall.dy = -speed * Math.cos(angle);
    newBall.y = paddle.y - newBall.radius;
  }

  // Brick collisions
  let newBricks = bricks.map(b => ({ ...b }));
  let newScore = s.score;
  let newCombo = s.combo;
  let newPowerUps = [...powerUps];

  for (let i = 0; i < newBricks.length; i++) {
    const b = newBricks[i];
    if (!b.alive) {continue;}

    if (
      newBall.x + newBall.radius > b.x &&
      newBall.x - newBall.radius < b.x + b.width &&
      newBall.y + newBall.radius > b.y &&
      newBall.y - newBall.radius < b.y + b.height
    ) {
      // Determine collision side
      const overlapLeft = (newBall.x + newBall.radius) - b.x;
      const overlapRight = (b.x + b.width) - (newBall.x - newBall.radius);
      const overlapTop = (newBall.y + newBall.radius) - b.y;
      const overlapBottom = (b.y + b.height) - (newBall.y - newBall.radius);

      const minOverlapX = Math.min(overlapLeft, overlapRight);
      const minOverlapY = Math.min(overlapTop, overlapBottom);

      if (minOverlapX < minOverlapY) {
        newBall.dx = -newBall.dx;
      } else {
        newBall.dy = -newBall.dy;
      }

      b.hp -= 1;
      if (b.hp <= 0) {
        b.alive = false;
        newCombo += 1;
        newScore += 10 * newCombo;

        // Drop powerup
        if (Math.random() < 0.12) {
          const types: PowerUp['type'][] = ['wide', 'multi', 'slow'];
          newPowerUps.push({
            x: b.x + b.width / 2,
            y: b.y + b.height,
            type: types[Math.floor(Math.random() * types.length)],
            active: true,
          });
        }
      } else {
        newCombo = 0;
      }
      break; // only one brick per tick
    }
  }

  // Move powerups
  newPowerUps = newPowerUps.map(p => ({ ...p, y: p.y + 1.5 })).filter(p => p.y < CANVAS_H);

  // Check powerup collection
  for (let i = newPowerUps.length - 1; i >= 0; i--) {
    const p = newPowerUps[i];
    if (
      p.y + 8 >= paddle.y && p.y <= paddle.y + paddle.height &&
      p.x >= paddle.x && p.x <= paddle.x + paddle.width
    ) {
      if (p.type === 'wide') {
        paddle = { ...paddle, width: Math.min(paddle.width * 1.3, 80) };
      } else if (p.type === 'multi') {
        newScore += 50;
      } else if (p.type === 'slow') {
        const factor = 0.7;
        newBall = { ...newBall, dx: newBall.dx * factor, dy: newBall.dy * factor, speed: newBall.speed * factor };
      }
      newPowerUps.splice(i, 1);
    }
  }

  // Check win
  const allDead = newBricks.every(b => !b.alive);
  if (allDead) {
    return { ...s, bricks: newBricks, ball: newBall, paddle, score: newScore, combo: newCombo, powerUps: newPowerUps, status: 'won' };
  }

  return { ...s, ball: newBall, paddle, bricks: newBricks, score: newScore, combo: newCombo, powerUps: newPowerUps };
}

export function movePaddle(state: BricksGameState, x: number): BricksGameState {
  const newX = Math.max(0, Math.min(x - state.paddle.width / 2, CANVAS_W - state.paddle.width));
  let paddle = { ...state.paddle, x: newX };

  // If ball is idle (attached to paddle), move it too
  let ball = state.ball;
  if (state.status === 'idle') {
    ball = { ...ball, x: paddle.x + paddle.width / 2 };
  }

  return { ...state, paddle, ball };
}

export function launchBall(state: BricksGameState): BricksGameState {
  if (state.status !== 'idle') {return state;}
  const ballSpeed = BALL_SPEEDS[state.difficulty];
  return {
    ...state,
    status: 'playing',
    ball: {
      ...state.ball,
      dx: ballSpeed * (Math.random() > 0.5 ? 1 : -1),
      dy: -ballSpeed,
    },
  };
}

export function togglePause(state: BricksGameState): BricksGameState {
  if (state.status === 'playing') {return { ...state, status: 'paused' };}
  if (state.status === 'paused') {return { ...state, status: 'playing' };}
  return state;
}
