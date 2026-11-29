import { writeFile } from 'node:fs/promises';
import type { Locator, Page } from '@playwright/test';
import { catalogueServer } from './catalogueFixtures';
import { seedRouting } from './routingFixtures';
import { expect, profileRoute, test } from './sessionFixtures';
import ar from '../../src/i18n/locales/ar/home.json' with { type: 'json' };
import en from '../../src/i18n/locales/en/home.json' with { type: 'json' };

const activeTitle = (stage: Locator) => stage.locator('[data-slot="active"] h3');
const playhead = (stage: Locator) => stage.evaluate(element => Number(element.style.getPropertyValue('--spotlight-position')));

async function tapPreview(page: Page, stage: Locator, slot: 'previous' | 'next', mobile: boolean) {
  const preview = stage.locator(`[data-slot="${slot}"] .spotlight-image`);
  await preview.evaluate(element => {
    const box = element.getBoundingClientRect();
    const y = box.top + box.height * 0.45;
    const headerBottom = document.querySelector('.home-shell > header')?.getBoundingClientRect().bottom ?? 0;
    if (y < headerBottom + 10 || y > innerHeight - 10) {
      scrollBy({ top: y - innerHeight / 3, behavior: 'instant' });
    }
  });
  const viewport = (await stage.boundingBox())!;
  const card = (await preview.boundingBox())!;
  const x = (Math.max(viewport.x, card.x) + Math.min(viewport.x + viewport.width, card.x + card.width)) / 2;
  const y = card.y + card.height * 0.45;
  if (mobile) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}

for (const locale of ['en', 'ar'] as const) {
  for (const width of [1440, 390]) {
    test(`initiative spotlight in ${locale} at ${width}px`, async ({ page, context }, info) => {
      const mobile = width === 390;
      test.skip(info.project.name !== (mobile ? 'mobile-chromium' : 'chromium'));
      const copy = locale === 'ar' ? ar.projects : en.projects;
      const errors: string[] = [];
      page.on('console', message => {
        if (message.type() === 'error' && !(profileRoute.test(message.location().url) && message.text().includes('401'))) errors.push(message.text());
      });
      page.on('pageerror', error => errors.push(error.message));
      await page.setViewportSize({ width, height: mobile ? 844 : 900 });
      const server = await catalogueServer(context);
      server.state.projectCount = 4;
      await seedRouting(page, 'anonymous', locale);
      await page.goto('/');

      const section = page.locator('#initiatives');
      const stage = section.locator('.spotlight-stage');
      const next = section.getByRole('button', { name: copy.next });
      const prev = section.getByRole('button', { name: copy.previous });
      const cta = stage.locator('[data-slot="active"] .spotlight-action');
      const dots = section.locator('.spotlight-dots span');
      await expect(activeTitle(stage)).toHaveText('Garden Residence 1', { timeout: 12_000 });
      await expect(section.getByRole('link', { name: copy.viewAll })).toHaveAttribute('href', '/projects?projectType=1');
      await expect(cta).toHaveAttribute('href', /\/projects\/30000000-0000-4000-8000-000000000001$/);
      await expect(stage.getByRole('article')).toHaveCount(3);
      await expect(stage.locator('.home-project-caption')).toHaveCount(0);
      await expect(stage.locator('[data-slot="active"] time')).toHaveAttribute('datetime', '2026-12-01T12:00:00Z');
      await expect(stage.locator('[data-slot="active"] .spotlight-district')).toHaveText('East Quarter');
      await expect(stage.locator('[data-slot="active"] .spotlight-card-meta > div')).toHaveCount(3);
      await expect(stage.locator('[data-slot="active"] .spotlight-tray')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
      await expect(stage.locator('[data-slot="active"] .spotlight-surface')).toHaveCSS('border-radius', mobile ? '20px' : '24px');
      await expect(stage.locator('[data-slot="active"] .spotlight-image')).toHaveCSS('border-radius', mobile ? '14px' : '16px');
      for (const slot of ['previous', 'next']) {
        await expect(stage.locator(`[data-slot="${slot}"] .spotlight-image`)).toHaveCSS('border-radius', '20px');
        await expect(stage.locator(`[data-slot="${slot}"] .spotlight-tray`)).toBeHidden();
        await expect(stage.locator(`[data-slot="${slot}"] .spotlight-surface`)).toHaveCSS('opacity', '0');
      }
      await expect(dots).toHaveCount(4);
      await expect(dots.nth(0)).toHaveCSS('width', '28px');
      await expect(dots.nth(1)).toHaveCSS('width', '8px');
      await expect(section.getByRole('status').locator('bdi[aria-hidden="true"]')).toHaveText(/^(01|٠١) \/ (04|٠٤)$/);
      expect(await section.locator('xpath=..').evaluate(element => getComputedStyle(element.closest('.home-shell')!).overflowX)).toBe('clip');

      const geometry = await stage.evaluate(element => {
        const rail = element.getBoundingClientRect();
        const rect = (slot: string, item: string) => element.querySelector(`[data-slot="${slot}"] ${item}`)!.getBoundingClientRect();
        const visible = (box: DOMRect) => Math.min(box.right, rail.right) - Math.max(box.left, rail.left);
        const center = rect('active', '.spotlight-surface');
        const photo = rect('active', '.spotlight-image');
        const content = rect('active', '.spotlight-tray');
        const left = rect('previous', '.spotlight-image');
        const right = rect('next', '.spotlight-image');
        return {
          split: content.right <= photo.left + 1,
          stacked: content.top >= photo.bottom - 1,
          centered: Math.abs(center.left + center.right - rail.left - rail.right) < 2,
          sides: [left, right].map(box => ({ width: box.width, visible: visible(box), height: box.height / center.height })),
          ordered: left.right < center.left && center.right < right.left,
          ambient: getComputedStyle(element).backgroundImage.includes('radial-gradient'),
        };
      });
      expect(geometry.centered).toBe(true);
      expect(geometry.ordered).toBe(true);
      expect(geometry.ambient).toBe(true);
      expect(mobile ? geometry.stacked : geometry.split).toBe(true);
      for (const side of geometry.sides) {
        if (mobile) {
          expect(side.visible).toBeGreaterThan(20);
          expect(side.visible).toBeLessThan(40);
        } else {
          expect(side.width).toBeGreaterThan(165);
          expect(side.width).toBeLessThan(210);
          expect(side.visible).toBeCloseTo(side.width, 0);
          expect(side.height).toBeCloseTo(0.82, 2);
        }
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.evaluate(() => document.fonts.ready);
      await section.evaluate((element, inset) => scrollTo({ top: scrollY + element.getBoundingClientRect().top + inset, behavior: 'instant' }), mobile ? -30 : 22);
      await page.screenshot({ path: info.outputPath(`initiative-${locale}-${width}.png`), scale: 'css' });

      const expectProject = async (title: number, offset: number) => {
        await expect(activeTitle(stage)).toHaveText(`Garden Residence ${title}`);
        await expect.poll(() => playhead(stage)).toBe(offset);
        await expect(stage).not.toHaveAttribute('data-moving');
      };

      const captureMorph = async (trigger: () => Promise<void>, filename: string) => {
        const before = (await stage.locator('[data-slot="next"] .spotlight-image').boundingBox())!;
        const initialPosition = await playhead(stage);
        const capture = await context.newCDPSession(page);
        const observe = stage.evaluate((element, width) => new Promise<{
          expanded: boolean; sweptRight: boolean; compressed: boolean; faded: boolean; revealing: boolean;
        }>(resolve => {
          const frames = { expanded: false, sweptRight: false, compressed: false, faded: false, revealing: false };
          const start = performance.now();
          function sample() {
            if (element.hasAttribute('data-moving')) {
              const photo = element.querySelector('[data-slot="active"] .spotlight-image')!;
              const media = photo.querySelector('.spotlight-image-media')!;
              const previousPhoto = element.querySelector('[data-slot="previous"] .spotlight-image')!;
              const previousContent = element.querySelector('[data-slot="previous"] .spotlight-tray')!;
              const incomingTitle = element.querySelector('[data-slot="active"] [data-spotlight-reveal]')!;
              const photoWidth = photo.getBoundingClientRect().width;
              const style = getComputedStyle(media);
              const matrix = new DOMMatrix(style.transform === 'none' ? undefined : style.transform);
              const titleOpacity = Number(getComputedStyle(incomingTitle).opacity);
              frames.expanded ||= photoWidth > width + 8;
              frames.sweptRight ||= matrix.m41 > 1 && matrix.a > 1 && style.clipPath !== 'none';
              frames.compressed ||= previousPhoto.getBoundingClientRect().width < photoWidth;
              frames.faded ||= Number(getComputedStyle(previousContent).opacity) < 0.5;
              frames.revealing ||= titleOpacity > 0 && titleOpacity < 1;
            }
            if (Object.values(frames).every(Boolean) || performance.now() - start > 2500) resolve(frames);
            else requestAnimationFrame(sample);
          }
          sample();
        }), before.width);
        const screenshot = async () => {
          await stage.evaluate((element, initial) => new Promise<void>(resolve => {
            const start = performance.now();
            function sample() {
              const phase = Number(element.style.getPropertyValue('--spotlight-position')) - initial;
              if (phase > 0.16 || performance.now() - start > 2500) resolve();
              else requestAnimationFrame(sample);
            }
            sample();
          }), initialPosition);
          const { data } = await capture.send('Page.captureScreenshot', { format: 'png' });
          await writeFile(info.outputPath(`${filename}-mid.png`), Buffer.from(data, 'base64'));
        };
        try {
          const [frames] = await Promise.all([observe, screenshot(), trigger()]);
          expect(frames).toEqual({ expanded: true, sweptRight: true, compressed: true, faded: true, revealing: true });
        } finally {
          await capture.detach();
        }
      };

      await captureMorph(() => tapPreview(page, stage, 'next', mobile), 'preview');
      await expectProject(2, 1);
      await expect(dots.nth(0)).toHaveCSS('width', '8px');
      await expect(dots.nth(1)).toHaveCSS('width', '28px');
      await page.screenshot({ path: info.outputPath('preview-settled.png'), scale: 'css' });
      await prev.click();
      await expectProject(1, 0);
      await tapPreview(page, stage, 'previous', mobile);
      await expectProject(4, -1);
      await tapPreview(page, stage, 'next', mobile);
      await expectProject(1, 0);
      await captureMorph(async () => {
        await next.click();
        await next.evaluate(button => {
          if (button instanceof HTMLButtonElement) button.click();
        });
      }, 'arrow');
      await expectProject(2, 1);
      await page.screenshot({ path: info.outputPath('arrow-settled.png'), scale: 'css' });
      await prev.click();
      await expectProject(1, 0);
      await stage.focus();
      await stage.press('ArrowRight');
      await expectProject(2, 1);
      await stage.press('ArrowLeft');
      await expectProject(1, 0);

      await stage.scrollIntoViewIfNeeded();
      const box = (await stage.boundingBox())!;
      const from = box.x + box.width / 2;
      const image = (await stage.locator('[data-slot="active"] .spotlight-image').boundingBox())!;
      const header = (await page.locator('.home-shell > header').boundingBox())!;
      const y = Math.max(image.y + image.height * 0.5, header.y + header.height + 24);
      expect(await stage.evaluate((element, point) => element.contains(document.elementFromPoint(point.x, point.y)), { x: from, y })).toBe(true);
      const travel = mobile ? 115 : 220;
      if (mobile) {
        const touch = await context.newCDPSession(page);
        await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from, y }] });
        for (let step = 1; step <= 8; step++) {
          await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from - travel * step / 8, y }] });
          await page.evaluate(() => new Promise(requestAnimationFrame));
        }
        expect(await playhead(stage)).toBeGreaterThan(0.1);
        await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await touch.detach();
      } else {
        await page.mouse.move(from, y);
        await page.mouse.down();
        await page.mouse.move(from - 28, y, { steps: 3 });
        await page.mouse.up();
        await expectProject(1, 0);
        await page.mouse.move(from, y);
        await page.mouse.down();
        await page.mouse.move(from - travel, y, { steps: 12 });
        expect(await playhead(stage)).toBeGreaterThan(0.1);
        await page.mouse.up();
      }
      await expectProject(2, 1);
      await page.waitForTimeout(1100);
      await expectProject(2, 1);
      await expect(cta).toHaveAttribute('href', /30000000-0000-4000-8000-000000000002$/);
      await cta.click();
      await expect(page).toHaveURL(/\/projects\/30000000-0000-4000-8000-000000000002$/);
      expect(errors).toEqual([]);
    });
  }
}

test('one and two projects stay centered and stop at the ends', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'chromium');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const server = await catalogueServer(context);
  await seedRouting(page, 'anonymous', 'en');
  const stage = page.locator('.spotlight-stage');
  const prev = page.getByRole('button', { name: en.projects.previous });
  const next = page.getByRole('button', { name: en.projects.next });
  for (const count of [1, 2]) {
    server.state.projectCount = count;
    await page.goto('/');
    await expect(stage.locator('article')).toHaveCount(count);
    await expect(activeTitle(stage)).toHaveText('Garden Residence 1');
    await expect(prev).toBeDisabled();
    if (count === 1) await expect(next).toBeDisabled();
  }
  await next.click();
  await expect(activeTitle(stage)).toHaveText('Garden Residence 2');
  expect(await playhead(stage)).toBe(1);
  await expect(next).toBeDisabled();
  await prev.click();
  await expect(activeTitle(stage)).toHaveText('Garden Residence 1');
});

test('looping keeps both neighbors for three projects and reaches projects across catalogue pages', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'chromium');
  const server = await catalogueServer(context);
  server.state.projectCount = 3;
  await seedRouting(page, 'anonymous', 'en');
  await page.goto('/');
  const stage = page.locator('.spotlight-stage');
  const previous = page.getByRole('button', { name: en.projects.previous });
  await previous.click();
  await expect(activeTitle(stage)).toHaveText('Garden Residence 3');
  await expect(stage.locator('[data-slot="previous"] h3')).toHaveText('Garden Residence 2');
  await expect(stage.locator('[data-slot="next"] h3')).toHaveText('Garden Residence 1');
  server.calls.length = 0;
  server.state.projectCount = 103;
  await page.reload();
  await previous.click();
  await expect(activeTitle(stage)).toHaveText('Garden Residence 103');
  expect(server.calls.filter(url => url.pathname === '/api/v1/projects' && url.searchParams.get('projectType') === '1')
    .map(url => url.searchParams.get('pageNumber'))).toEqual(['1', '2']);
});
