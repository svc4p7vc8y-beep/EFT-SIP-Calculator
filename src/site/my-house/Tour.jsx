import React, { useEffect, useRef, useState } from "react";

const styles = `header,aside,#expand{display:none!important}
  body,main,.stage{width:100%;height:100dvh;overflow:hidden}
  main{display:block}.stage:not(.expanded) .scene{flex:1;min-height:0}
  #finishes{flex:none}
  @media(max-height:500px){#world,#finishes{max-height:42dvh;overflow:auto}.hint{display:none}}`;

export default function Tour({ house, preferences, onReady }) {
  const [html, setHtml] = useState("");
  const [failed, setFailed] = useState(false);
  const frame = useRef(null);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([
      import("../../react/export/showcase/render.js"),
      fetch(house.scene, { signal }).then((r) => r.json()),
    ])
      .then(([{ renderProposal }, scene]) => {
        if (!signal.aborted)
          setHtml(
            renderProposal(scene).replace("</style>", styles + "</style>"),
          );
      })
      .catch(() => {
        if (!signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [house]);
  function ready() {
    const doc = frame.current.contentDocument;
    if (!doc?.querySelector("#model")) return;
    const find = (s) => doc.querySelector(s);
    const update = () => {
      const environment = find("#weather").hidden
        ? "Студия"
        : find("#weather").ariaLabel;
      preferences.current[house.id] = [
        environment,
        find("#finishNote").textContent,
        find("#roofNote").textContent,
      ]
        .filter(Boolean)
        .join(". ");
    };
    update();
    doc.addEventListener("click", update);
    doc.addEventListener("change", update);
    onReady();
  }
  if (failed)
    return (
      <p role="alert">
        Не удалось загрузить 3D. Откройте планировку или повторите попытку.
      </p>
    );
  return html ? (
    <iframe
      ref={frame}
      title={"3D — " + house.name}
      srcDoc={html}
      onLoad={ready}
    />
  ) : (
    <p role="status">Загружаем 3D…</p>
  );
}
