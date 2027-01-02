import { useEffect, useRef, useState } from "react";
import HeroIntro from "../HeroIntro.jsx";
import "./walk.css";

// The existing, server-rendered page remains the landing screen for anchors,
// reduced motion, unavailable graphics and slow or failed scene downloads.
export default function WalkHero({ children, phone }) {
  const track = useRef(null);
  const [walking, setWalking] = useState(false);
  useEffect(() => {
    const node = track.current;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const skip = () => motion.matches || navigator.connection?.saveData ||
      (location.hash && location.hash !== "#main") || scrollY > 2;
    const controller = new AbortController();
    const { signal } = controller;
    const stop = () => {
      controller.abort();
      node.dataset.walk = "off";
      setWalking(false);
    };
    if (skip()) {
      node.dataset.walk = "off";
      return;
    }
    motion.addEventListener("change", stop, { signal });
    const slow = setTimeout(stop, 4500);
    import("./tour.js").then(({ mount }) => {
      clearTimeout(slow);
      if (signal.aborted) return;
      if (skip()) return stop();
      setWalking(true);
      mount(node, phone, signal, stop);
    }).catch(stop);
    return () => {
      clearTimeout(slow);
      controller.abort();
    };
  }, [phone]);
  return (
    <div className="walk-track" ref={track}>
      <div className="walk-pin">
        <div className="walk-scene" />
        <div className="walk-home">
          <HeroIntro fromWalk={walking}>{children}</HeroIntro>
        </div>
      </div>
    </div>
  );
}
