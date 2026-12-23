export function isSamePlanSelection(selected, type, id, part) {
  return selected?.type === type && selected?.id === id &&
    (part === undefined || (selected.part ?? "body") === part);
}

// Screen pixels, not model metres: consistent on touch and at every zoom.
export function pointerDragged(start, event, threshold=4) {
  return !!start && Math.hypot(event.clientX-start.x,event.clientY-start.y)>threshold;
}

export function planKeyboardCommand(event, editing = false) {
  if (editing) return null;

  if ((event.ctrlKey || event.metaKey) && !event.altKey) {
    const key=String(event.key).toLowerCase();
    if(event.code==='KeyZ'||key==='z'||key==='я')return event.shiftKey?'redo':'undo';
    if(event.code==='KeyY'||key==='y'||key==='н')return 'redo';
  }

  const plainSpace =
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    (event.code === "Space" || event.key === " ");
  return plainSpace ? "select" : null;
}
