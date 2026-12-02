/**
 * The page's links, buttons and inputs shorter than `min` px, each as "label: N px tall". Run in the page with
 * `page.evaluate(smallTargets, min)`, so it refers to nothing outside itself.
 *
 * An element hidden by the standard screen-reader-only technique is not measured: a 1 by 1 px box that clips its
 * content (`clip: rect(0 0 0 0)` or `clip-path: inset(50%)`, with `overflow: hidden`), on the element or around it.
 * That is how React Aria's `VisuallyHidden` draws the "Dismiss" button at the edges of every popover and dismissable
 * dialog, and how `.ws-flow-hidden` hides text. Such an element is never visible and can't be tapped, so it isn't a
 * touch target; the owner decided it is skipped. Anything visible is still measured, however small.
 */
export function smallTargets(min: number): string[] {
  // Browsers serialise these differently (WebKit among them): with or without commas and units, one value or four.
  const argsOf = (value: string, name: string) => {
    const compact = value.replace(/\s+/g, ' ').trim();
    if (!compact.startsWith(`${name}(`) || !compact.endsWith(')')) return null;
    return compact.slice(name.length + 1, -1).split(/[\s,]+/).filter(Boolean);
  };
  const isRectZero = (value: string) => {
    const args = argsOf(value, 'rect');
    return !!args && args.length === 4 && args.every((one) => /^0(px)?$/.test(one));
  };
  const isInsetHalf = (value: string) => {
    const args = argsOf(value, 'inset');
    return !!args && args.length >= 1 && args.length <= 4 && args.every((one) => one === '50%');
  };
  // A little over 1 px is allowed: WebKit can report the 1 px box (with its -1 px margin) fractionally larger.
  const isTiny = (box: DOMRect) => box.width <= 1.5 && box.height <= 1.5;
  const clipsAway = (node: Element) => {
    const style = getComputedStyle(node);
    const clipped = isRectZero(style.clip) && ['absolute', 'fixed'].includes(style.position);
    const clippedPath = isInsetHalf(style.clipPath) || isInsetHalf(style.getPropertyValue('-webkit-clip-path'));
    const hidesOverflow = ['hidden', 'clip'].includes(style.overflowX) && ['hidden', 'clip'].includes(style.overflowY);
    return (clipped || clippedPath) && hidesOverflow && isTiny(node.getBoundingClientRect());
  };
  const visuallyHidden = (el: Element) => {
    for (let node: Element | null = el; node; node = node.parentElement) if (clipsAway(node)) return true;
    return false;
  };
  return [...document.querySelectorAll<HTMLElement>('a[href], button, input:not([type=hidden])')]
    .filter((el) => !visuallyHidden(el))
    .map((el) => ({ label: el.getAttribute('aria-label') ?? el.textContent?.trim() ?? el.getAttribute('name') ?? el.tagName, box: el.getBoundingClientRect() }))
    // Half a pixel of tolerance: browsers report fractional heights such as 43.99 for a 44 px control.
    .filter(({ box }) => box.width > 0 && box.height > 0 && box.height < min - 0.5)
    .map(({ label, box }) => `${label}: ${Math.round(box.height)}px tall`);
}
