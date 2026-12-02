import { expect, test } from './support/test';
import { smallTargets } from './support/touch-targets';

// React Aria's `VisuallyHidden` styles, as it wraps the "Dismiss" button at the edges of a popover or dialog.
const visuallyHidden = 'border:0;clip:rect(0 0 0 0);clip-path:inset(50%);height:1px;margin:-1px;overflow:hidden;padding:0;position:absolute;width:1px;white-space:nowrap';

test.describe('the touch-target measure', () => {
  test.beforeEach(async ({ page }) => {
    await page.setContent(`
      <style>button { box-sizing: border-box; margin: 4px; padding: 0; border: 0; font: 12px sans-serif; }</style>
      <button style="height: 44px">Big enough</button>
      <button style="height: 20px">Small and visible</button>
      <button style="width: 1px; height: 1px; overflow: hidden">Tiny and visible</button>
      <div style="${visuallyHidden}"><button aria-label="Dismiss" tabindex="-1" style="width: 1px; height: 6px"></button></div>
      <span style="position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%)"><button style="height: 6px">Hidden text control</button></span>
      <button style="height: 20px; clip-path: inset(50%); overflow: hidden">Clipped but full size</button>
      <div style="position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0px, 0px, 0px, 0px)"><button style="height: 6px">Clip alone</button></div>
      <div style="position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50% 50% 50% 50%)"><button style="height: 6px">Four-value inset</button></div>
      <div style="position: absolute; width: 1.4px; height: 1.4px; overflow: hidden; clip-path: inset(50%)"><button style="height: 6px">Fractional box</button></div>
      <div style="width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0)"><button style="height: 6px">Clip that does not apply</button></div>
      <div style="position: absolute; width: 2px; height: 2px; overflow: hidden; clip-path: inset(50%)"><button style="height: 6px">Clipped 2 px box</button></div>
    `);
  });

  test('reports a visible control that is too small, however small', async ({ page }) => {
    const small = await page.evaluate(smallTargets, 44);
    expect(small).toContain('Small and visible: 20px tall');
    expect(small).toContain('Tiny and visible: 1px tall');
    expect(small).not.toContain('Big enough: 44px tall');
  });

  test('skips only controls hidden the screen-reader-only way', async ({ page }) => {
    const small = await page.evaluate(smallTargets, 44);
    // How this browser reports React Aria's wrapper, so a failure says why.
    const reported = await page.evaluate(() => {
      const wrapper = document.querySelector('[aria-label="Dismiss"]')!.parentElement!;
      const style = getComputedStyle(wrapper);
      const box = wrapper.getBoundingClientRect();
      return `clip ${style.clip}; clip-path ${style.clipPath}; overflow ${style.overflowX} ${style.overflowY}; position ${style.position}; ${box.width}x${box.height}`;
    });
    expect(small.some((one) => one.startsWith('Dismiss')), reported).toBe(false);
    expect(small.some((one) => one.startsWith('Hidden text control'))).toBe(false);
    // A clip that isn't on a 1 by 1 px box isn't the technique: the control is still measured.
    expect(small).toContain('Clipped but full size: 20px tall');
    expect(small).toContain('Clipped 2 px box: 6px tall');
    // `clip` applies only to a positioned box; on any other it hides nothing.
    expect(small).toContain('Clip that does not apply: 6px tall');
  });

  test('recognises the technique however the browser writes it', async ({ page }) => {
    const small = await page.evaluate(smallTargets, 44);
    for (const name of ['Clip alone', 'Four-value inset', 'Fractional box']) expect(small.some((one) => one.startsWith(name)), name).toBe(false);
  });
});
