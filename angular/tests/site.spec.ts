import { test, expect, type Locator } from '@playwright/test';

const routes = [
  'home',
  'work/hr',
  'work/outline',
  'work/integration',
  'work/funktionen',
  'work/einsatzbereiche',
  'work/faq',
  'work/wer-wir-sind',
  'work/kontakt',
  'work/kontakt/danke',
  'work/arbeitsweise',
  'work/entwicklung',
];

function activeStep(art: Locator) {
  return art.evaluate((el: HTMLObjectElement) => el.contentDocument?.querySelector('.aktiv')?.id);
}

test('Jede Seite liefert ihren Inhalt und die kanonische URL bereits ohne JavaScript', async ({
  browser,
}) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    baseURL: 'http://127.0.0.1:4271',
  });
  const page = await context.newPage();
  for (const route of routes) {
    expect((await page.goto('/' + route + '/'))?.status()).toBe(200);
    await expect(page.locator('main h1')).toBeVisible();
    await expect(page.locator('main h1')).toHaveCount(1);
    await expect(page.locator('meta[name=description]')).toHaveAttribute('content', /\S.{30}/);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      /^https:\/\/nexpt\.ch\//,
    );
    expect(
      await page
        .locator('script[type="application/ld+json"]')
        .evaluateAll((nodes) =>
          nodes.every((node) => Boolean(JSON.parse(node.textContent || '{}')['@context'])),
        ),
    ).toBe(true);
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
      'href',
      'https://nexpt.ch/' + route + (route === 'home' ? '' : '/'),
    );
    await expect(page.locator('meta[name=robots]')).toHaveAttribute(
      'content',
      route.endsWith('danke') ? /^noindex/ : /^index/,
    );
  }
  await context.close();
});

test('Produktansichten, Dialog und Suche funktionieren auch nach einem Seitenwechsel', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/home/');
  const workflowTab = page.locator('#wf-tab-it');
  await workflowTab.click();
  await expect(workflowTab).toHaveAttribute('aria-selected', 'true');
  await page.locator('[data-benefit-open]').first().click();
  await expect(page.locator('dialog[open]')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('.site-search-open').click();
  const search = page.locator('#site-search');
  await search.locator('input').fill('UOMF KI');
  await search
    .locator('a')
    .filter({ hasText: /UOMF-Architektur für Projekt und Betrieb/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/work\/arbeitsweise\/?$/);
  await expect(search).not.toBeVisible();
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
    'href',
    'https://nexpt.ch/work/arbeitsweise/',
  );
  await page.goBack();
  await workflowTab.click();
  await expect(workflowTab).toHaveAttribute('aria-selected', 'true');
  expect(errors).toEqual([]);
});

test('Mobiles Menü hält die Position und gibt beim Schliessen den Fokus zurück', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/work/hr/');
  const toggle = page.locator('.mobile-nav-toggle');
  const before = await toggle.boundingBox();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.page-content')).toHaveAttribute('inert', '');
  expect(await toggle.boundingBox()).toEqual(before);
  expect(
    await page
      .locator('#main-navigation')
      .evaluate((el) => getComputedStyle(el).transitionDuration),
  ).toBe('0s');
  await page.keyboard.press('Escape');
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
});

test('Fehlende Kontakt-API sperrt den Versand', async ({ page }) => {
  await page.route('**/api/contact/**', (route) => route.fulfill({ status: 503 }));
  await page.goto('/work/kontakt/');
  await expect(page.locator('#contact-availability')).toContainText(/nicht|später/i);
  await expect(page.locator('#contact-form button[type=submit]')).toBeDisabled();
});

test('Messung und menschlicher Entscheid bleiben im Beispiel getrennte Schritte', async ({
  page,
}) => {
  await page.goto('/work/entwicklung/');
  await page.getByText('Betreiben und ablösen', { exact: true }).last().click();
  await page.getByRole('radio', { name: '450 ms' }).check();
  await expect(page.getByText('Euer Entscheid im Beispiel')).toHaveCount(0);
  await page.getByRole('button', { name: 'Rollout stoppen und prüfen' }).click();
  await expect(
    page.locator('.entwicklung-outcome').getByText(/Die nächste Gruppe bleibt gesperrt/),
  ).toBeVisible();
  await page.getByRole('radio', { name: '1100 ms' }).check();
  await expect(page.getByText('Euer Entscheid im Beispiel')).toHaveCount(0);
  await page.getByRole('button', { name: 'Filter zurückrollen bestätigen' }).click();
  await expect(
    page.locator('.entwicklung-outcome').getByText(/Der Betrieb schaltet den Feature-Schalter aus/),
  ).toBeVisible();
});

test('Playbook: Kapitel, Bilder und druckbare Ausgabe sind lokal erreichbar', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/work/arbeitsweise/');
  await expect(
    page.getByRole('table', { name: 'Sechs Phasen im Vergleich' }).locator('tbody tr'),
  ).toHaveCount(6);
  const profiles = page.getByRole('table', { name: 'Dieselbe Arbeitskarte in zwei Fachsprachen' });
  await expect(profiles.getByRole('rowheader')).toHaveText([
    'Eingang',
    'Zuständig',
    'Tätigkeit',
    'Ergebnis',
    'Hinweis auf der Karte',
  ]);
  await expect(profiles.getByRole('row', { name: /Ergebnis/ })).toContainText(
    'Ausgefülltes MWST-Formular',
  );
  await expect(page.locator('.phase h2')).toHaveCount(6);
  await expect(page.locator('#praxisbericht')).toContainText('sechswöchigen Pilot');
  const diagrams = page.locator('figure.diagram .diagram-image');
  await expect(diagrams).toHaveCount(4);
  for (const image of await diagrams.all()) {
    await expect(image).toBeVisible();
    await image.scrollIntoViewIfNeeded();
    expect(
      await image.evaluate(async (el: HTMLImageElement) => {
        await el.decode();
        return el.naturalWidth;
      }),
    ).toBeGreaterThan(0);
    const src = await image.getAttribute('src');
    const svg = await page.request.get(src!);
    expect(await svg.text()).not.toMatch(/<image\b|data:image/i);
  }
  const template = await page.request.get('/playbook/vorlagen/auftrag.md');
  expect(await template.text()).toContain('## KI-Auftrag und Entscheid');
  const contents = page.getByRole('navigation', { name: 'Kapitel im Playbook' });
  await contents.locator('a[href$="#betrieb-uebernehmen"]').click();
  await expect(page).toHaveURL(/#betrieb-uebernehmen$/);
  const chapter = page.locator('#betrieb-uebernehmen');
  await expect(chapter.getByRole('heading', { level: 2 })).toBeInViewport();
  expect(
    await page.locator('app-guide-cover img').evaluate(async (image: HTMLImageElement) => {
      await image.decode();
      return image.naturalWidth;
    }),
  ).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const pdf = page.getByRole('link', { name: 'PDF herunterladen', exact: true });
  const download = page.waitForEvent('download');
  await pdf.click();
  expect((await download).suggestedFilename()).toBe('uomf-playbook.pdf');
  const response = await page.request.get('/playbook/uomf-playbook.pdf');
  expect(response.ok()).toBe(true);
  expect((await response.body()).subarray(0, 5).toString()).toBe('%PDF-');
});

test('Rundgänge zeigen denselben Schritt im Desktopdiagramm und in der Mobilansicht', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/work/arbeitsweise/');
  for (const [diagram, count] of [
    ['architektur', 5],
    ['kreislauf', 5],
    ['entscheid', 4],
    ['fachsprache', 4],
  ] as const) {
    const player = page.locator(`app-diagram-player[diagram="${diagram}"]`);
    const art = player.locator('.diagram-image');
    const src = `/playbook/grafiken/${diagram}.svg`;
    const start = player.getByRole('button', { name: 'Schritte ansehen' });
    await expect(art).toHaveAttribute('src', src);
    await expect(art).toBeVisible();
    await expect(player.getByRole('link', { name: 'Vergrössern' })).toHaveAttribute('href', src);
    await start.focus();
    await page.keyboard.press('Enter');
    for (let n = 1; n <= count; n++) {
      const enlarge = player.getByRole('link', { name: 'Vergrössern' });
      await expect(enlarge).toHaveAttribute('href', `${src}#schritt-${n}`);
      await expect(art).toHaveAttribute('data', src);
      await expect.poll(() => activeStep(art)).toBe(`schritt-${n}`);
      await expect(player.locator('[aria-current="step"]')).toBeVisible();
      if (n === 2) {
        await player.getByRole('button', { name: 'Zurück' }).click();
        await expect(enlarge).toHaveAttribute('href', `${src}#schritt-1`);
        await player.getByRole('button', { name: 'Weiter' }).click();
      }
      if (n === count) {
        await page.setViewportSize({ width: 320, height: 760 });
        await expect(art).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        );
      }
      await player
        .getByRole('button', { name: n === count ? 'Übersicht anzeigen' : 'Weiter' })
        .click();
    }
    await expect(start).toBeVisible();
    await expect(player.getByRole('link', { name: 'Vergrössern' })).toHaveAttribute('href', src);
    await expect(player.locator('[aria-current="step"]')).toHaveCount(0);
    await page.setViewportSize({ width: 1280, height: 800 });
  }
});

test('Die Einzelgrafik hebt den Entscheid auch bei reduzierter Bewegung hervor', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/playbook/grafiken/entscheid.svg#schritt-3');
  await expect(page.locator(':target')).toContainText(/entscheid/i);
  const highlight = page.locator(':target .fokus').first();
  await expect(highlight).not.toHaveCSS('stroke', 'none');
  await expect(highlight).toHaveCSS('animation-name', 'none');
});

test('Galerie öffnet den aktuellen Schritt, blättert, zoomt und gibt den Fokus zurück', async ({
  page,
}) => {
  await page.goto('/work/arbeitsweise/#beispieleintrag');
  const diagram = page.locator('#beispieleintrag app-diagram-player');
  await diagram.getByRole('button', { name: 'Schritte ansehen' }).click();
  const trigger = diagram.getByRole('link', { name: 'Vergrössern' });
  await expect(diagram.locator('[aria-current=step]')).toBeVisible();
  await trigger.focus();
  await page.keyboard.press('Enter');
  const gallery = page.getByRole('dialog', { name: 'Bildgalerie zum Playbook' });
  await expect(gallery).toBeVisible();
  const preview = gallery.getByRole('region', { name: 'Bildvorschau' });
  const image = preview.locator(':scope > :is(img, object)');
  await expect.poll(() => activeStep(image)).toBe('schritt-1');
  await expect(gallery.getByRole('button', { name: 'Galerie schliessen' })).toBeFocused();
  const steps = gallery.getByRole('combobox', { name: 'Schritt auswählen' });
  await expect(steps).toHaveValue('1');
  await steps.selectOption('3');
  await expect.poll(() => activeStep(image)).toBe('schritt-3');
  await expect(gallery.locator('.caption-copy p')).toContainText(/Quelle|Freigabe|Entscheid/i);
  await steps.selectOption('0');
  await expect(image).toHaveAttribute('src', '/playbook/grafiken/entscheid.svg');
  const bounds = await gallery.boundingBox();
  expect(bounds).toMatchObject({ x: 0, y: 0, ...page.viewportSize() });
  const zoom = gallery.locator('.zoom');
  await zoom.click();
  await expect(zoom).toHaveAttribute('aria-pressed', 'true');
  expect(await preview.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  await zoom.click();
  await page.keyboard.press('ArrowRight');
  await expect(image).toHaveAttribute('src', '/playbook/grafiken/fachsprache.svg');
  await gallery.getByRole('button', { name: 'Nächstes Bild' }).click();
  await expect(gallery.getByRole('button', { name: 'Kreislauf' })).toHaveAttribute(
    'aria-current',
    'true',
  );
  await gallery.getByRole('button', { name: 'Titelbild', exact: true }).click();
  await expect(gallery.locator('.caption-copy p')).toHaveCount(0);
  await expect(image).toHaveAttribute('src', '/playbook/titel.webp');
  await expect(steps).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(gallery).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(page).toHaveURL(/#beispieleintrag$/);
});

test('Mobile Galerie, Touch-Geste und Direktlink ohne JavaScript', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 320, height: 740 },
    hasTouch: true,
  });
  const page = await context.newPage();
  const url = 'http://127.0.0.1:4271/work/arbeitsweise/';
  await page.goto(url);
  await page.getByRole('link', { name: 'Titelbild vergrössern' }).click();
  const gallery = page.getByRole('dialog', { name: 'Bildgalerie zum Playbook' });
  const area = gallery.getByRole('region', { name: 'Bildvorschau' });
  await expect(area.locator('img')).toHaveAttribute('src', '/playbook/titel.webp');
  await area.dispatchEvent('pointerdown', {
    pointerType: 'touch',
    isPrimary: true,
    pointerId: 3,
    clientX: 220,
    clientY: 300,
  });
  await area.dispatchEvent('pointerup', {
    pointerType: 'touch',
    isPrimary: true,
    pointerId: 3,
    clientX: 80,
    clientY: 302,
  });
  await expect(area.locator('img')).toHaveAttribute('src', '/playbook/grafiken/entscheid.svg');
  expect(await gallery.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await gallery.getByRole('button', { name: 'Galerie schliessen' }).click();
  await expect(gallery).toBeHidden();
  await context.close();

  const staticContext = await browser.newContext({ javaScriptEnabled: false });
  const staticPage = await staticContext.newPage();
  await staticPage.goto(url);
  await staticPage.locator('#beispieleintrag').getByRole('link', { name: 'Vergrössern' }).click();
  await expect(staticPage).toHaveURL(/\/playbook\/grafiken\/entscheid\.svg$/);
  await staticContext.close();
});

test('Der gewählte Zweig ändert das Galeriebild und die Miniatur bleibt eine Übersicht', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/work/arbeitsweise/#praxisbericht');
  await page.locator('#praxisbericht').getByRole('link', { name: 'Vergrössern' }).click();
  const gallery = page.getByRole('dialog', { name: 'Bildgalerie zum Playbook' });
  const image = gallery.getByRole('region', { name: 'Bildvorschau' }).locator('object');
  const thumbnail = gallery.getByRole('button', { name: 'Fachsprache' }).locator('img');
  const picker = gallery.getByRole('combobox', { name: 'Schritt auswählen' });
  await picker.selectOption('2');
  await expect.poll(() => activeStep(image)).toBe('schritt-2');
  const size = await image.boundingBox();
  const task = await image.screenshot();
  const branchColours = () =>
    thumbnail.evaluate(async (img: HTMLImageElement) => {
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      // Read the three node backgrounds away from their antialiased text and outlines.
      return [56, 143, 230].map((y) => Array.from(ctx.getImageData(610, y, 1, 1).data));
    });
  const overview = Array(3).fill([226, 234, 218, 255]);
  expect(await branchColours()).toEqual(overview);
  await picker.selectOption('3');
  await expect.poll(() => activeStep(image)).toBe('schritt-3');
  expect(await image.boundingBox()).toEqual(size);
  expect((await image.screenshot()).equals(task)).toBe(false);
  expect(await branchColours()).toEqual(overview);
});

test('Die Fachsprache spielt bei Weiter und Zurück den Weg zum Begriff erneut ab', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/work/arbeitsweise/#fachsprache');
  const chart = page.locator('#fachsprache');
  const object = chart.locator('object');
  await chart.getByRole('button', { name: 'Schritte ansehen' }).click();
  await expect.poll(() => activeStep(object)).toBe('schritt-1');
  const startTime = (name: string) =>
    object.evaluate((el: HTMLObjectElement, animationName) => {
      const animation = el.contentDocument
        ?.getAnimations()
        .find((a) => (a as CSSAnimation).animationName === animationName);
      return Number(animation?.startTime ?? -1);
    }, name);
  await expect.poll(() => startTime('schreiben')).toBeGreaterThanOrEqual(0);
  await chart.getByRole('button', { name: 'Weiter' }).click();
  await expect.poll(() => startTime('wandern')).toBeGreaterThanOrEqual(0);
  const firstRun = await startTime('wandern');
  await chart.getByRole('button', { name: 'Weiter' }).click();
  await expect.poll(() => activeStep(object)).toBe('schritt-3');
  await chart.getByRole('button', { name: 'Zurück' }).click();
  await expect.poll(() => activeStep(object)).toBe('schritt-2');
  await expect.poll(() => startTime('wandern')).toBeGreaterThan(firstRun);
});

test('Abbildung 1 enthält die fünf Stationen und die vollständige Zuordnung', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/work/arbeitsweise/#architektur');
  const figure = page.locator('#architektur');
  await expect(figure.locator('figcaption')).toContainText('Business Case NEXPT, Version 4.0');
  const toggle = figure.locator('summary');
  const table = figure.getByRole('table', { name: 'Entitäten der drei Dimensionen' });
  await expect(table).toBeHidden();
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(table).toBeVisible();
  await expect(table.getByRole('columnheader')).toHaveText([
    'Work: Was?',
    'Organization: Wer?',
    'Process: Wie?',
  ]);
  await expect(table.getByRole('cell')).toHaveText([
    'goal',
    'OrgUnit',
    'Process',
    'program',
    'Role',
    'ProcessStep',
    'deliverable',
    'Actor',
    'Workflow',
    'work_package',
    'Assignment',
    'Stage',
    'action',
    '—',
    'Policy',
  ]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await toggle.press('Space');
  await expect(table).toBeHidden();
  await expect(page.locator('app-guide-cover figcaption')).toHaveCount(0);
  const captions = page.locator('article.reading figure > figcaption');
  await expect(captions).toHaveCount(4);
  for (const caption of await captions.all()) {
    await expect(caption).toBeVisible();
    await expect(caption).toContainText(/\S.{25}/);
  }
});

test('Das Framework hat Artikeldaten, ein Titelbild und einen kopierbaren Link', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/work/arbeitsweise/#leitfaden');
  const cover = page.locator('app-guide-cover');
  await expect(cover.getByRole('heading', { level: 1 })).toHaveText(
    'UOMF-Architektur für Projekt und Betrieb',
  );
  await expect(cover.locator('dt')).toHaveText([
    'Kategorie',
    'Produkt',
    'Tags',
    'Autor',
    'Datum',
    'Lesezeit',
    'Teilen',
  ]);
  await expect(cover.locator('time').first()).toHaveAttribute('datetime', '2026-12-05');
  await expect(cover.locator('img')).toHaveAttribute('src', '/playbook/titel.webp');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    'Das Unified Operating Model Framework im Detail: Arbeitsebenen, Rollen, Arbeitsprofile und Beispiele für die Projektübergabe und den Betrieb.',
  );
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    'content',
    /\/playbook\/titel\.webp$/,
  );
  await expect(page.locator('main.guide')).not.toContainText(
    /Personaleintritt|Eintrittscheckliste|Badge|Zugangsbestätigung/i,
  );
  await cover.getByRole('button', { name: 'Link kopieren' }).click();
  await expect(cover.getByRole('button', { name: 'Link kopiert' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    'http://127.0.0.1:4271/work/arbeitsweise/',
  );
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }),
  );
  await cover.getByRole('button', { name: 'Link kopiert' }).click();
  await expect(cover.getByRole('textbox', { name: 'Link zum manuellen Kopieren' })).toHaveValue(
    'http://127.0.0.1:4271/work/arbeitsweise/',
  );
});

test('Vier Haupteinstiege und kanonische Abschnittslinks funktionieren nach Navigation', async ({
  page,
}) => {
  await page.goto('/home/');
  await expect(page.locator('#main-navigation summary > a')).toHaveText([
    'Work',
    'HR',
    'Outline',
    'Suite',
  ]);
  await expect(page.locator('.home-entries > a')).toHaveCount(4);
  await page.locator('#main-navigation summary > a').nth(3).click();
  await expect(page).toHaveURL(/\/work\/integration\/$/);
  const identity = page.locator('.lifecycle-directory');
  await expect(identity).toHaveAttribute('href', '/work/integration/#identitaet');
  await identity.click();
  await expect(page).toHaveURL(/\/work\/integration\/#identitaet$/);
  await expect(page.locator('#identitaet h3')).toBeInViewport();
});

test('Suchbegriffe führen zu fachlich passenden Abschnitten', async ({ page }) => {
  await page.goto('/home/');
  await page.locator('.site-search-open').click();
  const search = page.locator('#site-search');
  for (const [term, target] of [
    ['Suite', '/work/integration/'],
    ['OpenDirectory', '/work/integration/#identitaet'],
    ['Agentic AI', '/work/funktionen/#agentic-ai'],
    ['Operating Profile', '/work/arbeitsweise/#ausfuehrung'],
    ['Joiner', '/work/integration/#eintritt'],
    ['Mover', '/work/integration/#wechsel'],
    ['Leaver', '/work/integration/#austritt'],
    ['Entra ID', '/work/integration/#identitaet'],
    ['Self-Service', '/work/hr/#hr-portale'],
  ]) {
    await search.locator('input').fill(term);
    await expect(search.locator('li a').first()).toHaveAttribute('href', target);
  }
});

test('Sitemap und Wissensquellen passen zum gebauten HTML', async ({ request }) => {
  const faq = await (await request.get('/work/faq/')).text();
  expect(faq.match(/class="faq-item"/g)).toHaveLength(17);
  expect(faq).not.toContain('#### ');
  const sitemap = await (await request.get('/sitemap-pages.xml')).text();
  expect(sitemap.match(/<url>/g)).toHaveLength(11);
  expect(sitemap).toContain('https://nexpt.ch/work/arbeitsweise/');
  expect(sitemap).toContain('https://nexpt.ch/work/entwicklung/');
  expect(sitemap).not.toContain('kontakt/danke');
  const full = await (await request.get('/llms-full.txt')).text();
  expect(full).toContain('OpenDirectory');
  expect(full).toContain('1100 ms');
  expect(full).toContain('Nach menschlicher Bestätigung');
  expect(full).not.toContain('contact-email');
  const blocks = await (await request.get('/knowledge-base.json')).json();
  const onboarding = blocks.find((b: { source_url: string }) =>
    b.source_url.endsWith('/funktionen/#work-onboarding'),
  );
  expect(onboarding.requires_configuration).toBe(true);
  expect(onboarding.text).toContain('eingerichtet');
  const example = blocks.find((b: { source_url: string }) =>
    b.source_url.endsWith('/entwicklung/#entwicklung-beispiel'),
  );
  expect(example.fictional).toBe(true);
  expect(example.text).toContain('Nach menschlicher Bestätigung');
});

test('Kontakt bestätigt nur die Testantwort und erhält bei Fehlern die Eingaben', async ({
  page,
}) => {
  await page.route('**/api/contact/status', (route) =>
    route.fulfill({ json: { ready: true, provider: 'smtp' } }),
  );
  await page.route('**/api/contact/challenge', (route) => route.fulfill({ status: 503 }));
  let fail = true;
  await page.route('**/api/contact/submit', (route) =>
    route.fulfill(
      fail
        ? { status: 503, json: { error: 'Der Versand konnte nicht bestätigt werden.' } }
        : {
            json: {
              message:
                'Danke für deine Nachricht. Wir antworten dir an die angegebene E-Mail-Adresse.',
            },
          },
    ),
  );
  await page.goto('/work/kontakt/');
  const form = page.locator('#contact-form');
  await expect(form.locator('button[type=submit]')).toBeEnabled();
  await form.locator('[name=name]').fill('Test Person');
  await form.locator('[name=email]').fill('test@example.invalid');
  await form.locator('[name=subject]').selectOption('Nexpt Work');
  await form.locator('[name=message]').fill('Platzhalter für die lokale Formularprüfung.');
  await form.locator('[name=consent]').check();
  // Replace only the challenge widget in this isolated, fully mocked browser test.
  await form.evaluate((el) => {
    el.querySelector('altcha-widget')?.remove();
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = 'altcha';
    input.value = 'local-test-payload';
    el.append(input);
  });
  await form.locator('button[type=submit]').click();
  await expect(page.locator('#contact-feedback')).toContainText('Deine Eingaben bleiben erhalten');
  await expect(form.locator('[name=message]')).toHaveValue(
    'Platzhalter für die lokale Formularprüfung.',
  );
  fail = false;
  await form.locator('button[type=submit]').click();
  await expect(page.locator('#contact-feedback')).toContainText('Danke für deine Nachricht');
  await expect(form.locator('[name=message]')).toBeEmpty();
});

test('Alle Seitentexte passen auf Mobilgerät und Desktop', async ({ page }, testInfo) => {
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of routes) {
      await page.goto('/' + route + '/');
      await expect(page.locator('main h1')).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        `${route} at ${width}px`,
      ).toBe(true);
      if (
        [390, 1280].includes(width) &&
        ['home', 'work/hr', 'work/integration', 'work/outline'].includes(route)
      ) {
        await page.screenshot({
          path: testInfo.outputPath(`${route.replaceAll('/', '-')}-${width}.png`),
        });
      }
    }
  }
});
