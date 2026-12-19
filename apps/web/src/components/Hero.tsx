import { useEffect, useState, type CSSProperties, type PointerEvent } from "react";
import { ITEMS } from "./items";

// The product area in the design, in its own pixels.
const AREA = { x: 9, y: 73, w: 1263, h: 422 };
const MOVES = ["float", "sway", "bounce", "orbit", "wobble"];
const SPINNERS = new Set(["basketball", "football", "baseball"]);

type Item = (typeof ITEMS)[number];

const useSmallScreen = () => {
  const query = "(max-width: 700px)";
  const [small, setSmall] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query);
    const update = () => setSmall(m.matches);
    m.addEventListener("change", update);
    return () => m.removeEventListener("change", update);
  }, []);
  return small;
};

/** Per-item timing and direction, fixed by position in the list so renders stay stable. */
const style = (item: Item, n: number): CSSProperties => ({
  "--delay": `${(n * 37) % 900}ms`,
  "--time": `${3 + ((n * 13) % 30) / 10}s`,
  "--lag": `-${(n * 29) % 50 / 10}s`,
  "--depth": 6 + ((n * 7) % 22),
  "--tilt": `${((n * 47) % 17) - 8}deg`,
  // Where the item flies in from: the middle of the area.
  "--from-x": `${(AREA.x + AREA.w / 2 - item.x - item.w / 2) / item.w * 100}%`,
  "--from-y": `${(AREA.y + AREA.h / 2 - item.y - item.h / 2) / item.h * 100}%`,
}) as CSSProperties;

function Product({ item, n, onPick }: { item: Item; n: number; onPick: (query: string) => void }) {
  return (
    <button type="button" className="drift" onClick={() => onPick(item.query)} aria-label={`Search for ${item.query}`} title={item.query}>
      <span className={`bob ${SPINNERS.has(item.id) ? "spin" : MOVES[n % MOVES.length]}`}>
        {/* The files are 4x the design size, so CSS sets the size on screen (--w is the design width). */}
        <img src={`/items/${item.id}.webp`} alt="" width={item.w} height={item.h} draggable={false} style={{ "--w": `${item.w}px` } as CSSProperties} />
      </span>
    </button>
  );
}

export default function Hero({ searching, onPick }: { searching: boolean; onPick: (query: string) => void }) {
  const small = useSmallScreen();

  function follow(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "mouse") return;
    const box = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", String((e.clientX - box.left) / box.width * 2 - 1));
    e.currentTarget.style.setProperty("--my", String((e.clientY - box.top) / box.height * 2 - 1));
  }

  // Phones: the products would be tiny if scaled down, so they stream past in rows instead.
  if (small) {
    const rows = [0, 1, 2].map((r) => ITEMS.filter((_, n) => n % 3 === r));
    return (
      <div className={`marquee${searching ? " searching" : ""}`}>
        {rows.map((row, r) => (
          <div className="lane" key={r}>
            <div className="train">
              {/* Drawn twice so the loop has no gap. */}
              {[...row, ...row].map((item, n) => (
                <span className="car" key={`${item.id}-${n}`} aria-hidden={n >= row.length} style={style(item, n + r)}>
                  <Product item={item} n={n + r} onPick={onPick} />
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      className={`hero${searching ? " searching" : ""}`}
      onPointerMove={follow}
      onPointerLeave={(e) => { e.currentTarget.style.setProperty("--mx", "0"); e.currentTarget.style.setProperty("--my", "0"); }}
    >
      {ITEMS.map((item, n) => (
        <div
          className="item"
          key={item.id}
          style={{
            ...style(item, n),
            left: `${(item.x - AREA.x) / AREA.w * 100}%`,
            top: `${(item.y - AREA.y) / AREA.h * 100}%`,
            width: `${item.w / AREA.w * 100}%`,
          }}
        >
          <Product item={item} n={n} onPick={onPick} />
        </div>
      ))}
    </div>
  );
}
