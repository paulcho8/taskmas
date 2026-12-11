// Lightweight canvas snowfall.
export function startSnow(density = 90) {
  const c = document.createElement("canvas");
  c.id = "snow";
  document.body.appendChild(c);
  const ctx = c.getContext("2d");
  let W, H, flakes;
  const reset = () => {
    W = c.width = innerWidth;
    H = c.height = innerHeight;
    flakes = Array.from({ length: density }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: 1 + Math.random() * 2.6,
      s: 0.4 + Math.random() * 1.1,
      w: Math.random() * 2 * Math.PI,
    }));
  };
  reset();
  addEventListener("resize", reset);
  (function tick() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "rgba(255,255,255,.75)";
    for (const f of flakes) {
      f.y += f.s;
      f.w += 0.01;
      f.x += Math.sin(f.w) * 0.4;
      if (f.y > H + 4) { f.y = -4; f.x = Math.random() * W; }
      ctx.globalAlpha = 0.35 + (f.r / 3.6) * 0.5;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(tick);
  })();
}
