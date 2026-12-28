// Fewer pixels on a slow machine: what one scene of the page learns, the next ones start from.

let share = 1; // of the pixels on each side, from 1 down to 0.5
export const known = () => share;

/** Call the result after every picture. scene() gives { gl, scale }; draw() draws one picture; resize() follows a new scale. */
export function pacer(scene, draw, resize) {
  let n = 0, sum = 0, last = 0;
  return () => {
    const now = performance.now(), gap = now - last; last = now; if (gap > 2000) { n = sum = 0; return; } sum += gap; // a long gap: the scene was not on the screen
    if (++n < 45 && sum < 1500) return; const mean = sum / n, s = scene(), { gl } = s; n = sum = 0; if (mean < 23.5 || s.scale <= 0.5) return;
    // a browser that saves the battery shows 30 pictures a second, whatever they cost: then fewer pixels would only spoil the view.
    // Reading one point back waits until the picture is finished, which tells its true cost.
    draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    const cost = performance.now() - now; if (cost < mean * 0.55) return;
    share = s.scale = Math.max(0.5, s.scale * Math.min(0.85, Math.max(0.6, Math.sqrt(16 / cost)))); resize(); draw(); // a new size clears the picture
  };
}
