import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Browser, Page } from '@playwright/test';
import { settled } from './accounts-screens';

/** The Admin console's design boards (`design-system/admin-console/`). */
const here = dirname(fileURLToPath(import.meta.url));
const project = resolve(here, '../../design-system/admin-console/project');
/** Where the side-by-side sheets go: under `test-results/`, which git ignores. */
export const compareFolder = resolve(here, '../../test-results/board-compare');

export type BoardSize = 'Web' | 'Tablet' | 'Mobile';
export type BoardTheme = 'light' | 'dark';

export interface BoardComparison {
  board: string;
  size: BoardSize;
  theme: BoardTheme;
  /** The share of pixels that differ, 0 to 1. */
  ratio: number;
  /** The board, the app and their difference side by side. */
  sheet: string;
}

interface CanvasBoard {
  w: number;
  h: number;
}

let canvas: Record<string, CanvasBoard> | null = null;
const sizeOf = async (file: string) => {
  canvas ??= (JSON.parse(await readFile(join(project, 'canvas.json'), 'utf8')) as { boards: Record<string, CanvasBoard> }).boards;
  const board = canvas[file];
  if (!board) throw new Error(`${file} is not on the design canvas`);
  return { width: board.w, height: board.h };
};

/** A channel difference above this counts as a different pixel: anti-aliasing and font hinting stay under it. */
const TOLERANCE = 40;

/** Draws the board, the app and their difference side by side in the page's canvas, and counts the pixels that differ. */
const diffIn = (page: Page, board: Buffer, app: Buffer) =>
  page.evaluate(
    async ({ board, app, tolerance }) => {
      const load = (data: string) =>
        new Promise<HTMLImageElement>((done, fail) => {
          const image = new Image();
          image.onload = () => done(image);
          image.onerror = fail;
          image.src = `data:image/png;base64,${data}`;
        });
      const [a, b] = await Promise.all([load(board), load(app)]);
      const width = Math.max(a.width, b.width);
      const height = Math.max(a.height, b.height);
      const pixels = (image: HTMLImageElement) => {
        const one = document.createElement('canvas');
        one.width = width;
        one.height = height;
        const context = one.getContext('2d')!;
        context.fillStyle = '#ff00ff';
        context.fillRect(0, 0, width, height);
        context.drawImage(image, 0, 0);
        return context.getImageData(0, 0, width, height);
      };
      const left = pixels(a);
      const right = pixels(b);
      const sheet = document.createElement('canvas');
      sheet.width = width * 3;
      sheet.height = height;
      const context = sheet.getContext('2d')!;
      const marks = context.createImageData(width, height);
      let differing = 0;
      for (let i = 0; i < left.data.length; i += 4) {
        const differs = [0, 1, 2].some((c) => Math.abs(left.data[i + c]! - right.data[i + c]!) > tolerance);
        if (differs) differing += 1;
        const grey = (left.data[i]! + left.data[i + 1]! + left.data[i + 2]!) / 3;
        marks.data.set(differs ? [255, 0, 80, 255] : [grey, grey, grey, 70], i);
      }
      context.drawImage(a, 0, 0);
      context.drawImage(b, width, 0);
      context.fillStyle = '#ffffff';
      context.fillRect(width * 2, 0, width, height);
      context.putImageData(marks, width * 2, 0);
      return { ratio: differing / (width * height), sheet: sheet.toDataURL('image/png').split(',')[1]! };
    },
    { board: board.toString('base64'), app: app.toString('base64'), tolerance: TOLERANCE },
  );

/**
 * Renders a design board and the matching app screen at the board's own size, and measures how far apart they are.
 * `open` brings the app to the state the board draws (see `openAdminConsole`). Writes the side-by-side sheet to
 * `test-results/board-compare/` and returns the share of differing pixels.
 */
export async function compareBoard(browser: Browser, board: string, size: BoardSize, theme: BoardTheme, open: (page: Page) => Promise<void>): Promise<BoardComparison> {
  const file = `console/${board}${size}${theme === 'dark' ? 'Dark' : ''}.dc.html`;
  const viewport = await sizeOf(file);
  const touch = size !== 'Web';
  const options = { viewport, deviceScaleFactor: 1, colorScheme: theme, reducedMotion: 'reduce', timezoneId: 'UTC' } as const;
  // A board has no viewport tag, so it is drawn as a plain page; the app is opened as the device would.
  const boardContext = await browser.newContext(options);
  const context = await browser.newContext({ ...options, hasTouch: touch, isMobile: size === 'Mobile' });
  try {
    const drawn = await boardContext.newPage();
    await drawn.goto(pathToFileURL(join(project, file)).href);
    // A board is a still: its animations are stopped by the screenshot rather than waited for, as some loop.
    await drawn.evaluate(() => document.fonts.ready);
    const boardShot = await drawn.screenshot({ animations: 'disabled' });

    const app = await context.newPage();
    await open(app);
    await app.evaluate(() => document.fonts.ready);
    await settled(app);
    const appShot = await app.screenshot({ animations: 'disabled' });

    const { ratio, sheet } = await diffIn(drawn, boardShot, appShot);
    const path = join(compareFolder, `${board}-${size}-${theme}.png`);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, Buffer.from(sheet, 'base64'));
    return { board, size, theme, ratio, sheet: path };
  } finally {
    await Promise.all([boardContext.close(), context.close()]);
  }
}
