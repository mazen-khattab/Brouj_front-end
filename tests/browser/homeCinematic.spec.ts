import type { Locator } from '@playwright/test';
import { catalogueServer } from './catalogueFixtures';
import { seedRouting } from './routingFixtures';
import { expect, profileRoute, test } from './sessionFixtures';
import { legalBooklet } from '../../src/data/legalBooklet';
import homeAr from '../../src/i18n/locales/ar/home.json' with { type: 'json' };
import homeEn from '../../src/i18n/locales/en/home.json' with { type: 'json' };

async function align(section: Locator, inset: number) {
  await section.evaluate((element, top) => window.scrollTo({
    top: scrollY + element.getBoundingClientRect().top - top,
    behavior: 'instant',
  }), inset);
}

function rotation(sheet: Locator) {
  return sheet.evaluate(element => {
    const transform = new DOMMatrix(getComputedStyle(element).transform);
    return Math.atan2(-transform.m13, transform.m11) * 180 / Math.PI;
  });
}

function coverPose(object: Locator) {
  return object.evaluate(element => {
    const { m11, m12, m13, m23, m33 } = new DOMMatrix(getComputedStyle(element).transform);
    const degrees = (radians: number) => Math.round(radians * 180 / Math.PI) || 0;
    const scale = Math.hypot(m11, m12, m13);
    return {
      x: degrees(Math.atan2(m23 / scale, m33)),
      y: degrees(Math.atan2(-m13, Math.hypot(m11, m12))),
      z: degrees(Math.atan2(m12, m11)),
      scale: Number(scale.toFixed(2)),
    };
  });
}

const dwell = 0.65;
const turn = 0.35;
const chapterCount = legalBooklet.chapters.length;
const bookletDuration = chapterCount + dwell;

function bookletPinRange(pinned: Locator) {
  return pinned.evaluate((element: HTMLElement) => {
    const spacer = element.parentElement!;
    const header = document.querySelector<HTMLElement>('.home-shell > header')!.offsetHeight;
    const inset = element.closest('[data-booklet-pinned]') ? header : Math.round((innerHeight + header - element.offsetHeight) / 2);
    return {
      start: spacer.getBoundingClientRect().top + scrollY - inset,
      distance: spacer.offsetHeight - element.offsetHeight,
    };
  });
}

for (const locale of ['ar', 'en'] as const) {
  for (const width of [1440, 390]) {
    test(`cinematic Home in ${locale} at ${width}px`, async ({ page, context }, info) => {
      const mobile = width === 390;
      test.skip(info.project.name !== (mobile ? 'mobile-chromium' : 'chromium'));
      test.setTimeout(75_000);
      const copy = locale === 'ar' ? homeAr : homeEn;
      const errors: string[] = [];
      const termsRequests: string[] = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => {
        const anonymousProfile = /401/.test(message.text()) && profileRoute.test(message.location().url);
        if ((message.type() === 'error' && !anonymousProfile) || /INVALID_OPERATION|WebGL.*(?:error|warning)/i.test(message.text())) {
          errors.push(message.text());
        }
      });
      page.on('request', request => {
        if (new URL(request.url()).pathname.startsWith('/api/v1/terms-and-conditions')) termsRequests.push(request.url());
      });
      await page.setViewportSize({ width, height: mobile ? 844 : 900 });
      const server = await catalogueServer(context);
      server.state.regularProjectCount = 4;
      await seedRouting(page, 'anonymous', locale);
      await page.goto('/');

      const hero = page.locator('.home-hero');
      const projects = page.locator('#initiatives');
      const booklet = page.locator('#booklet');
      await expect(hero.getByRole('heading', { level: 1 })).toHaveText(copy.hero.title);
      await expect(projects.getByRole('article')).toHaveCount(3);
      await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
      await expect.poll(() => hero.locator('video').first().evaluate(video => video instanceof HTMLVideoElement && !video.paused && video.currentTime > 0)).toBe(true);
      await page.evaluate(() => document.fonts.ready);
      await expect(page.locator('.home-page canvas, .home-companion, .home-model-toggle')).toHaveCount(0);
      await expect(hero.getByRole('link', { name: copy.hero.explore })).toBeVisible();
      await expect(hero.locator('.home-hero-stage .hero-film-video')).toBeVisible();
      await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
      await page.screenshot({ path: info.outputPath('01-hero.png'), scale: 'css' });

      await align(projects, mobile ? 35 : 95);
      await expect(projects.locator('.spotlight-stage')).toHaveCSS('overflow-x', 'clip');
      await expect(projects.locator('[data-slot="active"] h3')).toHaveText('Garden Residence 1');
      await expect(projects.locator('[data-slot="active"] .spotlight-image')).toBeVisible();
      await page.screenshot({ path: info.outputPath('02-initiative-projects.png'), scale: 'css' });

      await expect(booklet.getByRole('heading', { level: 2 })).toHaveText(legalBooklet.title[locale]);
      await expect(booklet.locator('.booklet-cover-content bdi')).toHaveText(legalBooklet.documentCode);
      const pinned = booklet.locator('.pin-spacer > .booklet-runway');
      await expect(booklet).toHaveAttribute('data-scroll-linked', 'true');
      await expect(pinned).toBeAttached();
      const sheets = booklet.locator('.booklet-sheet');
      const tilt = booklet.locator('.booklet-tilt');
      const stage = booklet.locator('.booklet-stage');
      const indexBar = booklet.locator('.booklet-index');
      const status = booklet.getByRole('status');
      const { start, distance } = await bookletPinRange(pinned);
      const scrollPosition = (time: number) => start + distance * time / bookletDuration;
      const scrollAt = (time: number) => page.evaluate(top => window.scrollTo({ top, behavior: 'instant' }), scrollPosition(time));
      const checkpoint = async (name: string) => {
        const path = info.outputPath(`booklet-${name}.png`);
        await page.screenshot({ path, scale: 'css' });
        await info.attach(name, { path, contentType: 'image/png' });
      };
      const chapterButton = (index: number) => {
        const chapter = legalBooklet.chapters[index - 1]!;
        return booklet.getByRole('button', { name: `${chapter.index} ${chapter.title[locale]}` });
      };
      const expectChapter = async (index: number) => {
        await expect(booklet).toHaveAttribute('data-page', String(index));
        const chapter = legalBooklet.chapters[index - 1];
        if (!chapter) {
          await expect(status).toHaveText(legalBooklet.edition[locale]);
          await expect(booklet.locator('.booklet-index [aria-pressed=true]')).toHaveCount(0);
          return;
        }
        await expect(status).toHaveText(new RegExp(`^${chapter.index}\\s*— ${chapter.title[locale]}$`));
        await expect(chapterButton(index)).toHaveAttribute('aria-pressed', 'true');
        await expect(booklet.getByRole('heading', { name: chapter.title[locale] })).toBeVisible();
      };
      const expectSettledChapter = async (index: number) => {
        await expectChapter(index);
        await expect(page.locator('html')).not.toHaveClass(/\blenis-smooth\b/);
        await expect.poll(() => rotation(sheets.nth(index))).toBeCloseTo(0, 0);
        await expect(sheets.nth(index).locator('.booklet-front .booklet-paper')).toHaveCSS('opacity', '1');
        if (mobile) await expect.poll(() => sheets.nth(index).evaluate(leaf => new DOMMatrix(getComputedStyle(leaf).transform).m43 || 0)).toBe(0);
        if (index > 0) {
          await expect(sheets.nth(index).locator('.booklet-ink')).toHaveCSS('opacity', '1');
          await expect.poll(async () => Math.abs(await rotation(sheets.nth(index - 1)))).toBeCloseTo(mobile ? 110 : 180, 0);
        }
      };

      expect(distance / bookletDuration).toBeGreaterThan(mobile ? 500 : 700);
      const sign = locale === 'ar' ? 1 : -1;
      const tilted = { x: mobile ? 7 : 10, y: sign * (mobile ? 12 : 18), z: -sign * (mobile ? 6 : 8), scale: 0.93 };
      await expect.poll(() => coverPose(tilt)).toEqual(tilted);
      await scrollAt(-0.02);
      await expect(pinned).not.toHaveCSS('position', 'fixed');
      await expectSettledChapter(0);
      await expect.poll(() => coverPose(tilt)).toEqual(tilted);
      const cover = (await booklet.locator('.booklet-cover-content').boundingBox())!;
      expect(cover.x).toBeGreaterThan(0);
      expect(cover.x + cover.width).toBeLessThan(width);
      await checkpoint('00-tilted-cover');
      await scrollAt(0.25);
      await expect(pinned).toHaveCSS('position', 'fixed');
      await expect.poll(async () => Math.abs((await coverPose(tilt)).z)).toBeGreaterThan(1);
      await expect.poll(async () => Math.abs((await coverPose(tilt)).z)).toBeLessThan(Math.abs(tilted.z));
      await scrollAt(dwell);
      await expectSettledChapter(0);
      await expect.poll(() => coverPose(tilt)).toEqual({ x: 0, y: 0, z: 0, scale: 1 });
      await checkpoint('00-straight-cover');
      await expect(stage).toHaveCSS('perspective', '1800px');
      await expect(page.locator('.home-shell')).toHaveCSS('overflow-x', 'clip');
      expect(await stage.evaluate(element => {
        for (let container: Element | null = element; container; container = container.parentElement) {
          if (getComputedStyle(container).overflowX === 'hidden') return false;
        }
        return true;
      })).toBe(true);
      const depths = await sheets.evaluateAll(elements => elements.map(element => new DOMMatrix(getComputedStyle(element).transform).m43));
      expect(new Set(depths).size).toBe(chapterCount + 1);
      if (mobile) expect(Math.max(...depths)).toBe(0);
      else expect(Math.min(...depths)).toBeGreaterThan(0);
      await expect(sheets.first()).toHaveCSS('transition-duration', '0s');
      await expect(sheets.first().locator('.booklet-front')).toHaveCSS('backface-visibility', 'hidden');
      const indexTop = (await indexBar.boundingBox())!.y;
      if (mobile) {
        const { y, height } = (await pinned.boundingBox())!;
        const header = (await page.locator('.home-shell > header').boundingBox())!;
        expect(Math.abs(y - header.y - header.height)).toBeLessThan(1);
        expect(Math.abs(y + height - 844)).toBeLessThan(2);
        for (const control of [booklet.locator('.booklet-intro'), indexBar, booklet.locator('.booklet-nav'), booklet.getByRole('link', { name: copy.terms.read })]) {
          const bounds = (await control.boundingBox())!;
          expect(bounds.y).toBeGreaterThan(y);
          expect(bounds.y + bounds.height).toBeLessThan(844);
        }
        await expect(booklet.locator('.booklet-stack span')).toHaveCount(4);
        await expect(booklet.locator('.booklet-binding')).toBeVisible();
        expect(await sheets.first().evaluate(sheet => {
          const origin = parseFloat(getComputedStyle(sheet).transformOrigin);
          return sheet.closest('[dir=rtl]') ? Math.abs(origin - sheet.clientWidth) < 1 : origin === 0;
        })).toBe(true);
      }

      for (let index = 1; index <= chapterCount; index += 1) {
        await scrollAt(index + 0.06);
        await expectSettledChapter(index);
        await scrollAt(index + dwell - 0.045);
        await expectSettledChapter(index);
        if (mobile) expect((await indexBar.boundingBox())!.y).toBeCloseTo(indexTop, 0);
        const front = sheets.nth(index).locator('.booklet-front .booklet-paper');
        if (mobile) {
          const paper = (await front.boundingBox())!;
          const frame = (await stage.boundingBox())!;
          expect(paper.y).toBeGreaterThan(frame.y + 6);
          expect(paper.y + paper.height).toBeLessThan(frame.y + frame.height - 6);
        }
        expect(await front.evaluate(paper => {
          const bounds = paper.getBoundingClientRect();
          return [...paper.querySelectorAll('h3, h4, p')].every(node => {
            const text = node.getBoundingClientRect();
            return text.top > bounds.top && text.bottom < bounds.bottom && text.left > bounds.left && text.right < bounds.right;
          });
        })).toBe(true);
        await expect(front).toHaveCSS('text-align', 'start');
        await checkpoint(`0${index}-chapter`);

        if (index !== 1 && index !== 2) continue;
        const sheet = sheets.nth(index);
        const incoming = sheets.nth(index + 1);
        if (mobile) {
          await scrollAt(index + dwell + turn * 0.50);
          await expect.poll(async () => Math.abs(await rotation(sheet))).toBeGreaterThan(48);
          await expect(incoming).toHaveCSS('visibility', 'visible');
          await expect(incoming.locator('.booklet-ink')).toHaveCSS('opacity', '0');
          await expect(incoming.locator('.booklet-underprint')).toHaveCSS('opacity', '1');
          await expect(incoming.locator('.booklet-underprint')).toHaveText(legalBooklet.chapters[index]!.index);
          await checkpoint(`0${index}-to-0${index + 1}-mid-turn`);
        }
        await scrollAt(index + dwell + turn * (mobile ? 0.64 : 0.47));
        await expect.poll(async () => Math.abs(await rotation(sheet))).toBeGreaterThan(70);
        await expect.poll(async () => Math.abs(await rotation(sheet))).toBeLessThan(90);
        await expectChapter(index);
        await expect(incoming).toHaveCSS('visibility', 'visible');
        await expect.poll(() => rotation(incoming)).toBeCloseTo(0, 0);
        if (mobile) {
          await expect.poll(async () => Number(await front.evaluate(el => getComputedStyle(el).opacity))).toBeLessThan(0.98);
          await expect.poll(async () => Number(await incoming.locator('.booklet-front .booklet-paper').evaluate(el => getComputedStyle(el).opacity))).toBeGreaterThan(0.98);
          const ink = incoming.locator('.booklet-ink');
          await expect.poll(async () => Number(await ink.evaluate(el => getComputedStyle(el).opacity))).toBeGreaterThan(0.8);
          const textBounds = (await ink.boundingBox())!;
          const turningBounds = (await front.boundingBox())!;
          if (locale === 'ar') expect(turningBounds.x).toBeGreaterThan(textBounds.x + textBounds.width);
          else expect(turningBounds.x + turningBounds.width).toBeLessThan(textBounds.x);
        } else {
          await expect(sheet).toHaveCSS('z-index', String(2 * (chapterCount + 1) - index));
          expect(await sheet.evaluate(element => {
            const depth = (leaf: Element) => new DOMMatrix(getComputedStyle(leaf).transform).m43;
            return [...element.parentElement!.querySelectorAll('.booklet-sheet')]
              .every(leaf => leaf === element || depth(leaf) < depth(element));
          })).toBe(true);
        }
        await checkpoint(`0${index}-to-0${index + 1}-approach`);
        await scrollAt(index + dwell + turn * (mobile ? 0.73 : 0.53));
        await expect.poll(async () => Math.abs(await rotation(sheet))).toBeGreaterThan(91);
        await expect.poll(async () => Math.abs(await rotation(sheet))).toBeLessThan(110);
        await expectChapter(index + 1);
        if (!mobile) await expect(sheet).toHaveCSS('z-index', String(index + 1));
        await checkpoint(`0${index}-to-0${index + 1}-edge`);
      }

      await scrollAt(bookletDuration + 0.12);
      await expect(pinned).not.toHaveCSS('position', 'fixed');
      await expectSettledChapter(chapterCount);
      await checkpoint('05-exit');

      const deck = page.locator('#about .leadership-deck');
      await expect(deck).toHaveAttribute('data-stacking', 'true');
      await deck.evaluate((element) => {
        const card = element.querySelector('.leadership-deck-card--legal')!;
        const marker = card.previousElementSibling!;
        window.scrollTo({ top: scrollY + marker.getBoundingClientRect().top - parseFloat(getComputedStyle(card).top) + 24, behavior: 'instant' });
      });
      await expect.poll(() => deck.locator('.leadership-card-bar').evaluateAll(bars => bars.every((bar) => {
        const box = bar.getBoundingClientRect();
        const point = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        return point && bar.contains(point);
      }))).toBe(true);
      await expectChapter(chapterCount);
      await checkpoint('06-leadership');

      await scrollAt(chapterCount + dwell / 2);
      await expectSettledChapter(chapterCount);
      for (let index = chapterCount - 1; index >= 0; index -= 1) {
        if (index === 1) {
          const leaf = sheets.nth(index);
          await scrollAt(index + dwell + turn * 0.47);
          await expect.poll(async () => Math.abs(await rotation(leaf))).toBeLessThan(89);
          if (!mobile) await expect(leaf).toHaveCSS('z-index', String(2 * (chapterCount + 1) - index));
          await expectChapter(index);
        }
        await scrollAt(index + dwell / 2);
        await expectSettledChapter(index);
      }
      await scrollAt(-0.15);
      await expect(pinned).not.toHaveCSS('position', 'fixed');
      await expectSettledChapter(0);
      await expect.poll(() => coverPose(tilt)).toEqual(tilted);
      await scrollAt(-0.02);
      await expect(pinned).not.toHaveCSS('position', 'fixed');
      await checkpoint('07-reverse-cover');
      for (const index of [1, 3, 2, 4]) {
        await chapterButton(index).click();
        await expectSettledChapter(index);
        expect(await page.evaluate(() => scrollY)).toBeCloseTo(scrollPosition(index + dwell / 2), -1);
      }
      await booklet.getByRole('button', { name: copy.terms.previous }).click();
      await expectSettledChapter(3);
      await booklet.locator('.booklet-front[aria-hidden="false"]').click();
      await expectSettledChapter(4);
      await chapterButton(1).click();
      await expectSettledChapter(1);
      await booklet.getByRole('button', { name: copy.terms.previous }).click();
      await expectSettledChapter(0);
      await expect.poll(() => coverPose(tilt)).toEqual(tilted);
      await booklet.getByRole('button', { name: copy.terms.open }).click();
      await expectSettledChapter(1);

      await expect(page.locator('.cinema-stage .cinema-panel')).toHaveCount(2);
      await page.locator('.cinema-chapters button').last().click();
      await expect(page.locator('.cinema-stage .cinema-panel').last()).toHaveAttribute('data-active', 'true');
      await expect(page.locator('.cinema-stage')).toHaveCSS('clip-path', 'inset(0%)');

      const works = page.locator('#regular-projects');
      await align(works.getByRole('heading', { level: 2 }), 160);
      await expect(works.locator('.home-project-image img').first()).toHaveCSS('clip-path', 'inset(0px)');
      await page.screenshot({ path: info.outputPath('06-works.png'), scale: 'css' });
      const contact = page.locator('#contact');
      await align(contact.getByRole('heading', { level: 2 }), 130);
      await expect(contact.locator('[data-contact-form]').last()).toHaveCSS('opacity', '1');
      await page.screenshot({ path: info.outputPath('07-contact.png'), scale: 'css' });
      await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
      await expect(page.locator('.home-footer')).toBeInViewport();
      expect(termsRequests).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

      await booklet.getByRole('link', { name: copy.terms.read }).click();
      await expect(page).toHaveURL(/\/terms$/);
      await expect.poll(() => termsRequests.length).toBeGreaterThan(0);
      expect(errors).toEqual([]);
    });
  }
}

test('a tablet swipe turns the booklet in both directions', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'mobile-chromium');
  await page.setViewportSize({ width: 820, height: 1180 });
  await catalogueServer(context);
  await seedRouting(page, 'anonymous', 'en');
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);

  const booklet = page.locator('#booklet');
  const reader = booklet.locator('.pin-spacer > .booklet-runway');
  await expect(reader).toBeAttached();
  const { start, distance } = await bookletPinRange(reader);
  const coverPosition = start + distance * 0.10;
  await page.evaluate(top => window.scrollTo({ top, behavior: 'instant' }), coverPosition);
  await expect(reader).toHaveCSS('position', 'fixed');
  const swipes = await context.newCDPSession(page);
  const swipe = async (from: number, to: number) => {
    await swipes.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 410, y: from }] });
    for (let step = 1; step <= 12; step += 1) {
      const y = from + (to - from) * step / 12;
      await swipes.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 410, y }] });
      await page.evaluate(() => new Promise(requestAnimationFrame));
    }
    // Hold at the end of the gesture long enough to stop the release adding inertia.
    await page.waitForTimeout(120);
    await swipes.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };

  const travel = Math.round(distance * 0.18);
  await swipe(810, 810 - travel);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(coverPosition + travel - 50);
  await expect(booklet).toHaveAttribute('data-page', '1');
  await expect(booklet.getByRole('heading', { name: legalBooklet.chapters[0]!.title.en })).toBeInViewport();
  const cover = booklet.locator('.booklet-hardcover');
  await expect.poll(() => rotation(cover)).toBeCloseTo(-110, 0);
  await swipe(425, 425 + travel);
  await expect(booklet).toHaveAttribute('data-page', '0');
  await expect.poll(() => rotation(cover)).toBeCloseTo(0, 0);
  await swipes.detach();
});

test('the booklet turns while scrolling in a short landscape viewport', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'mobile-chromium');
  await page.setViewportSize({ width: 844, height: 390 });
  await catalogueServer(context);
  await seedRouting(page, 'anonymous', 'en');
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);

  const booklet = page.locator('#booklet');
  const reader = booklet.locator('.booklet-reader');
  await expect(booklet).toHaveAttribute('data-scroll-linked', 'true');
  await expect(booklet.locator('.pin-spacer')).toHaveCount(0);
  const range = await reader.evaluate(element => {
    const header = document.querySelector('.home-shell > header')!.getBoundingClientRect().height;
    const from = Math.round(innerHeight * 0.82);
    return { from, distance: from - (innerHeight + header - element.getBoundingClientRect().height) / 2 };
  });
  await align(reader, range.from - range.distance * 0.27);
  await expect(booklet).toHaveAttribute('data-page', '1');
  await align(reader, range.from - range.distance * 0.92);
  await expect(booklet).toHaveAttribute('data-page', '4');
  await expect(booklet.getByRole('heading', { name: legalBooklet.chapters[3]!.title.en })).toBeInViewport();
});

test('Home booklet and forms support reduced motion', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'chromium');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await catalogueServer(context);
  await seedRouting(page, 'anonymous', 'en');
  await page.goto('/');
  const booklet = page.locator('#booklet');
  await expect(booklet.locator('.pin-spacer')).toHaveCount(0);
  await expect(booklet).not.toHaveAttribute('data-scroll-linked', 'true');
  await expect(page.locator('.hero-film-video')).toHaveJSProperty('paused', true);
  await booklet.getByRole('button', { name: homeEn.terms.open }).click();
  await expect(booklet.getByRole('heading', { name: legalBooklet.chapters[0]!.title.en })).toBeVisible();
  await expect(page.locator('[data-contact-form]').first()).toHaveCSS('opacity', '1');
});
