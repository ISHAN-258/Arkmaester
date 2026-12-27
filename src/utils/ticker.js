// A steady tick of one second. Browsers slow the timers of a hidden tab down to one a minute; a worker's timers are left alone.
export function everySecond(fn) {
  let worker, timer;
  const plain = () => { timer = setInterval(fn, 1000); };
  try {
    const url = URL.createObjectURL(new Blob(["setInterval(() => postMessage(0), 1000)"], { type: "text/javascript" }));
    worker = new Worker(url); URL.revokeObjectURL(url); worker.onmessage = fn; worker.onerror = () => { worker.terminate(); worker = null; plain(); };
  } catch { plain(); }
  const wake = () => { if (!document.hidden) fn(); };
  document.addEventListener("visibilitychange", wake);
  return () => { worker?.terminate(); clearInterval(timer); document.removeEventListener("visibilitychange", wake); };
}
