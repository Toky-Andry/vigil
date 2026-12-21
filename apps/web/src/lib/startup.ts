// Use only for idempotent reads. A cold instance may take a minute to start.
export async function duringStartup<T>(read: (signal: AbortSignal) => Promise<T>, parent: AbortSignal) {
  const deadline = AbortSignal.any([parent, AbortSignal.timeout(90_000)]);
  for (const delay of [0, 2000, 4000, 8000, 12000, 16000, 20000, 20000]) {
    deadline.throwIfAborted();
    if (delay) await new Promise<void>((resolve, reject) => {
      const cancel = () => { clearTimeout(timer); reject(deadline.reason); };
      const timer = setTimeout(() => {
        deadline.removeEventListener("abort", cancel);
        resolve();
      }, delay);
      deadline.addEventListener("abort", cancel, { once: true });
    });
    try {
      return await read(AbortSignal.any([deadline, AbortSignal.timeout(25_000)]));
    } catch (error) {
      deadline.throwIfAborted();
      if (error instanceof Error && /^API 4\d\d/.test(error.message)) throw error;
    }
  }
  throw new Error("Service indisponible");
}
