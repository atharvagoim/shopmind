import { useEffect, useRef } from "react";

const SPARKS = 9;

/** Page-wide effects: a soft light that trails the mouse, and a burst of sparks on every tap. */
export default function Effects() {
  const glow = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const follow = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || !glow.current) return;
      glow.current.style.translate = `${e.clientX}px ${e.clientY}px`;
      glow.current.style.opacity = "1";
    };
    const burst = (e: PointerEvent) => {
      // Buttons and links only, so dragging the price bar or typing stays calm.
      if (!(e.target as Element).closest?.("button, a") || !layer.current) return;
      const pop = document.createElement("span");
      pop.className = "pop";
      pop.style.left = `${e.clientX}px`;
      pop.style.top = `${e.clientY}px`;
      for (let n = 0; n < SPARKS; n++) {
        const spark = document.createElement("i");
        spark.style.setProperty("--a", `${(360 / SPARKS) * n}deg`);
        spark.style.setProperty("--h", String((250 + n * 22) % 360));
        pop.append(spark);
      }
      layer.current.append(pop);
      setTimeout(() => pop.remove(), 700);
    };
    addEventListener("pointermove", follow, { passive: true });
    addEventListener("pointerdown", burst, { passive: true });
    return () => {
      removeEventListener("pointermove", follow);
      removeEventListener("pointerdown", burst);
    };
  }, []);

  return (
    <div aria-hidden="true">
      <div className="glow" ref={glow} />
      <div className="pops" ref={layer} />
    </div>
  );
}
