import * as vscode from 'vscode';
import { BricksViewProvider } from './webview/provider';
import { BricksGameState, Difficulty, PaddleWidth, HighScoreEntry } from './game/types';
import { createGameState, tick, movePaddle, launchBall, togglePause } from './game/game';

let provider: BricksViewProvider;
let currentGame: BricksGameState | null = null;
let gameInterval: ReturnType<typeof setInterval> | null = null;
let timerInterval: ReturnType<typeof setInterval> | null = null;
let statusBarItem: vscode.StatusBarItem;

export function activate(context: vscode.ExtensionContext) {
  provider = new BricksViewProvider(context.extensionUri);
  provider.setMessageHandler((message) => handleWebviewMessage(context, message));

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(BricksViewProvider.viewId, provider, {
      webviewOptions: { retainContextWhenHidden: true },
    })
  );

  statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBarItem.command = 'bricks-vs.newGame';
  context.subscriptions.push(statusBarItem);

  context.subscriptions.push(
    vscode.commands.registerCommand('bricks-vs.newGame', () => handleNewGame(context))
  );
  context.subscriptions.push(
    vscode.commands.registerCommand('bricks-vs.highScores', () => handleHighScores(context))
  );
  context.subscriptions.push(
    vscode.commands.registerCommand('bricks-vs.settings', () => handleSettings())
  );

  provider.showWelcome();
  updateStatusBar();
}

function handleWebviewMessage(context: vscode.ExtensionContext, message: { type: string; payload?: unknown }) {
  switch (message.type) {
    case 'ready':
      if (currentGame) { provider.updateGameState(currentGame); }
      break;
    case 'newGame':
      handleNewGame(context);
      break;
    case 'highScores':
      handleHighScores(context);
      break;
    case 'settings':
      handleSettings();
      break;
    case 'menu':
      if (currentGame && currentGame.status === 'playing') {
        currentGame = togglePause(currentGame);
        stopGameLoop();
        stopTimer();
      }
      provider.showWelcome();
      break;
    case 'pause':
      if (!currentGame) {break;}
      currentGame = togglePause(currentGame);
      provider.updateGameState(currentGame);
      if (currentGame.status === 'paused') { stopGameLoop(); stopTimer(); }
      else if (currentGame.status === 'playing') { startGameLoop(context); startTimer(); }
      break;
    case 'restart':
      handleNewGame(context);
      break;
    case 'movePaddle':
      handleMovePaddle(context, message.payload);
      break;
    case 'launch':
      handleLaunch(context);
      break;
  }
}

function handleMovePaddle(context: vscode.ExtensionContext, payload: unknown) {
  if (!currentGame) {return;}
  const args = payload as unknown[];
  const x = args[0] as number;
  // Convert screen x to game x
  const rectWidth = 300; // canvas width in game coords
  currentGame = movePaddle(currentGame, x);
  provider.updateGameState(currentGame);
}

function handleLaunch(context: vscode.ExtensionContext) {
  if (!currentGame) {return;}
  if (currentGame.status === 'idle') {
    currentGame = launchBall(currentGame);
    provider.updateGameState(currentGame);
    startGameLoop(context);
    startTimer();
    updateStatusBar();
  }
}

function handleNewGame(context: vscode.ExtensionContext) {
  stopGameLoop();
  stopTimer();

  const config = vscode.workspace.getConfiguration('bricks-vs');
  const difficulty = config.get<Difficulty>('difficulty', 'normal');
  const paddleWidth = config.get<PaddleWidth>('paddleWidth', 'normal');

  currentGame = createGameState(difficulty, paddleWidth);
  provider.updateGameState(currentGame);
  updateStatusBar();
}

function handleHighScores(context: vscode.ExtensionContext) {
  const scores = context.globalState.get<HighScoreEntry[]>('bricks-vs.highScores', []);
  provider.showHighScores(scores);
}

function handleSettings() {
  vscode.commands.executeCommand('workbench.action.openSettings', 'bricks-vs');
}

function startGameLoop(context: vscode.ExtensionContext) {
  stopGameLoop();
  if (!currentGame) {return;}

  gameInterval = setInterval(() => {
    if (!currentGame || currentGame.status !== 'playing') {return;}
    currentGame = tick(currentGame);
    provider.updateGameState(currentGame);

    if (currentGame.status === 'lost' || currentGame.status === 'won') {
      stopGameLoop();
      stopTimer();
      handleGameEnd(context);
    }
  }, 16);
}

function stopGameLoop() {
  if (gameInterval) { clearInterval(gameInterval); gameInterval = null; }
}

function startTimer() {
  stopTimer();
  timerInterval = setInterval(() => {
    if (currentGame && currentGame.status === 'playing') {
      currentGame = { ...currentGame, time: currentGame.time + 1 };
      provider.updateGameState(currentGame);
      updateStatusBar();
    }
  }, 1000);
}

function stopTimer() {
  if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
}

function handleGameEnd(context: vscode.ExtensionContext) {
  if (!currentGame) {return;}
  const scores = context.globalState.get<HighScoreEntry[]>('bricks-vs.highScores', []);
  scores.push({
    score: currentGame.score,
    level: currentGame.level,
    date: new Date().toISOString().slice(0, 10),
  });
  scores.sort((a, b) => b.score - a.score);
  if (scores.length > 20) {scores.length = 20;}
  context.globalState.update('bricks-vs.highScores', scores);

  if (currentGame.status === 'won') {
    vscode.window.showInformationMessage(`You Won! Score: ${currentGame.score}`);
  } else {
    vscode.window.showInformationMessage(`Game Over! Score: ${currentGame.score}`);
  }
  updateStatusBar();
}

function updateStatusBar() {
  if (currentGame && (currentGame.status === 'playing' || currentGame.status === 'paused' || currentGame.status === 'idle')) {
    statusBarItem.text = `🧱 ${currentGame.score}`;
    statusBarItem.tooltip = `Bricks VS - Score: ${currentGame.score} Lives: ${currentGame.lives}`;
  } else {
    statusBarItem.text = '🧱 Bricks';
    statusBarItem.tooltip = 'Click to start a new game';
  }
  statusBarItem.show();
}

export function deactivate() {
  stopGameLoop();
  stopTimer();
}
