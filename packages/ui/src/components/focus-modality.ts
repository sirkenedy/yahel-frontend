let byPointer = false;

if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', () => (byPointer = true), true);
  document.addEventListener('keydown', () => (byPointer = false), true);
}

/**
 * Moves focus by script, as a menu or dialog does when it opens. After a press of the pointer the browser would still
 * draw a ring there; the element is marked so it does not (`[data-quiet-focus]`), until a key is pressed or focus leaves.
 * After a key, the ring shows as usual.
 */
export function moveFocus(element: HTMLElement | null | undefined) {
  if (!element) return;
  element.focus({ preventScroll: true });
  if (!byPointer || element.hasAttribute('data-quiet-focus')) return;
  element.setAttribute('data-quiet-focus', '');
  const clear = () => {
    element.removeAttribute('data-quiet-focus');
    element.removeEventListener('blur', clear);
    document.removeEventListener('keydown', clear, true);
  };
  element.addEventListener('blur', clear);
  document.addEventListener('keydown', clear, true);
}
