import { chooseMove } from './bot.js';

self.onmessage = (event) => {
  const { fen, level } = event.data ?? {};
  try {
    const result = chooseMove(fen, level);
    self.postMessage({ ok: true, ...result });
  } catch (error) {
    self.postMessage({ ok: false, error: String(error) });
  }
};
