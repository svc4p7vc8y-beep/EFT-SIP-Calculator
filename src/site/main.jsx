import React from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import Site from "./Site.jsx";
import "./site.css";
import "./escrow.css";
import "./hero-intro.css";

// On refresh, clear the old section before the hero and calculator read
// the fragment. Leave direct links and back/forward navigation alone.
const navigation = performance.getEntriesByType("navigation")[0];
if (navigation?.type === "reload") {
  const previous = history.scrollRestoration;
  history.scrollRestoration = "manual";
  if (location.hash) {
    history.replaceState(history.state, "", location.pathname + location.search);
  }
  const toStart = () => window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  toStart();
  // Browsers can restore the old offset just after pageshow. Keep manual
  // restoration through that step, then return control before the next paint.
  window.addEventListener("pageshow", () => {
    requestAnimationFrame(() => {
      toStart();
      history.scrollRestoration = previous;
    });
  }, { once: true });
}

const root = document.getElementById("root");
const app = (
  <React.StrictMode>
    <Site />
  </React.StrictMode>
);

if (root.hasChildNodes()) hydrateRoot(root, app);
else createRoot(root).render(app);
import "./graphite.css";

import "./river.css";
