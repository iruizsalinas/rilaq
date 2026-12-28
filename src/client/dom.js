export function isPlainClick(e) {
  return !e.defaultPrevented && !e.button && !(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey);
}

// Runs for a plain click on a link in the header that leads to the catalogue.
export function onHomeClick(act) {
  for (const link of document.querySelectorAll('.brand, .catalogue')) {
    link.addEventListener('click', e => isPlainClick(e) && act(e));
  }
}

export function isOnScreen(box) {
  return box.width > 0 && box.bottom > 0 && box.top < innerHeight;
}

export function centerOf(box) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
