/**
 * Starts the bot in a Worker so the board stays responsive.
 * If Workers are unavailable, the same engine runs on the main thread.
 */
export function startBotMove(fen, level) {
  let worker = null;
  let cancelWorker = null;
  let cancelled = false;

  try {
    worker = new Worker(new URL('./bot.worker.js', import.meta.url), {
      type: 'module',
    });
  } catch {
    worker = null;
  }

  async function runFallback() {
    const { chooseMove } = await import('./bot.js');
    return new Promise((resolve, reject) => {
      window.setTimeout(() => {
        if (cancelled) {
          reject(new Error('cancelled'));
          return;
        }
        try {
          resolve(chooseMove(fen, level));
        } catch (error) {
          reject(error);
        }
      }, 30);
    });
  }

  const promise = (async () => {
    if (!worker) return runFallback();

    try {
      const result = await new Promise((resolve, reject) => {
        cancelWorker = () => {
          worker.terminate();
          reject(new Error('cancelled'));
        };
        worker.onmessage = (event) => {
          const data = event.data;
          if (!data?.ok) {
            reject(new Error(data?.error || 'Bot failed'));
            return;
          }
          resolve(data);
        };
        worker.onerror = () => reject(new Error('Bot worker failed'));
        worker.postMessage({ fen, level });
      });
      return result;
    } catch (error) {
      if (cancelled) throw error;
      return runFallback();
    } finally {
      worker.terminate();
    }
  })();

  return {
    promise,
    cancel() {
      if (cancelled) return;
      cancelled = true;
      if (cancelWorker) {
        cancelWorker();
      } else if (worker) {
        worker.terminate();
      }
    },
  };
}
