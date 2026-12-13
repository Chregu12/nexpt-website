import { test, expect } from '@playwright/test';

const overrides = {
  generated: '2026-12-13T00:00:00.000Z',
  pages: {
    '/work/hr/': {
      title: 'Override: HR-Titel',
      description: 'Override-Beschreibung für die HR-Seite.',
      canonical: 'https://nexpt.ch/work/hr/?override=1',
      noindex: true,
      ogTitle: 'Override OG',
      twitterImage: 'https://nexpt.ch/assets/override.png',
    },
  },
  media: { '/assets/christian-heusser.webp': { alt: 'Override-Alt für Christian', title: 'Override-Titel' } },
};

test('Laufzeit-Überschreibung setzt Titel, Meta, Canonical, robots und Alt-Texte', async ({ page }) => {
  await page.route('**/seo-public/overrides.json', (route) => route.fulfill({ json: overrides }));
  await page.goto('/work/hr/');
  await expect(page).toHaveTitle('Override: HR-Titel');
  await expect(page.locator('meta[name=description]')).toHaveAttribute('content', overrides.pages['/work/hr/'].description);
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', overrides.pages['/work/hr/'].canonical);
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /^noindex,/);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', 'Override OG');
  await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', 'https://nexpt.ch/assets/override.png');
  // nicht überschriebene Felder bleiben, JSON-LD bleibt unverändert
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute('content', /\S.{30}/);
  expect(await page.locator('script[type="application/ld+json"]').count()).toBeGreaterThan(0);
  const img = page.locator('img[src="/assets/christian-heusser.webp"]').first();
  await expect(img).toHaveAttribute('alt', 'Override-Alt für Christian');
  await expect(img).toHaveAttribute('title', 'Override-Titel');
});

test('Ohne Override-Datei und bei Fehlern bleibt alles wie ausgeliefert', async ({ page }) => {
  const before = await (await page.request.get('/work/hr/')).text();
  const originalTitle = /<title>([^<]*)<\/title>/.exec(before)?.[1];
  await page.route('**/seo-public/overrides.json', (route) => route.fulfill({ status: 500, body: 'kaputt' }));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/work/hr/');
  await expect(page.locator('main h1')).toBeVisible();
  await expect(page).toHaveTitle(originalTitle!.replace(/&amp;/g, '&'));
  expect(errors).toEqual([]);
});

test('Overrides gelten auch nach einem Seitenwechsel ohne Neuladen', async ({ page }) => {
  await page.route('**/seo-public/overrides.json', (route) =>
    route.fulfill({ json: { pages: { '/work/faq/': { title: 'Override: FAQ' } } } }),
  );
  await page.goto('/home/');
  await expect(page).not.toHaveTitle('Override: FAQ');
  await page.locator('a[href="/work/faq/"], a[href="/work/faq"]').first().click();
  await expect(page).toHaveURL(/\/work\/faq\/?$/);
  await expect(page).toHaveTitle('Override: FAQ');
});
