// Visual + structural checks of the built site against the local server:
// screenshots at phone/desktop in both themes, no horizontal overflow, no console errors,
// every internal link resolves, and every page carries title/description/canonical/og:image/JSON-LD.
// usage: node tools/site/check.mjs [baseUrl] [screenshotDir]
// With no baseUrl it serves ./docs itself on an ephemeral localhost port, so `npm run check` needs no server and no network.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
const shots = process.argv[3] || 'proof/site';
fs.mkdirSync(shots, { recursive: true });
const dirs = fs.readdirSync('docs', { withFileTypes: true }).filter(d => d.isDirectory() && fs.existsSync(`docs/${d.name}/index.html`)).map(d => d.name);
const pages = ['/', ...dirs.map(d => `/${d}/`)];
const problems = [];

// Demo-figure contract on disk: the pages with a <figure> are exactly the meta.json entries that have media (slug = lower-cased repo name),
// each with exactly one; the home page and every other page have none.
const meta = JSON.parse(fs.readFileSync('tools/site/meta.json', 'utf8'));
const expected = Object.entries(meta).filter(([, v]) => v.media).map(([k]) => k.toLowerCase()).sort();
// Source scan (fails fast, no browser): comments are dropped and the tag name must end at whitespace, '>' or '/'. The browser loop below re-counts real DOM <figure> elements.
const figures = n => (fs.readFileSync(n === '' ? 'docs/index.html' : `docs/${n}/index.html`, 'utf8').replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>/gi, '').match(/<figure(?=[\s>/])/gi) || []).length;
const actual = dirs.filter(d => figures(d) > 0).sort();
if (!expected.length) problems.push('meta.json has no media entries: nothing to check the figures against');
for (const s of expected) if (!actual.includes(s)) problems.push(`/${s}/ has media in meta.json but no <figure> in docs/${s}/index.html`);
for (const s of actual) if (!expected.includes(s)) problems.push(`/${s}/ has a <figure> but no media in meta.json`);
for (const s of actual) if (figures(s) !== 1) problems.push(`/${s}/ must have exactly one <figure>, has ${figures(s)}`);
if (figures('') !== 0) problems.push('/ must have no <figure>');
// Demo cap, derived from meta.json (build.mjs's own source) instead of regex-scanning the docs <section>/<img> markup (first-match --cap, class-sensitive section, double-quote-only attrs).
// A portrait demo taller than 650 px must carry exactly one --cap: in its page, and it must be --cap:round(650*w/h)px; at the 1072 px content width that cap must render <= 700 px (unrounded).
// The browser block after the page loop then checks the cap that actually applies (rendered width), so a spelling the source test cannot see (--cap :1000px, data-style=, 468pxx) still fails.
const portrait = Object.entries(meta).filter(([, v]) => v.media && v.media.height > v.media.width && v.media.height > 650).map(([repo, v]) => ({ slug: repo.toLowerCase(), w: v.media.width, h: v.media.height, want: Math.round(650 * v.media.width / v.media.height) }));
for (const { slug, w, h, want } of portrait) {
  const pg = `docs/${slug}/index.html`;
  const html = fs.existsSync(pg) ? fs.readFileSync(pg, 'utf8').replace(/<!--[\s\S]*?-->/g, '') : '';
  const caps = html.split('--cap:').length - 1;
  if (caps !== 1 || !html.includes(`--cap:${want}px`)) problems.push(`demo cap: ${pg} (${w}x${h}) must carry exactly one --cap:${want}px, has ${caps} --cap: occurrence(s)`);
  if (want * h / w > 700) problems.push(`demo cap: ${pg} (${w}x${h}) --cap:${want}px renders ${Math.round(want * h / w)}px > 700`);
}

if (problems.length) { console.log(JSON.stringify({ problems }, null, 1)); process.exit(1); } // fail fast, before any browser
const { chromium } = await import('playwright');
let server;
const base = process.argv[2] || await new Promise(done => {
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.json': 'application/json', '.xml': 'application/xml', '.txt': 'text/plain', '.ico': 'image/x-icon' };
  const root = path.resolve('docs');
  server = http.createServer((req, res) => {
    let f = null;
    try { f = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname)); } catch { /* malformed escape: 404 */ }
    if (f && f !== root && !f.startsWith(root + path.sep)) f = null; // never leave docs/ (a sibling like docs-private shares the prefix)
    if (f && fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (f && fs.existsSync(f) && !fs.realpathSync(f).startsWith(fs.realpathSync(root) + path.sep)) f = null; // a symlink out of docs/
    const ok = !!f && fs.existsSync(f);
    res.writeHead(ok ? 200 : 404, { 'content-type': types[path.extname(ok ? f : '.html')] || 'application/octet-stream' });
    res.end(ok ? fs.readFileSync(f) : 'Not found'); // literal 404 body: docs/404.html is not read through a path that skipped the containment checks
  }).listen(0, '127.0.0.1', () => done(`http://127.0.0.1:${server.address().port}`));
});
// Playwright emulates reduced-motion per context (it overrides the browser flag), so stills
// set it explicitly: every page must show its final frame immediately.
const b = await chromium.launch();
// innerText collapses runs of whitespace; an alt attribute does not. Compare them collapsed.
const norm = t => t.trim().replace(/\s+/g, ' ');
const seen = new Set();
// Offline and deterministic: with our own server, anything that is not ours (README media on raw.githubusercontent.com) gets a 1x1 PNG, in every context.
const offline = ctx => server ? ctx.route(u => new URL(u).origin !== base, r => r.fulfill({ status: 200, contentType: 'image/png', body: PIXEL })) : undefined;
const PIXEL =Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
for (const [label, viewport, scheme] of [['desktop', { width: 1440, height: 1000 }, 'light'], ['phone', { width: 390, height: 844 }, 'dark']]) {
  const ctx = await b.newContext({ viewport, colorScheme: scheme, reducedMotion: 'reduce' });
  await offline(ctx);
  const p = await ctx.newPage();
  p.on('console', m => m.type() === 'error' && problems.push(`console ${label}: ${m.text()}`));
  p.on('pageerror', e => problems.push(`pageerror ${label}: ${e.message}`));
  for (const path of pages) {
    const res = await p.goto(base + path, { waitUntil: 'networkidle' });
    if (res.status() !== 200) problems.push(`${path} status ${res.status()}`);
    const r = await p.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - innerWidth,
      title: document.title, desc: document.querySelector('meta[name=description]')?.content,
      canonical: document.querySelector('link[rel=canonical]')?.href, og: document.querySelector('meta[property="og:image"]')?.content,
      ld: (() => { try { return !!JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent); } catch { return false; } })(),
      h1: document.querySelectorAll('h1').length,
      links: [...document.querySelectorAll('a[href^="/"]')].map(a => a.getAttribute('href')),
      fonts: [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family),
      scripts: [...document.scripts].map(s => s.type),
      figs: document.querySelectorAll('.demo > figure').length, allFigs: document.querySelectorAll('figure').length,
      imgs: [...document.querySelectorAll('.demo img')].map(i => ({ w: i.getAttribute('width'), h: i.getAttribute('height'), lazy: i.getAttribute('loading'), dec: i.getAttribute('decoding') })),
      stills: [...document.querySelectorAll('.demo')].filter(d => d.querySelector('img.anim')).map(d => ({ alt: d.querySelector('img.anim').getAttribute('alt'), text: d.querySelector('.still')?.innerText ?? null, shown: !!d.querySelector('.still') && getComputedStyle(d.querySelector('.still')).display !== 'none' && getComputedStyle(d.querySelector('img.anim')).display === 'none' })),
      previews: [...document.querySelectorAll('.work')].map(a => ({ href: a.getAttribute('href'), text: a.innerText, img: (() => { const i = a.querySelector('img'); return i && { src: i.getAttribute('src'), w: i.getAttribute('width'), h: i.getAttribute('height'), alt: i.alt, lazy: i.loading }; })() })),
    }));
    if (r.overflow > 0) problems.push(`${label} ${path} overflows by ${r.overflow}px`);
    if (!r.title || !r.desc || !r.canonical || !r.og || !r.ld) problems.push(`${path} missing head metadata ${JSON.stringify({ t: !!r.title, d: !!r.desc, c: !!r.canonical, og: !!r.og, ld: r.ld })}`);
    // Demo-figure contract: sized + lazy + async images, one script (the JSON-LD), and the GIF's description surviving reduced motion.
    if (r.scripts.length !== 1 || r.scripts[0] !== 'application/ld+json') problems.push(`${label} ${path} scripts must be exactly one application/ld+json, got ${JSON.stringify(r.scripts)}`);
    // Real DOM elements (not source text): exactly one demo <figure> with one <img> on the pages meta.json has media for, none elsewhere.
    const want = expected.includes(path.replace(/\//g, '')) ? 1 : 0;
    if (r.figs !== want || r.allFigs !== want || r.imgs.length !== want) problems.push(`${label} ${path} must have ${want} demo <figure> with ${want} <img>, got figure=${r.figs} (all ${r.allFigs}) img=${r.imgs.length}`);
    r.imgs.forEach(i => { if (!/^[1-9]\d*$/.test(i.w || '') || !/^[1-9]\d*$/.test(i.h || '') || i.lazy !== 'lazy' || i.dec !== 'async') problems.push(`${label} ${path} .demo img needs numeric width/height, loading=lazy, decoding=async: ${JSON.stringify(i)}`); });
    r.stills.forEach(x => { if (!x.shown || x.alt == null || !norm(x.text).includes(norm(x.alt))) problems.push(`${label} ${path} reduced-motion .still must show the image alt ${JSON.stringify(x.alt)}, got ${JSON.stringify(x.text)}`); });
    if (r.h1 !== 1) problems.push(`${path} has ${r.h1} h1`);
    // The skip link must move keyboard focus, not just scroll: a non-focusable target leaves focus on <body>.
    if (path === '/' || path === '/noderoom/') {
      const skipPage = await ctx.newPage();
      // Wait for load. Activating the link while the document is still loading can leave focus on the link. Measured on Chromium 153 (sync-contrast.mjs: one task = focus a.skip, click, read activeElement;
      // 3 runs x 15 against this build and the live site): A# at readyState 'interactive' in 90 of 90 (main#main was focused two frames later), MAIN#main at readyState 'complete' in 90 of 90.
      // Waiting for load removes that window. Slow preloaded fonts delaying load are a hypothesis for the CI-only failure, not reproduced: 0 failures in 130 runs with a delayed woff2.
      await skipPage.goto(base + path, { waitUntil: 'load' });
      await skipPage.locator('a.skip').focus();
      await skipPage.keyboard.press('Enter');
      const active = await skipPage.evaluate(() => `${document.activeElement?.tagName}#${document.activeElement?.id}`);
      if (active !== 'MAIN#main') problems.push(`${label} ${path}: skip link scrolled to #main but keyboard focus is on ${active}, not main#main`);
      await skipPage.close();
    }
    if (path === '/skills/') {
      const map = p.locator('.skill-map');
      if ((await map.isVisible()) !== (label === 'desktop')) problems.push(label + ': skill map breakpoint');
      if ((await p.locator('.skill-bucket').count()) !== 4) problems.push(label + ': skill graph groups missing');
      await p.getByRole('navigation', {name:'Skill groups'}).getByRole('link',{name:'Shared work'}).click();
      if (new URL(p.url()).hash !== '#shared-workflows') problems.push(label + ': skill group jump failed');
      const section = p.locator('#shared-workflows');
      const detail = section.locator('details').first();
      const toggle = detail.locator('summary');
      await toggle.focus();
      await p.keyboard.press('Enter');
      if (await detail.getAttribute('open') !== null) problems.push(label + ': keyboard collapse failed');
      await p.keyboard.press('Enter');
      if (await detail.getAttribute('open') === null) problems.push(label + ': keyboard expand failed');
      await detail.getByRole('link',{name:'NodeRoom'}).click();
      if (!new URL(p.url()).pathname.endsWith('/noderoom/')) problems.push(label + ': skill evidence link failed');
      await p.goto(base + path, { waitUntil:'load' });
    }
    if (path === '/') {
      if (r.previews.length !== 3) problems.push(`${label}: a visitor needs three selected-work previews`);
      for (const preview of r.previews) {
        if (!pages.includes(preview.href) || !preview.text.includes('Explore ') || !preview.img?.alt || preview.img.lazy !== 'lazy' || !/^[1-9]\d*$/.test(preview.img.w || '') || !/^[1-9]\d*$/.test(preview.img.h || '')) problems.push(`${label}: unusable selected-work entry ${JSON.stringify(preview)}`);
      }
      // Every preview the homepage references must be served as image/jpeg (a missing MIME mapping serves application/octet-stream).
      for (const preview of r.previews) {
        const src = preview.img?.src; if (!src) continue;
        const type = (await fetch(new URL(src, base))).headers.get('content-type');
        if (type !== 'image/jpeg') problems.push(`${label}: preview image ${src} served as ${type}, want image/jpeg`);
      }
      // A visitor can bypass the large previews and still reach every project.
      await p.getByRole('link', { name: 'All 19 projects', exact: true }).click();
      if (await p.locator('#projects .card').count() !== 19) problems.push(`${label}: the complete catalog became unreachable`);
      const catalogPosition = await p.locator('#projects').evaluate(el => el.getBoundingClientRect().top);
      if (new URL(p.url()).hash !== '#projects' || catalogPosition < -1 || catalogPosition > 24) problems.push(`${label}: catalog bypass did not reach the catalog (top ${catalogPosition})`);
      // Keyboard navigation must work even when images fail on a slow/broken connection.
      const keyboardPage = await ctx.newPage();
      keyboardPage.on('pageerror', e => problems.push(`${label} broken images: ${e.message}`));
      await keyboardPage.route('**/assets/previews/*.jpg', route => route.abort());
      await keyboardPage.goto(base + '/', { waitUntil: 'networkidle' });
      await keyboardPage.keyboard.press('Tab'); // Skip to content
      await keyboardPage.keyboard.press('Enter');
      await keyboardPage.keyboard.press('Tab'); // See selected work
      await keyboardPage.keyboard.press('Enter');
      // The in-page target must take focus itself: with a non-focusable target nothing matches :focus (waitForSelector(':focus') timed out here).
      if (!(await keyboardPage.evaluate(() => document.activeElement?.id === 'selected-work'))) problems.push(`${label}: "See selected work" scrolled to the section but keyboard focus did not move into it`);
      await keyboardPage.keyboard.press('Tab'); // First project preview
      const focusedHref = await keyboardPage.evaluate(() => document.activeElement?.getAttribute('href'));
      if (focusedHref !== '/noderoom/') problems.push(`${label}: selected work cannot be reached through keyboard section navigation (focused ${focusedHref})`);
      await Promise.all([
        keyboardPage.waitForURL(base + '/noderoom/', { timeout: 10000 }),
        keyboardPage.keyboard.press('Enter'),
      ]);
      await keyboardPage.close();
      await p.goto(base + '/', { waitUntil: 'networkidle' });
      for (const img of await p.locator('.work img').all()) {
        await img.scrollIntoViewIfNeeded();
        await img.evaluate(i => i.decode());
        if (!(await img.evaluate(i => i.naturalWidth === 1200 && i.naturalHeight === 800))) problems.push(`${label}: product preview is missing or has unexpected dimensions`);
      }
      await p.evaluate(() => scrollTo(0, 0));
      await p.getByRole('link', { name: 'See selected work', exact: true }).click();
      await p.screenshot({ path: `${shots}/${label}-selected-work.png`, fullPage: false });
      await p.evaluate(() => scrollTo(0, 0));
    } else if (r.previews.length) problems.push(`${label} ${path}: homepage previews leaked into a project page`);
    r.links.forEach(l => seen.add(l.split('#')[0] || '/'));
    if (path === '/' || path === '/nodekit/') await p.screenshot({ path: `${shots}/${label}${path === '/' ? '-home' : '-nodekit'}.png`, fullPage: label === 'phone' ? false : true });
  }
  await ctx.close();
}
// Effective demo cap: with motion allowed (reduce hides an animated GIF) the demo img of each portrait page must render exactly cap px wide at 1440 px.
// offline() makes the picture 1x1, but the width attribute still lays the box out, so this measures the CSS cap that applies, not its spelling.
{
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'no-preference' });
  await offline(ctx);
  const p = await ctx.newPage();
  for (const { slug, w, h, want } of portrait) {
    await p.goto(`${base}/${slug}/`, { waitUntil: 'domcontentloaded' });
    const rw = await p.evaluate(() => document.querySelector('.demo img')?.getBoundingClientRect().width);
    if (!(Math.abs(rw - want) < 0.5)) problems.push(`demo cap: /${slug}/ (${w}x${h}) renders ${rw}px wide at 1440, wants ${want}px`);
  }
  await ctx.close();
}
// Motion contract on the hero: the steps are fully visible on the first frame either way;
// with motion, a step's border lights mid-run and returns; with reduced motion nothing runs.
for (const reducedMotion of ['no-preference', 'reduce']) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion });
  await offline(ctx);
  const p = await ctx.newPage();
  await p.goto(base + '/', { waitUntil: 'domcontentloaded' });
  const read = () => p.evaluate(() => [...document.querySelectorAll('.stair li')].map(li => ({ o: +getComputedStyle(li).opacity, b: getComputedStyle(li).borderTopColor, a: getComputedStyle(li).animationName })));
  const first = await read();
  // Replaced: p.waitForTimeout(250 + 260 - 40 + 180), a wall-clock sample ~690 ms after DOMContentLoaded. Chromium starts the CSS animation
  // 0-200 ms after DOMContentLoaded, so step 2's pulse window (470-870 ms of its own timeline) could be missed (3 of 5 live runs failed).
  // Now: seek step 2's own running animation to its 45% keyframe (the accent border) and read the computed colour there; no clock involved.
  // Under reduce there is no animation to seek, so this is the plain computed colour and the "never lit" comparison below is unchanged.
  const mid = await p.evaluate(async () => {
    const li = document.querySelectorAll('.stair li')[1];
    const a = li.getAnimations().find(x => x.animationName === 'pulse');
    // Seek only a pulse that is really playing (a paused/stuck one reads as unlit), finite (finish() throws InvalidStateError on an infinite one),
    // and whose lit keyframe falls inside the hero's own token budget t0 + hop + pulse (today 650 <= 910 ms). A pulse delayed past that is not seeked, so it reads as unlit.
    // Replaces hand-parsing getPropertyValue('--t0') (250MS and calc() mis-parsed): a probe inside the step itself lets the browser resolve each token, in the step's own variable scope, to seconds.
    const ms = n => { const el = document.createElement('i'); li.append(el); el.style.transitionDuration = `var(${n})`; const s = getComputedStyle(el).transitionDuration; el.remove(); return parseFloat(s) * 1000; };
    const budget = ms('--t0') + ms('--hop') + ms('--pulse');
    let seek = false;
    if (a) { await a.ready; const t = a.effect.getComputedTiming(); seek = Number.isFinite(budget) && a.playState === 'running' && Number.isFinite(t.iterations) && t.delay + 0.45 * t.duration <= budget; }
    if (seek) { const t = a.effect.getComputedTiming(); a.pause(); a.currentTime = t.delay + 0.45 * t.duration; }
    const out = [...document.querySelectorAll('.stair li')].map(l => ({ b: getComputedStyle(l).borderTopColor }));
    if (seek) a.finish();
    return { out, seek };
  });
  await p.evaluate(() => Promise.race([Promise.all(document.getAnimations().map(a => a.finished)), new Promise(r => setTimeout(r, 5000))]));
  const settled = await read();
  const { out: midCols, seek } = mid;
  if (first.some(x => x.o !== 1)) problems.push(`${reducedMotion}: a hero step is hidden on the first frame`);
  if (reducedMotion === 'reduce' && first.some(x => x.a !== 'none')) problems.push('reduce: hero still animates');
  if (reducedMotion === 'no-preference' && (!seek || midCols[1].b === settled[1].b)) problems.push('no-preference: step 2 never lit (no motion)');
  if (JSON.stringify(settled.map(x => x.b)) !== JSON.stringify(first.map(x => x.b)) && reducedMotion === 'reduce') problems.push('reduce: frames differ');
  await ctx.close();
}
for (const l of seen) { const r = await fetch(base + l); if (r.status !== 200) problems.push(`internal link ${l} -> ${r.status}`); }
await b.close();
server?.close();
console.log(JSON.stringify({ pages: pages.length, internalLinks: seen.size, problems }, null, 1));
process.exit(problems.length ? 1 : 0);
