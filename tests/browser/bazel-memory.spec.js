const { test, expect } = require('@playwright/test');
const fs = require('node:fs');

test('finished Bazel run and uploaded replay show server and action RSS', async ({ page }) => {
  const start = 1700000000000;
  const run = {
    finished: true,
    samples: [],
    bazel_observations: [305, 312, 327].map((rss, index) => ({
      Timestamp: start + index * 5000,
      ElapsedTime: index * 5,
      PID: '2085',
      RSS: rss,
    })),
  };

  run.bazel_observations.push({
    Timestamp: start + 5000,
    ElapsedTime: 5,
    PID: '2086',
    RSS: 32,
    Kind: 'action',
    OwnerPID: '2085',
    OwnerStartTimeMs: start - 1000,
  });

  await page.route('https://cdn.plot.ly/**', route => route.fulfill({
    contentType: 'text/javascript',
    body: `window.Plotly = {
      Plots: { resize() {} },
      newPlot(target, data) { return this.react(target, data); },
      react(target, data) {
        const node = typeof target === 'string' ? document.getElementById(target) : target;
        node.data = data;
        node.on = () => {};
        return Promise.resolve(node);
      },
      restyle() { return Promise.resolve(); },
      relayout() { return Promise.resolve(); },
    };`,
  }));
  await page.route('**/config.js', route => route.fulfill({
    contentType: 'text/javascript',
    body: 'window.BUILD_PROCESS_WATCHER_CONFIG={backendUrl:"http://127.0.0.1:4173"};',
  }));
  await page.route('**/runs/bazel-memory-fixture', route => route.fulfill({ json: run }));
  await page.route('**/runs/bazel-memory-fixture-page', route => route.fulfill({
    contentType: 'text/html',
    body: fs.readFileSync('frontend/public/runs/[runId].html', 'utf8')
      .replace("mode: 'live'", "mode: 'live', runId: 'bazel-memory-fixture'"),
  }));

  async function verifyChart(selector) {
    await expect(page.locator(selector)).toBeVisible();
    await expect.poll(() => page.$eval(selector, chart => (chart.data || []).map(trace => trace.name)))
      .toEqual(['Bazel Server PID:2085 (RSS)', 'Bazel Action PID:2086 (RSS)', 'Total RSS Memory']);
    const actionTrace = await page.locator(selector).evaluate(chart =>
      chart.data.find(trace => trace.name === 'Bazel Action PID:2086 (RSS)'));
    expect(actionTrace.mode).toBe('lines+markers');
    expect(actionTrace.y.filter(value => value !== null)).toEqual([32]);
    await expect(page.getByRole('checkbox', { name: 'Heap', exact: true })).toHaveCount(0);
  }

  await page.goto('/runs/bazel-memory-fixture-page');
  await verifyChart('#chart');
  await page.goto('/replay.html');
  await page.locator('#replay-input').setInputFiles({
    name: 'bazel-memory.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(run)),
  });
  await verifyChart('#single-rss');
});
