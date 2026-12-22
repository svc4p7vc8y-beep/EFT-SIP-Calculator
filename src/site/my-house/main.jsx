import React from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import Landing from "./Landing.jsx";
import { recordPublicVisit } from "../../shared/team-api.js";
import "./landing.css";

const catalog = JSON.parse(document.getElementById("landing-data").textContent);
const root = document.getElementById("root");
const app = <Landing catalog={catalog} />;
if (root.hasChildNodes()) hydrateRoot(root, app);
else createRoot(root).render(app);
recordPublicVisit().catch(() => {});
