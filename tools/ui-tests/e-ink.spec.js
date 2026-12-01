const { test, expect } = require('@playwright/test');

test('saving the white theme applies a high-contrast grayscale palette to the panel', async ({ page }) => {
  await page.goto('/settings/#general');
  const theme = page.locator('[data-bind="display.theme"]');
  const eInk = page.locator('[data-bind="display.eInk"]');
  await expect(theme).toHaveValue('default');
  await expect(eInk).not.toBeChecked();
  await theme.selectOption('white');
  await eInk.check();
  await page.locator('#save').click();
  await expect(page.locator('#save')).toBeDisabled();

  await page.goto('/panel/');
  const body = page.locator('body');
  await expect(body).toHaveAttribute('data-theme', 'white');
  await expect(body).toHaveClass(/\be-ink\b/);
  await expect(body).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(body).toHaveCSS('color', 'rgb(0, 0, 0)');
  await expect(page.locator('html')).toHaveCSS('filter', 'grayscale(1)');
  const palette = await body.evaluate(el => {
    const css = getComputedStyle(el);
    return ['--muted', '--line', '--accent'].map(key => css.getPropertyValue(key).trim());
  });
  expect(palette).toEqual(['#404040', '#999', 'rgb(0, 0, 0)']);
});

test('e-ink mode works with a dark theme, holds status dots steady and refreshes fast widgets every five seconds', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T12:00:00Z') });
  await page.goto('/panel/');
  await expect(page.locator('#dots i')).not.toHaveCount(0);
  await page.clock.pauseAt(new Date('2026-01-01T12:01:00Z'));
  await page.evaluate(async () => {
    const demo = JSON.parse(localStorage.getItem('pb-demo-config'));
    demo.display = { ...demo.display, theme: 'graphite', eInk: true };
    demo.night = { enabled: false };
    demo.pages = [{ id: 'stopwatch', widgets: [{ id: 'watch', type: 'stopwatch', x: 0, y: 0, w: 6, h: 6 }] }];
    localStorage.setItem('pb-demo-config', JSON.stringify(demo));
    const { loadConfig } = await import('/panel/main.js');
    await loadConfig();

    const fixture = document.createElement('div');
    fixture.id = 'e-ink-status';
    fixture.style.cssText = 'position:fixed;top:0;left:0;pointer-events:none';
    fixture.innerHTML = '<div class="sess busy"><span class="st"></span></div><div class="sess idle"><span class="st"></span></div>';
    document.body.append(fixture);
  });
  const body = page.locator('body');
  await expect(body).toHaveAttribute('data-theme', 'graphite');
  await expect(body).toHaveClass(/\be-ink\b/);
  const busy = page.locator('#e-ink-status .busy .st');
  const idle = page.locator('#e-ink-status .idle .st');
  await expect(busy).toHaveCSS('background-color', 'rgb(238, 242, 246)');
  await expect(idle).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(idle).toHaveCSS('border-top-style', 'solid');
  await expect(page.locator('#pager')).toHaveCSS('transition-property', 'none');

  const value = page.locator('.sw-t');
  await expect(value).toHaveCSS('font-weight', '400');
  await value.locator('..').getByRole('button', { name: 'Start', exact: true }).click();
  const initialValue = await value.textContent();
  await page.clock.runFor(4999);
  await expect(value).toHaveText(initialValue);
  await expect(page.locator('html')).not.toHaveClass(/\bbeat-\d\b/);
  await page.clock.runFor(1);
  await expect(value).not.toHaveText(initialValue);
  await expect(busy).toHaveCSS('opacity', '1');
});

test('white quota cards use contrasting arcs and labels, and e-ink removes text shadows', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 600 });
  await page.goto('/panel/style.css');
  await page.evaluate(() => {
    localStorage.setItem('pb-demo-config', JSON.stringify({
      night: { enabled: false }, shortcuts: [], display: { theme: 'white', eInk: true },
      pages: [{ id: 'contrast', title: 'Contrast', widgets: [
        { id: 'quotas', type: 'quotas', x: 0, y: 0, w: 8, h: 6, options: { providers: ['codex'] } },
        { id: 'stat', type: 'stat', x: 8, y: 0, w: 4, h: 2, options: { metric: 'cpu' } },
        { id: 'chart', type: 'chart', x: 8, y: 2, w: 4, h: 2, options: { metric: 'cpu' } },
        { id: 'meters', type: 'meters', x: 8, y: 4, w: 4, h: 2, options: {} }
      ] }]
    }));
  });
  await page.goto('/panel/');
  await expect(page.locator('.w-quotas')).toHaveCount(1);
  await page.evaluate(async () => {
    const { D, emit } = await import('/panel/main.js');
    D.quotas = { providers: [{
      id: 'codex', name: 'Codex', plan: 'Plus',
      limits: [{ label: 'Weekly', percent: 24, resetsAt: Date.now() + 3600000, windowSec: 7200 }]
    }] };
    emit('quotas');
  });

  await expect(page.locator('.q-plan')).toHaveCSS('color', 'rgb(0, 0, 0)');
  await expect(page.locator('.q-left')).toHaveCSS('color', 'rgb(64, 64, 64)');
  await expect(page.locator('.q-pace.calm')).toHaveCSS('color', 'rgb(64, 64, 64)');
  await expect(page.locator('.q-dial .bg')).toHaveCSS('stroke', 'rgb(153, 153, 153)');
  await expect(page.locator('.q-dial .bg')).toHaveCSS('stroke-width', '6px');
  await expect(page.locator('.q-dial .fg')).toHaveCSS('stroke-width', '9px');
  await expect(page.locator('.q-dial .fg')).toHaveCSS('stroke', 'rgb(0, 0, 0)');
  await expect(page.locator('.q-dial .fg')).toHaveCSS('filter', 'none');
  await expect(page.locator('.q-dial .pace-outline')).toHaveCSS('stroke', 'rgb(0, 0, 0)');
  await expect(page.locator('.q-dial .pace')).toHaveCSS('stroke', 'rgb(255, 255, 255)');
  await expect(page.locator('.w-stat .t-val')).toHaveCSS('text-shadow', 'none');
  await expect(page.locator('.t-label')).toHaveCSS('color', 'rgb(0, 0, 0)');
  await expect(page.locator('.w-chart .s-label')).toHaveCSS('color', 'rgb(0, 0, 0)');
  await expect(page.locator('.w-meters .track').first()).toHaveCSS('background-color', 'rgb(211, 211, 211)');
  await expect(page.locator('.w-meters .track i').first()).toHaveCSS('background-color', 'rgb(0, 0, 0)');
  const chartStroke = await page.locator('.w-chart canvas').evaluate(async canvas => {
    const { chart } = await import('/panel/main.js');
    chart(canvas, [{ data: [25, 50], max: 100, color: '#f0f0f0' }]);
    return canvas.getContext('2d').strokeStyle;
  });
  expect(chartStroke).toBe('#161616');
});

test('white chart swatches match their curves even when the first metric has no samples', async ({ page }) => {
  await page.goto('/panel/style.css');
  await page.evaluate(() => {
    localStorage.setItem('pb-demo-config', JSON.stringify({
      night: { enabled: false }, shortcuts: [], display: { theme: 'white' },
      pages: [{ id: 'chart', title: 'Chart', widgets: [
        { id: 'chart', type: 'chart', x: 0, y: 0, w: 12, h: 6, options: { metrics: ['cpu', 'ram', 'down', 'up'] } }
      ] }]
    }));
  });
  await page.goto('/panel/');
  const swatches = page.locator('.w-chart .chart-swatch path');
  await expect(swatches).toHaveCount(4);
  const styles = await swatches.evaluateAll(paths => paths.map(path => [
    path.getAttribute('stroke'),
    (path.getAttribute('stroke-dasharray') || '').split(' ').filter(Boolean).map(Number)
  ]));
  expect(new Set(styles.map(JSON.stringify)).size).toBe(4);

  const strokes = await page.locator('.w-chart canvas').evaluate(async canvas => {
    const { chart } = await import('/panel/main.js');
    const ctx = canvas.getContext('2d');
    const original = ctx.stroke;
    const strokes = [];
    ctx.stroke = function () {
      strokes.push([this.strokeStyle, this.getLineDash().map(n => n / devicePixelRatio)]);
      return original.call(this);
    };
    try {
      chart(canvas, [[], [10, 20], [20, 30], [30, 40]].map(data => ({ data, color: '#fff', max: 100 })));
    } finally { ctx.stroke = original; }
    return strokes;
  });
  expect(strokes).toEqual(styles.slice(1));
});

test('the white theme keeps the seek tooltip and MQTT action readable', async ({ page }) => {
  await page.goto('/panel/');
  await page.evaluate(() => {
    document.documentElement.classList.add('theme-white');
    document.body.dataset.theme = 'white';
    const fixture = document.createElement('div');
    fixture.id = 'contrast-controls';
    fixture.innerHTML = '<div class="bar scrubbing"><span class="scrub-tip">1:23</span></div><button class="mq-go">Run</button>';
    document.body.append(fixture);
  });
  await expect(page.locator('#contrast-controls .scrub-tip')).toHaveCSS('color', 'rgb(0, 0, 0)');
  await expect(page.locator('#contrast-controls .scrub-tip')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(page.locator('#contrast-controls .mq-go')).toHaveCSS('color', 'rgb(255, 255, 255)');
});
