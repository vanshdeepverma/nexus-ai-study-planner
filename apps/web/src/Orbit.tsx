import { useEffect, useRef } from "react";
// Project a twisted family of elliptical filaments onto a luminous point cloud.
export function Orbit() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!.getContext("2d")!;
    c.setTransform(2, 0, 0, 2, 650, 600);
    c.clearRect(-325, -300, 650, 600);
    let seed = 97;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 1800; i++) {
      c.fillStyle = "rgba(176,176,255," + rnd() ** 3 + ")";
      c.fillRect(rnd() * 650 - 325, rnd() * 600 - 300, rnd() * 2, rnd() * 2);
    }
    c.globalCompositeOperation = "lighter";
    const g = c.createLinearGradient(-175, -155, 165, 175);
    ["#fc91ff", "#a04bff", "#5035fa", "#248bff", "#4effff"].forEach((s, i) =>
      g.addColorStop(i / 4, s),
    );
    c.strokeStyle = c.fillStyle = g;
    for (let i = 0; i < 390; i++) {
      const a = (i / 390) * 6.283,
        r = i < 250 ? 1 : rnd() * 1.55;
      c.beginPath();
      for (let j = 0; j <= 580; j++) {
        const t = (j * Math.PI) / 290,
          b = a + 3 * t;
        const d = 158 + 34 * Math.sin(3 * t + 0.6) + r * 56 * Math.cos(b);
        const x = d * Math.cos(t) + 32 * Math.sin(t),
          y = d * Math.sin(t) * 0.94 - 35 * Math.cos(t) + r * 43 * Math.sin(b);
        c.lineTo(x, y);
        const s = rnd() ** 5 * 1.95 + 0.22,
          noise = (i < 260 ? 2 : 38) * rnd();
        c.globalAlpha = 0.15 + rnd() * 0.75;
        c.fillRect(x + noise * (rnd() - 0.5), y + noise * (rnd() - 0.5), s, s);
      }
      c.globalAlpha = i < 250 ? 0.22 : 0.065;
      c.lineWidth = 0.55;
      c.stroke();
    }
  }, []);
  return <canvas aria-hidden ref={ref} width="1300" height="1200" />;
}
