import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Moon,
  RotateCcw,
  SkipForward,
  Snowflake,
  Sun,
  Sunrise,
  Sunset,
  X,
  ZoomIn,
} from "lucide-react";
import { asset } from "./data.js";

const stages = [
  ["morning", "Утро", "06:30", Sunrise],
  ["day", "День", "14:00", Sun],
  ["evening", "Вечер", "20:30", Sunset],
  ["night", "Ночь", "23:45", Moon],
];
const photo = (name) => asset("river-v1/" + name + ".webp");
const outline = [
  "M640 467L1088 420 1302 316 1498 438M649 477L1092 433 1301 338 1489 447",
  "M1313 314L920 395 781 452M1180 342V303H1197V339M1485 438L1580 468",
  "M654 470V576L1571 572V471L1488 457M652 584L1570 579",
  "M1092 421V574M1119 420V568L1434 568 1434 427M1488 436V576M1118 443L1435 453",
  "M701 474V567M814 456V573M857 453V566M964 440V576M1016 440V567M1189 393V569M1248 362V569M1337 369V567M1387 402V568",
  "M1013 455L858 466V570M1460 450V568M1560 478V554M727 562v-21h72v21M750 538v-6h44v8M1281 348v121m-16 7q16-26 32 0z",
];
const portrait =
  "(max-aspect-ratio:6/5), (max-width:740px) and (orientation:portrait)";

// Keep pointer coordinates, drawing and all six exposures in the same 1672 × 941 frame.
function frameSize(w, h) {
  let width, left, top;
  if (window.matchMedia(portrait).matches) {
    width = Math.max(Math.min(w * 1.76, h * 1.03), w * 1.12);
    left = Math.max(w - width, Math.min(0, w * 0.5 - width * 0.67));
    top = h * 0.571 - ((width * 941) / 1672) * 0.475;
  } else {
    width = Math.max(w, (h * 1672) / 941);
    left = (w - width) * 0.91;
    top = (h - (width * 941) / 1672) * 0.49;
  }
  return {
    w: width,
    h: (width * 941) / 1672,
    left,
    top,
    d: Math.min(w * 0.6, h * 0.39, width * 0.246, 480),
  };
}

function partName(u, v) {
  const edge = u > 0.772 ? 0.34 + (u - 0.777) * 1.1 : 0.34 + (0.777 - u) * 0.44;
  if (v > 0.606) return "Свайный фундамент";
  if (v > 0.575) return "Перекрытие";
  if (v < edge + 0.058) return "Конструкция крыши";
  if (u < 0.51) return "Терраса";
  return u > 0.68 && u < 0.848 ? "Каркас" : "СИП-панели";
}

function TimeRail({ scene, select, playing }) {
  const slide = useRef(null);
  function scrub(event) {
    const r = event.currentTarget.getBoundingClientRect();
    const n = Math.round(
      (((event.clientX - r.left) / r.width - 0.06) * 3) / 0.88,
    );
    select(Math.max(0, Math.min(3, n)));
  }
  return (
    <>
      <div className="clock">
        <output className="river-time">{stages[scene][2]}</output>
        <span>{stages[scene][1]}</span>
      </div>
      <div
        className="rail"
        role="group"
        aria-label="Время суток"
        inert={playing}
        style={{ "--pos": (scene * 100) / 3 + "%" }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          slide.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          scrub(e);
        }}
        onPointerMove={(e) => {
          if (e.pointerId === slide.current) scrub(e);
        }}
        onLostPointerCapture={() => {
          slide.current = null;
        }}
      >
        <div className="track" />
        {stages.map(([id, label, , Icon], i) => (
          <button
            type="button"
            key={id}
            aria-pressed={scene === i}
            onClick={() => select(i)}
            onKeyDown={(e) => {
              if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
              e.preventDefault();
              const next = (scene + (e.key === "ArrowRight" ? 1 : 3)) % 4;
              select(next);
              e.currentTarget.parentElement
                .querySelectorAll("button")
                [next].focus();
            }}
          >
            <Icon aria-hidden="true" />
            <i />
            <span>{label}</span>
          </button>
        ))}
      </div>
    </>
  );
}

// Position, size, cycle, offset and horizontal drift are staggered so the
// snowfall doesn't restart as a group when the time of day changes.
const flakes = [
  [9, 10, 5.2, 1.3, -8],
  [21, 14, 6.4, 4.5, 10],
  [33, 8, 4.6, 0.3, 5],
  [41, 12, 5.8, 3.2, -11],
  [55, 9, 4.8, 2, 7],
  [67, 15, 6.1, 0.8, -9],
  [78, 8, 5.3, 4, 8],
  [88, 12, 6.7, 3.2, -4],
];

function WinterCloud() {
  return (
    <div className="river-winter">
      <svg className="winter-cloud" viewBox="0 0 202 78" aria-hidden="true">
        <defs>
          <linearGradient id="winter-sky" x2="0" y2="1">
            <stop offset="40%" stopColor="#fff" />
            <stop offset="100%" stopColor="#dcedff" />
          </linearGradient>
        </defs>
        <path
          fill="url(#winter-sky)" stroke="#fff" strokeWidth="2"
          d="M25 68C-5 68-6 28 23 27C28 12 44 7 59 14C75-5 109-1 120 18C135 4 161 9 170 25C206 20 212 67 178 68Q164 77 147 70Q124 81 105 72Q79 80 61 71Q39 77 25 68Z"
        />
      </svg>
      <Snowflake aria-hidden="true" />
      Строим зимой
      <span className="winter-snow" aria-hidden="true">
        {flakes.map(([left, size, period, offset, drift]) => (
          <Snowflake
            key={left}
            style={{
              left: `${left}%`,
              fontSize: `${size / 16}em`,
              animationDuration: `${period}s`,
              animationDelay: `-${offset}s`,
              "--drift": `${drift}px`,
            }}
          />
        ))}
      </span>
    </div>
  );
}

export default function HeroIntro({ children }) {
  const hero = useRef(null),
    frame = useRef(null),
    drag = useRef(null);
  const evening = useRef(null),
    sketch = useRef(null);
  const [phase, setPhase] = useState("loading");
  const [scene, setScene] = useState(2);
  const [pinned, setPinned] = useState(false);
  const [inView, setInView] = useState(true);
  const [missing, setMissing] = useState([]);
  const playing = phase !== "done";
  const canReplay = !missing.includes("sketch") && !missing.includes("evening");
  const repeatLabel = playing ? "Пропустить анимацию" : "Повторить анимацию";
  const Replay = playing ? SkipForward : RotateCcw;
  const Lens = pinned ? X : ZoomIn;
  function failed(id) {
    setMissing((list) => (list.includes(id) ? list : [...list, id]));
    if (id === "sketch" || id === "evening") setPhase("done");
    if (id === "structure") hide();
    if (stages[scene][0] === id) setScene(2);
  }
  function hide() {
    setPinned(false);
    hero.current?.classList.remove("revealed");
  }
  function locate(u, v) {
    const el = frame.current;
    const w = el.clientWidth,
      h = el.clientHeight;
    const px = Math.min(0.937, Math.max(0.395, u)) * w,
      py = Math.max(0.338, Math.min(0.64, v)) * h;
    const radius = parseFloat(el.style.getPropertyValue("--d")) / 2,
      left = el.offsetLeft;
    const center = Math.min(
      hero.current.clientWidth - radius - 5 - left,
      Math.max(radius + 5 - left, px),
    );
    el.style.setProperty("--x", center + "px");
    el.style.setProperty("--y", py + "px");
    el.querySelector(".river-glassScene").style.translate =
      (center - px) * 0.19 + "px 0";
    const label = el.querySelector(".river-part"),
      text = partName(u, v);
    if (label.textContent !== text) label.textContent = text;
    hero.current.classList.add("revealed");
  }
  function point(e) {
    const b = frame.current.getBoundingClientRect();
    locate((e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height);
  }
  useEffect(() => {
    const root = hero.current;
    const layout = () => {
      const size = frameSize(root.clientWidth, root.clientHeight);
      for (const [name, n] of Object.entries(size))
        frame.current.style.setProperty("--" + name, n + "px");
      hide();
    };
    layout();
    const resize = new ResizeObserver(layout);
    resize.observe(root);
    const visibility = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { threshold: 0.01 },
    );
    visibility.observe(root);
    const escape = (e) => {
      if (e.key === "Escape") {
        hide();
        setPhase("done");
      }
    };
    const outside = (e) => {
      if (!e.target.closest(".river-house,.river-inspect,.rail")) hide();
    };
    document.addEventListener("keydown", escape);
    document.addEventListener("pointerdown", outside);
    return () => {
      resize.disconnect();
      visibility.disconnect();
      document.removeEventListener("keydown", escape);
      document.removeEventListener("pointerdown", outside);
    };
  }, []);
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const finish = () => setPhase("done");
    if (motion.matches || (location.hash && location.hash !== "#main"))
      finish();
    const change = () => {
      if (motion.matches) finish();
    };
    motion.addEventListener("change", change);
    return () => motion.removeEventListener("change", change);
  }, []);
  useEffect(() => {
    if (phase === "done") return;
    let active = true;
    const timer = setTimeout(
      () => setPhase("done"),
      phase === "loading" ? 10000 : 8000,
    );
    if (phase === "loading") {
      Promise.all([evening.current.decode(), sketch.current.decode()]).then(
        () => {
          if (active) setPhase("playing");
        },
        () => {
          if (active) setPhase("done");
        },
      );
    }
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [phase]);

  function select(n) {
    if (!missing.includes(stages[n][0])) setScene(n);
  }
  function replay() {
    hide();
    setScene(2);
    setPhase(playing ? "done" : "playing");
  }
  const classes = [
    "river-hero",
    inView && "in-view",
    playing && "opening",
    phase === "playing" && "run",
    scene < 2 && "bright",
    pinned && "pinned",
    pinned && "revealed",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <section
      className={classes}
      ref={hero}
      data-phase={phase}
      aria-labelledby="welcome-title"
    >
      <div className="landscape" aria-hidden="true">
        <div className="river-frame" ref={frame}>
          <div
            className="river-camera"
            onAnimationEnd={(e) => {
              if (e.target === e.currentTarget) setPhase("done");
            }}
          >
            <img
              ref={evening}
              fetchPriority="high"
              src={
                missing.includes("evening")
                  ? asset("hero-evening-v1.webp")
                  : photo("evening")
              }
              className="plate"
              alt=""
              onError={() => failed("evening")}
            />
            {stages.map(
              ([id], i) =>
                i !== 2 &&
                !missing.includes(id) && (
                  <img
                    key={id}
                    fetchPriority="low"
                    src={photo(id)}
                    className={scene === i ? "plate lit" : "plate"}
                    alt=""
                    onError={() => failed(id)}
                  />
                ),
            )}
            <div className="river-paper">
              <img
                ref={sketch}
                className="river-pencil"
                fetchPriority="high"
                src={photo("sketch")}
                alt=""
                onError={() => failed("sketch")}
              />
              <svg
                viewBox="0 0 1672 941"
                className="river-drawing"
                fill="none"
                stroke="#483f35"
                strokeWidth="1.8"
                strokeLinecap="round"
              >
                {outline.map((d, i) => (
                  <path key={d} d={d} pathLength="1" style={{ "--i": i }} />
                ))}
              </svg>
            </div>
          </div>
          <div className="river-glass">
            <div className="river-glassScene">
              <div
                className="river-glassSky"
                style={{
                  backgroundImage: "url(" + photo(stages[scene][0]) + ")",
                }}
              />
              <img
                className="river-bones"
                fetchPriority="low"
                src={photo("structure")}
                alt=""
                onError={() => failed("structure")}
              />
            </div>
            <div className="reticle" />
            <span className="river-part">СИП-панели</span>
          </div>
          {!missing.includes("structure") && (
            <div
              className="river-house"
              onPointerMove={(e) => {
                if (playing) return;
                const start = drag.current;
                if (start && start.id === e.pointerId) {
                  if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6)
                    start.moved = true;
                  point(e);
                } else if (e.pointerType === "mouse") point(e);
              }}
              onPointerDown={(e) => {
                if (playing || e.button !== 0 || !e.isPrimary) return;
                drag.current = {
                  id: e.pointerId,
                  x: e.clientX,
                  y: e.clientY,
                  moved: false,
                  was: pinned,
                };
                e.currentTarget.setPointerCapture(e.pointerId);
                point(e);
              }}
              onPointerUp={(e) => {
                const start = drag.current;
                if (!start || start.id !== e.pointerId) return;
                if (start.was && !start.moved) hide();
                else setPinned(true);
                drag.current = null;
              }}
              onPointerCancel={() => {
                drag.current = null;
                hide();
              }}
              onPointerLeave={() => {
                if (!pinned && !drag.current) hide();
              }}
            />
          )}
        </div>
      </div>
      <div className="shade" aria-hidden="true" />
      {children}
      <WinterCloud />
      <div className="copy">
        <h1 id="welcome-title">
          Домой хочется
          <br />
          <em>ещё до переезда.</em>
        </h1>
        <p>
          Дома из СИП-панелей в Московской
          <br /> и Калужской областях.
        </p>
        <div className="actions">
          <a href="#projects">
            Найти свой дом <ArrowUpRight />
          </a>
          <a href="#house-estimate">
            Рассчитать стоимость <ArrowUpRight />
          </a>
        </div>
      </div>
      {!missing.includes("structure") && (
        <button
          type="button"
          className="river-inspect"
          aria-pressed={pinned}
          onClick={() => {
            if (pinned) hide();
            else {
              setPinned(true);
              locate(0.663, 0.494);
            }
          }}
        >
          <Lens />
          <span>{pinned ? "Скрыть разрез" : "На просвет"}</span>
        </button>
      )}
      <footer>
        <TimeRail scene={scene} select={select} playing={playing} />
        <div className="tools">
          {canReplay && (
            <button
              type="button"
              className="river-repeat"
              aria-label={repeatLabel}
              title={repeatLabel}
              onClick={replay}
            >
              <Replay />
              <span>{playing ? "Пропустить" : "Повторить"}</span>
            </button>
          )}
        </div>
      </footer>
    </section>
  );
}
