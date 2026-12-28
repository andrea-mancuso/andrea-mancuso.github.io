// Makes public/og.jpg (1200x630), the picture shown when the site is shared: the opening of the home page, without its buttons.
// Run it again after changing your name, role or photo:  npm run build && npx astro preview   and, in another window,
//   node scripts/make-og.cjs http://localhost:4321/        (needs Playwright: npm install playwright)
const { chromium } = require('playwright');
(async () => {
  const base = process.argv[2] || 'http://localhost:4321/', b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1200, height: 630 } }); await p.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  await p.goto(base); await p.waitForSelector('.hero-x.ready'); await p.addStyleTag({ content: `
    .site-header, .stats, .hero-switch, .hero-x-text > p:last-of-type, .hero-x .bio, .hero-x .quick-links, .hero-x .ql-wrap, .skip-link { display: none !important; }
    .hero-x { min-height: 630px !important; height: 630px; } .hero-x h1 { font-size: 104px !important; } .hero-x-photo { width: 300px !important; margin: 44px 20px 0 0; }
    .hero-x-inner { padding: 0 72px !important; max-width: none !important; }` });
  await p.evaluate(() => dispatchEvent(new Event('resize'))); await p.click('body', { position: { x: 5, y: 5 }, force: true }).catch(() => {}); await p.waitForTimeout(12000); await p.screenshot({ path: 'public/og.jpg', type: 'jpeg', quality: 88, clip: { x: 0, y: 0, width: 1200, height: 630 } }); await b.close();
})();
