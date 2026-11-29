import { test, expect, profileRoute } from './sessionFixtures';
import { catalogueServer } from './catalogueFixtures';
import { seedRouting } from './routingFixtures';
import ar from '../../src/i18n/locales/ar/home.json' with { type: 'json' };
import en from '../../src/i18n/locales/en/home.json' with { type: 'json' };

for (const locale of ['en', 'ar'] as const) {
  for (const width of [1440, 390]) {
    test(`hero film ${locale} at ${width}px`, async ({ page, context }, info) => {
      const mobile = width === 390;
      const strings = locale === 'ar' ? ar : en;
      test.skip(info.project.name !== (mobile ? 'mobile-chromium' : 'chromium'));
      const height = mobile ? 844 : 900;
      await page.setViewportSize({ width, height });
      const errors: string[] = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => {
        // Anonymous-session fixtures deliberately return 401 for profile reads.
        if (message.type() === 'error' && !(profileRoute.test(message.location().url) && message.text().includes('401')))
          errors.push(message.text());
      });
      await catalogueServer(context);
      await seedRouting(page, 'anonymous', locale);
      await page.goto('/');
      const hero = page.locator('.home-hero');
      const film = hero.locator('.hero-film-video');
      const portal = hero.locator('.home-hero-portal');
      const copy = hero.locator('.home-hero-copy');
      const heading = hero.getByRole('heading', { level: 1 });
      const description = hero.locator('.home-hero-description');
      const stage = hero.locator('.home-hero-stage');
      const card = stage.locator('.hero-film-card');
      const backdrop = hero.locator('.home-hero-image');
      const controls = hero.locator('.hero-film-controls');
      await expect(hero.locator('video')).toHaveCount(1);
      await expect(card.locator('video')).toHaveCount(1);
      await expect(backdrop).toHaveAttribute('src', /initiative[^/]*\.jpg/);
      await expect.poll(() => backdrop.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
      await expect(backdrop).toHaveCSS('object-fit', 'cover');
      await expect(controls.locator('p')).toHaveText(strings.hero.filmLabel);
      await expect(hero).toHaveCSS('perspective', '1400px');
      await expect(hero).toHaveCSS('background-color', 'rgb(255, 255, 255)');
      await expect(page.locator('.home-shell')).toHaveCSS('overflow-x', 'clip');
      await expect.poll(() => film.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0.1);
      expect(await film.evaluate((v: HTMLVideoElement) => ({ muted: v.muted, paused: v.paused, loop: v.loop, inline: v.playsInline, error: v.error })))
        .toEqual({ muted: true, paused: false, loop: true, inline: true, error: null });
      await expect(heading).toHaveText(strings.hero.title);
      await expect(heading.locator('.home-hero-line').first()).toHaveCSS('transform', 'none');
      await expect(description).toHaveText(strings.hero.description);
      await expect(description).toHaveCSS('opacity', '1');
      await page.evaluate(() => document.fonts.ready);
      await expect(film).toHaveCSS('object-fit', 'cover');
      await expect(card.locator('..')).toHaveCSS('perspective', '1200px');
      await expect(card).toHaveCSS('transform-style', 'preserve-3d');
      const heroBounds = (await hero.boundingBox())!;
      const cardBounds = (await card.boundingBox())!;
      const stageBounds = (await stage.boundingBox())!;
      const copyBounds = (await copy.boundingBox())!;
      expect(cardBounds.x - stageBounds.x).toBeGreaterThanOrEqual(32);
      expect(cardBounds.y - stageBounds.y).toBeGreaterThanOrEqual(32);
      if (mobile) expect(copyBounds.y + copyBounds.height).toBeLessThan(cardBounds.y);
      else if (locale === 'ar') expect(cardBounds.x + cardBounds.width).toBeLessThan(copyBounds.x);
      else expect(copyBounds.x + copyBounds.width).toBeLessThan(cardBounds.x);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const depth = (selector: string) => hero.locator(selector).evaluate(element => new DOMMatrix(getComputedStyle(element).transform).m43);
      expect(await depth('.hero-film-frame')).toBe(18);
      expect(await depth('.hero-film-controls')).toBe(30);
      const measure = () => card.evaluate(element => {
        const matrix = (target: Element) => new DOMMatrix(getComputedStyle(target).transform);
        const { m41: x, m42: y, m13, m23, m33 } = matrix(element);
        const media = matrix(element.querySelector('.hero-film-media')!);
        const shadow = matrix(element.querySelector('.hero-film-shadow')!);
        const stageRect = element.closest('.home-hero-stage')!.getBoundingClientRect();
        const insideStage = [element, ...element.querySelectorAll('.hero-film-frame, .hero-film-controls')].every(layer => {
          const bounds = layer.getBoundingClientRect();
          return bounds.left >= stageRect.left && bounds.right <= stageRect.right
            && bounds.top >= stageRect.top && bounds.bottom <= stageRect.bottom;
        });
        return {
          x, y, insideStage,
          xAngle: Math.atan2(m23, m33) * 180 / Math.PI,
          yAngle: Math.asin(-m13) * 180 / Math.PI,
          mediaX: media.m41, mediaY: media.m42, shadowX: shadow.m41, shadowY: shadow.m42,
        };
      });
      if (!mobile) {
        for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
          await page.mouse.move(x < 0 ? 2 : width - 2, y < 0 ? heroBounds.y + 2 : height - 2);
          await expect.poll(async () => (await measure()).x * x).toBeGreaterThan(24);
          await expect.poll(async () => (await measure()).y * y).toBeGreaterThan(24);
          const state = await measure();
          expect(Math.abs(state.x)).toBeLessThanOrEqual(25);
          expect(Math.abs(state.y)).toBeLessThanOrEqual(25);
          expect(state.xAngle * y).toBeCloseTo(-6, 0);
          expect(state.yAngle * x).toBeCloseTo(8, 0);
          expect(state.mediaX * x).toBeCloseTo(-6, 0);
          expect(state.mediaY * y).toBeCloseTo(-6, 0);
          expect(state.shadowX * x).toBeLessThan(0);
          expect(state.shadowY * y).toBeLessThan(0);
          expect(state.insideStage).toBe(true);
          expect(await copy.boundingBox()).toEqual(copyBounds);
        }
        await page.mouse.move(width / 2, 10);
        const returning = await measure();
        expect(returning.x).toBeGreaterThan(0);
        await expect.poll(async () => {
          const state = await measure();
          return Math.max(...[state.x, state.y, state.xAngle, state.yAngle, state.mediaX, state.mediaY].map(Math.abs));
        }).toBeLessThan(0.001);
      } else {
        const pointer = { clientX: width * 0.9, clientY: height * 0.4 };
        const rest = await measure();
        await hero.dispatchEvent('pointermove', { ...pointer, pointerType: 'touch' });
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        expect(await measure()).toEqual(rest);
        await hero.dispatchEvent('pointermove', { ...pointer, pointerType: 'mouse' });
        await expect.poll(async () => (await measure()).x).toBeCloseTo(20, 1);
        await hero.dispatchEvent('pointerleave', { pointerType: 'mouse' });
        await expect.poll(measure).toEqual(rest);
      }
      await page.screenshot({ path: info.outputPath(`hero-${locale}-${width}.png`), animations: 'disabled' });
      const buttons = controls.getByRole('button');
      await buttons.nth(1).click();
      await expect.poll(() => film.evaluate((v: HTMLVideoElement) => v.muted)).toBe(false);
      await buttons.nth(1).click();
      await buttons.first().click();
      await expect.poll(() => film.evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
      await buttons.first().click();
      await expect.poll(() => film.evaluate((v: HTMLVideoElement) => v.paused)).toBe(false);
      if (!mobile) {
        await controls.getByRole('button', { name: strings.hero.expand }).click();
        await expect(film).toHaveJSProperty('controls', true);
        await expect(hero.locator('video')).toHaveCount(1);
        expect(await film.evaluate(element => document.fullscreenElement === element)).toBe(true);
        await page.evaluate(() => document.exitFullscreen());
        await expect(film).toHaveJSProperty('controls', false);
      }
      if (!mobile) await page.mouse.move(width / 2, 10);
      await page.evaluate(y => scrollTo({ top: y, behavior: 'instant' }), heroBounds.y + heroBounds.height / 2);
      const portalScale = () => portal.evaluate(element => new DOMMatrix(getComputedStyle(element).transform).m11);
      await expect.poll(portalScale).toBeCloseTo(0.96, 2);
      await expect.poll(() => copy.evaluate(element => Number(getComputedStyle(element).opacity))).toBeCloseTo(0.675, 2);
      await page.screenshot({ path: info.outputPath(`hero-portal-${locale}-${width}.png`), animations: 'disabled' });
      await page.evaluate(y => scrollTo({ top: y, behavior: 'instant' }), Math.ceil(heroBounds.y + heroBounds.height));
      await expect.poll(portalScale).toBeCloseTo(0.92, 3);
      await expect(portal).toHaveCSS('border-radius', '24px');
      await expect.poll(() => portal.evaluate(element => {
        const { m22, m23 } = new DOMMatrix(getComputedStyle(element).transform);
        return Math.atan2(m23, m22) * 180 / Math.PI;
      })).toBeCloseTo(4, 2);
      await expect(page.locator('#initiatives h2')).toBeInViewport();
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      await expect.poll(portalScale).toBeCloseTo(1, 2);
      await hero.locator('.home-hero-scroll').click();
      await expect(page).toHaveURL(/#initiatives$/);
      await expect(page.locator('#initiatives h2')).toBeInViewport();
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      await expect(copy).toHaveCSS('opacity', '1');
      await expect(heading).toBeInViewport();
      await expect(description).toBeInViewport();
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await expect(portal).toHaveCSS('transform', 'none');
      await expect(copy).toHaveCSS('opacity', '1');
      await expect(film).toHaveJSProperty('paused', true);
      expect(errors).toEqual([]);
    });
  }
}
