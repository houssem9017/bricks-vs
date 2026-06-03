export type Difficulty = 'easy' | 'normal' | 'hard';
export type PaddleWidth = 'wide' | 'normal' | 'narrow';

export interface Position {
  x: number;
  y: number;
}

export interface Ball {
  x: number;
  y: number;
  dx: number;
  dy: number;
  radius: number;
  speed: number;
}

export interface Paddle {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Brick {
  x: number;
  y: number;
  width: number;
  height: number;
  hp: number;
  color: string;
  alive: boolean;
}

export interface PowerUp {
  x: number;
  y: number;
  type: 'wide' | 'multi' | 'slow';
  active: boolean;
}

export interface BricksGameState {
  ball: Ball;
  paddle: Paddle;
  bricks: Brick[];
  powerUps: PowerUp[];
  score: number;
  lives: number;
  level: number;
  status: 'idle' | 'playing' | 'paused' | 'won' | 'lost';
  difficulty: Difficulty;
  paddleWidth: PaddleWidth;
  time: number;
  combo: number;
}

export interface HighScoreEntry {
  score: number;
  level: number;
  date: string;
}
