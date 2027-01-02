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

import RiverDrawing from "./RiverDrawing.jsx";
import RiverRoof from "./RiverRoof.jsx";
import RiverFrame from "./RiverFrame.jsx";

const stages = [
  ["morning", "Утро", "06:30", Sunrise],
  ["day", "День", "14:00", Sun],
  ["evening", "Вечер", "20:30", Sunset],
  ["night", "Ночь", "23:45", Moon],
];
const photo = (name) => asset("river-v1/" + name + ".webp");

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
    d: Math.min(w * 0.6, h * 0.43, width * 0.31, 480),
  };
}

function partName(u, v) {
  const x = u*1672, y = v*941;
  if (y >= 595) return "Винтовые сваи";
  if (y >= 574) return "Обвязка";
  if (x >= 1170 && x <= 1199 && y <= 342) return "Дымоход";
  if (x < 780 && y <= 488) return "Навес террасы";
  const eave = x < 1092 ? 484-(x-640)*.077 :
    x <= 1302 ? 452-(x-1092)*.49 : x < 1490 ? 349+(x-1302)*.61 : 484;
  if (y <= eave) return "Стропила";
  if (x < 850) return "Терраса";
  if ((x >= 1015 && x <= 1118) || (x >= 1433 && x <= 1470)) return "СИП-панели";
  if (x > 1100 && y > 455 && y < 475) return "Ригель";
  return "Каркас";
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

export default function HeroIntro({ children, fromWalk }) {
  const hero = useRef(null),
    frame = useRef(null),
    lens = useRef(null),
    drag = useRef(null);
  const evening = useRef(null),
    sketch = useRef(null);
  const [phase, setPhase] = useState("loading");
  const [scene, setScene] = useState(2);
  const [pinned, setPinned] = useState(false);
  const [inView, setInView] = useState(true);
  const [missing, setMissing] = useState([]);
  useEffect(() => {
    if (fromWalk) {
      setPhase("done");
      setScene(1);
    }
  }, [fromWalk]);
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
    const el = lens.current;
    const w = el.clientWidth,
      h = el.clientHeight;
    const px = Math.min(0.943, Math.max(0.382, u)) * w,
      py = Math.max(0.312, Math.min(0.66, v)) * h;
    const radius = parseFloat(el.style.getPropertyValue("--d")) / 2,
      left = el.offsetLeft;
    const center = Math.min(
      hero.current.clientWidth - radius - 5 - left,
      Math.max(radius + 5 - left, px),
    );
    el.style.setProperty("--x", center + "px");
    el.style.setProperty("--y", py + "px");
    el.style.setProperty("--focusX", px + "px");
    el.style.setProperty("--focusY", py + "px");
    const label = el.querySelector(".river-part"),
      text = partName(px / w, py / h);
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
      for (const layer of [frame.current, lens.current]) {
        for (const [name, n] of Object.entries(size))
          layer.style.setProperty("--" + name, n + "px");
      }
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
      phase === "loading" ? 10000 : 12000,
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
              <RiverDrawing />
            </div>
            {!missing.includes("evening") && <RiverRoof light={stages[scene][0]} />}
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
                } else if (!pinned && e.pointerType === "mouse") point(e);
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
      <div className="river-lens" aria-hidden="true" ref={lens}>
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
              src={photo("structure-rafters")}
              alt=""
              onError={() => failed("structure")}
            />
            <RiverFrame />
          </div>
          <div className="reticle" />
          <span className="river-part">СИП-панели</span>
        </div>
      </div>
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
          <a href="./my-house.html">
            Собрать свой дом <ArrowUpRight />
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
              locate(0.654, 0.409);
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
