import { useEffect, useRef } from "react";

type SnowCanvasProps = {
  active: boolean;
  density?: "sidebar" | "sparse";
  className?: string;
};
type Flake = { x: number; y: number; radius: number; fall: number; sway: number; phase: number; phaseSpeed: number; alpha: number };

const createFlakes = (count: number, density: "sidebar" | "sparse"): Flake[] => Array.from({ length: count }, (_, index) => {
  const radius = density === "sparse" ? 1 + Math.random() * 1.2 : 1 + Math.random() * 1.5;
  const maxAlpha = density === "sparse" ? 0.25 : 0.4;
  return {
    x: Math.random(),
    y: (index + Math.random()) / count,
    radius,
    fall: 8 + radius * 7 + Math.random() * 3,
    sway: 1.5 + Math.random() * 3,
    phase: Math.random() * Math.PI * 2,
    phaseSpeed: 0.5 + Math.random() * 0.7,
    alpha: (density === "sparse" ? 0.22 : 0.3) + ((radius - 1) / 1.5) * maxAlpha,
  };
});

export function SnowCanvas({ active, density = "sidebar", className = "sidebar-snow" }: SnowCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d", { alpha: true });
    if (!canvas || !context || !active) return;

    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    let width = 0;
    let height = 0;
    let frame = 0;
    let lastTime = 0;
    let running = false;
    let snowRgb = getComputedStyle(document.documentElement).getPropertyValue("--snow-rgb").trim() || "120, 140, 165";
    let flakes: Flake[] = [];

    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 3);
      width = bounds.width;
      height = bounds.height;
      const count = density === "sparse"
        ? Math.max(10, Math.min(18, 10 + Math.round((width * height) / 70_000)))
        : Math.max(40, Math.min(60, 40 + Math.round((width * height) / 12_000)));
      if (flakes.length !== count) flakes = createFlakes(count, density);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      update();
    };

    const stop = () => {
      running = false;
      cancelAnimationFrame(frame);
    };
    const draw = (time: number) => {
      if (!running) return;
      const delta = lastTime ? Math.min((time - lastTime) / 1000, 0.05) : 0;
      lastTime = time;
      context.clearRect(0, 0, width, height);
      for (const flake of flakes) {
        flake.y += (flake.fall * delta) / Math.max(height, 1);
        flake.phase += delta * flake.phaseSpeed;
        if (flake.y > 1.02) {
          flake.y = -0.025;
          flake.x = Math.random();
        }
        const x = flake.x * width + Math.sin(flake.phase) * flake.sway;
        const y = flake.y * height;
        const bottomFade = Math.max(0, Math.min(1, (1 - flake.y) / 0.12));
        const smoothFade = bottomFade * bottomFade * (3 - 2 * bottomFade);
        context.globalAlpha = flake.alpha * smoothFade;
        context.fillStyle = `rgba(${snowRgb}, 1)`;
        context.beginPath();
        context.arc(x, y, flake.radius, 0, Math.PI * 2);
        context.fill();
      }
      context.globalAlpha = 1;
      frame = requestAnimationFrame(draw);
    };
    const shouldRun = () => active && width > 0 && height > 0 && !media.matches && document.visibilityState === "visible" && document.hasFocus();
    const update = () => {
      if (shouldRun() && !running) {
        running = true;
        lastTime = 0;
        frame = requestAnimationFrame(draw);
      } else if (!shouldRun() && running) stop();
    };

    const observer = new ResizeObserver(resize);
    const themeObserver = new MutationObserver(() => {
      snowRgb = getComputedStyle(document.documentElement).getPropertyValue("--snow-rgb").trim() || "120, 140, 165";
    });
    observer.observe(canvas);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    resize();
    media.addEventListener("change", update);
    document.addEventListener("visibilitychange", update);
    window.addEventListener("focus", update);
    window.addEventListener("blur", update);
    update();

    return () => {
      stop();
      observer.disconnect();
      themeObserver.disconnect();
      media.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("focus", update);
      window.removeEventListener("blur", update);
    };
  }, [active, density]);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
