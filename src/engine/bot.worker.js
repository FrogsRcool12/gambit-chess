import { chooseAction } from './superbot.js';

self.onmessage = (event) => {
  const { state, level } = event.data ?? {};
  try {
    const action = chooseAction(state, level);
    self.postMessage({ ok: true, action });
  } catch (error) {
    self.postMessage({ ok: false, error: String(error) });
  }
};
