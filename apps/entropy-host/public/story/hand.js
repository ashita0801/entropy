// Catch Drifters with your hand: webcam + MediaPipe hand landmarks, all local (vendor/mediapipe).
// Tracking runs in a Web Worker (vendor/mediapipe/hand-worker.js), so loading never freezes the scene.
// Pinch logic copied from apps/clockspire/src/spike/pinch.ts (smoothing, hysteresis, debounce); that file is untouched.
const WORKER = new URL('./vendor/mediapipe/hand-worker.js', import.meta.url);

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function pinchRatio(l) { const [w, t, i, m] = [l[0], l[4], l[8], l[9]]; if (!w || !t || !i || !m) return; const s = dist(w, m); return s > 0 ? dist(t, i) / s : undefined; }
function pinchTracker({ enterRatio = .32, exitRatio = .48, debounceFrames = 2, smoothing = .55 } = {}) {
  let sm, stable = 'none', cand = 'none', held = 0;
  return (l) => {
    const raw = l ? pinchRatio(l) : undefined;
    sm = raw === undefined ? undefined : sm === undefined ? raw : sm + smoothing * (raw - sm);
    const next = sm === undefined ? 'none' : stable === 'pinch' ? (sm > exitRatio ? 'open' : 'pinch') : (sm < enterRatio ? 'pinch' : 'open');
    if (next === stable) { cand = stable; held = 0; } else if (next === cand) { if (++held >= debounceFrames) { stable = next; held = 0; } } else { cand = next; held = 1; if (held >= debounceFrames) { stable = next; held = 0; } }
    return stable;
  };
}

export const Hand = {
  on: false, worker: null, ready: null, video: null, stream: null, raf: 0, cursor: null, preview: null,
  // start loading the model in the background (no camera yet), e.g. when the Drifters scene opens
  prewarm() {
    if (this.worker) return this.ready;
    this.worker = new Worker(WORKER);
    this.ready = new Promise((res, rej) => {
      const h = (e) => { if (e.data.type === 'ready') { this.worker.removeEventListener('message', h); res(); } else if (e.data.type === 'error') { this.worker.removeEventListener('message', h); rej(new Error(e.data.message)); } };
      this.worker.addEventListener('message', h);
    });
    this.ready.catch(() => {});
    this.worker.postMessage({ type: 'init' });
    return this.ready;
  },
  // onMove(x, y, state) gets screen pixels; state is 'none' | 'open' | 'pinch'
  async start(onMove, onStatus) {
    if (this.on) return; this.on = true;
    onStatus?.('Waking the camera…');
    try {
      this.prewarm();
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' }, audio: false });
      const v = this.video = document.createElement('video'); v.playsInline = true; v.muted = true; v.srcObject = this.stream; await v.play();
      const stage = document.getElementById('stage');
      this.preview = document.createElement('div'); this.preview.className = 'hand-preview'; this.preview.appendChild(v); stage.appendChild(this.preview);
      // the ring shows the moment the camera is on, gently pulsing in the middle until the tracker answers
      this.cursor = document.createElement('div'); this.cursor.className = 'hand-cursor'; this.cursor.innerHTML = '<i></i><b></b>';
      this.cursor.dataset.state = 'waking'; this.cursor.style.opacity = .7; this.cursor.style.transform = `translate(${innerWidth / 2}px, ${innerHeight / 2}px)`; stage.appendChild(this.cursor);
      onStatus?.('Getting the hand tracker ready…');
      await this.ready;
      if (!this.on) return;
      onStatus?.('Show your hand. Pinch thumb and finger to catch a Drifter.');
      const track = pinchTracker();
      // sx/sy: where the ring is drawn; tx/ty: where the hand was last read. The ring glides toward the hand
      // on every screen frame, so it moves smoothly even though the hand is read only ~20 times a second.
      let sx = innerWidth / 2, sy = innerHeight / 2, tx = sx, ty = sy, waiting = false, lastL = null;
      this.onResult = (e) => {
        if (e.data.type !== 'result') return; waiting = false; if (e.data.skipped) return;
        lastL = e.data.l;
        const st = track(lastL);
        if (lastL) {
          // between thumb and index tip, mirrored, with a margin so the screen edges are reachable
          const px = (lastL[4].x + lastL[8].x) / 2, py = (lastL[4].y + lastL[8].y) / 2;
          tx = (1 - (px - .1) / .8) * innerWidth; ty = ((py - .1) / .75) * innerHeight;
        }
        if (!this.cursor) return;
        this.cursor.dataset.state = st; this.cursor.style.opacity = lastL ? 1 : .35;
        onMove(sx, sy, st);
      };
      this.worker.addEventListener('message', this.onResult);
      const loop = async () => {
        if (!this.on) return;
        // about 20 hand reads a second is plenty and leaves the scene its frames (owner: catching lagged)
        if (!waiting && v.readyState >= 2 && performance.now() - (this.lastSent || 0) > 50) {
          waiting = true; this.lastSent = performance.now();
          // a half-size picture is enough to find a hand, and is far cheaper to send and read
          try { const bitmap = await createImageBitmap(v, { resizeWidth: 320, resizeHeight: 240, resizeQuality: 'low' }); this.worker.postMessage({ type: 'frame', bitmap, t: performance.now() }, [bitmap]); } catch { waiting = false; }
        }
        if (this.cursor && lastL) {
          sx += (tx - sx) * .28; sy += (ty - sy) * .28;
          this.cursor.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
        }
        this.raf = requestAnimationFrame(loop);
      };
      loop();
    } catch {
      onStatus?.('Camera or hand tracking not available. Click the Drifters instead.'); this.stop();
    }
  },
  // stop the camera; the worker stays warm so the next start is instant
  stop() {
    this.on = false; cancelAnimationFrame(this.raf);
    if (this.onResult) this.worker?.removeEventListener('message', this.onResult); this.onResult = null;
    this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null;
    this.preview?.remove(); this.cursor?.remove(); this.preview = this.cursor = this.video = null;
  },
};
