import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { metricUsageFromOpenAI } from '../src/protocol/text.mjs';
import { createMetricsPersistence, createMetricsStore } from '../src/server.mjs';

const root = mkdtempSync(path.join(os.tmpdir(), 'lloom-metrics-'));
const metricsPath = path.join(root, 'metrics-history.json');
const config = { logging: { metricsPersistence: true, metricsPath } };
const logger = { error() {} };

try {
  const persistence = createMetricsPersistence(config, { logger });
  const metrics = createMetricsStore({ initialSnapshot: persistence.loadSnapshot() });
  metrics.record({
    id: 'conn_1',
    route: '/v1/chat/completions',
    model: 'test-model',
    requestedModel: 'test-model',
    kind: 'chat',
    backend: 'test',
    runtime: 'test-runtime',
    status: 200,
    ok: true,
    stream: false,
    durationMs: 100,
    responseBytes: 80,
    requestBytes: 40,
    usage: { input_tokens: 11, output_tokens: 7, total_tokens: 18 }
  });
  persistence.schedule(metrics.persistenceSnapshot());
  persistence.flush();

  const document = JSON.parse(readFileSync(metricsPath, 'utf8'));
  assert.equal(document.version, 1);
  assert.equal(document.metrics.totals.inputTokens, 11);
  assert.equal(document.metrics.totals.outputTokens, 7);
  assert.equal(document.metrics.history.days.length, 1);

  const restoredPersistence = createMetricsPersistence(config, { logger });
  const restored = createMetricsStore({ initialSnapshot: restoredPersistence.loadSnapshot() });
  const restoredSnapshot = restored.snapshot();
  assert.equal(restoredSnapshot.totals.totalTokens, 18);
  assert.equal(restoredSnapshot.models.find((entry) => entry.id === 'test-model')?.requests, 1);
  assert.equal(restoredSnapshot.routes.find((entry) => entry.id === '/v1/chat/completions')?.outputTokens, 7);
  assert.equal(restored.snapshot({ period: 'today' }).totals.inputTokens, 11);
  assert.equal(restored.snapshot({ period: '7d' }).models[0]?.outputTokens, 7);

  // Requested ids (aliases) aggregate separately from resolved models so pool
  // planning can see per-alias demand; older history files simply lack them.
  assert.equal(restoredSnapshot.requested.find((entry) => entry.id === 'test-model')?.requests, 1);
  restored.record({
    route: '/v1/chat/completions',
    model: 'test-model',
    requestedModel: 'chat-alias',
    ok: true,
    durationMs: 50
  });
  assert.equal(restored.snapshot().requested.find((entry) => entry.id === 'chat-alias')?.requests, 1);
  assert.equal(restored.snapshot({ period: '7d' }).requested.find((entry) => entry.id === 'chat-alias')?.requests, 1);
  assert.equal(restored.snapshot().models.find((entry) => entry.id === 'test-model')?.requests, 2);
  assert.deepEqual(createMetricsStore({ initialSnapshot: { totals: {} } }).snapshot().requested, []);

  // Global throughput is time-weighted and counts concurrent generation once.
  const RealDate = Date;
  let clock = RealDate.parse('2026-09-05T12:00:00Z');
  globalThis.Date = class extends RealDate {
    constructor(...args) {
      super(...(args.length ? args : [clock]));
    }
    static now() {
      return clock;
    }
  };
  try {
    const flow = createMetricsStore();
    const recordFlow = (store, model, durationMs, tokens) =>
      store.record({
        model,
        route: '/v1/chat/completions',
        ok: true,
        stream: true,
        durationMs,
        firstContentMs: 1000,
        lastContentMs: durationMs,
        usage: { output_tokens: tokens + 1 }
      });
    recordFlow(flow, 'a', 3000, 100); // 2 seconds at 50 tok/s
    recordFlow(flow, 'b', 2000, 100); // overlaps the final second
    assert.equal(flow.snapshot().totals.activeDecodeTokensPerSecond, 100);
    assert.equal(flow.snapshot().models.find((item) => item.id === 'a').decodeTokensPerSecond, 50);
    clock += 3600_000; // idle time must not dilute the average
    recordFlow(flow, 'a', 9000, 80); // 8 seconds at 10 tok/s
    assert.equal(flow.snapshot().totals.activeDecodeTokensPerSecond, 28);
    assert.equal(flow.snapshot().models.find((item) => item.id === 'a').decodeTokensPerSecond, 30);
    flow.record({ model: 'buffered', stream: false, ok: true, durationMs: 5000, usage: { output_tokens: 9999 } });
    assert.equal(flow.snapshot().totals.activeDecodeTokensPerSecond, 28);
    assert.equal(flow.snapshot().totals.activeDecodeRateEstimated, false);
    assert.equal(flow.snapshot().totals.generationIntervals, undefined);

    const saved = flow.persistenceSnapshot();
    const resumed = createMetricsStore({ initialSnapshot: saved });
    assert.equal(resumed.snapshot().totals.activeDecodeTokensPerSecond, 28);
    clock += 86400_000;
    recordFlow(resumed, 'a', 2000, 50);
    assert.equal(resumed.snapshot({ period: 'today' }).totals.activeDecodeTokensPerSecond, 50);
    assert.equal(resumed.snapshot({ period: '7d' }).totals.activeDecodeTokensPerSecond, 30);
    assert.equal(resumed.snapshot({ period: 'all' }).totals.activeDecodeTokensPerSecond, 30);

    const legacy = createMetricsStore({
      initialSnapshot: {
        totals: { generationDurationMs: 2000, decodeTokens: 100, decodeSamples: 1 }
      }
    });
    assert.equal(legacy.snapshot().totals.activeDecodeTokensPerSecond, 50);
    assert.equal(legacy.snapshot().totals.activeDecodeRateEstimated, true);
    recordFlow(legacy, 'a', 2000, 20);
    assert.equal(legacy.snapshot().totals.activeDecodeTokensPerSecond, 40);
    assert.equal(createMetricsStore().snapshot().totals.activeDecodeTokensPerSecond, null);
  } finally {
    globalThis.Date = RealDate;
  }

  const rollingMetrics = createMetricsStore();
  rollingMetrics.record({
    id: 'conn_ok',
    route: '/v1/chat/completions',
    model: 'rolling-model',
    status: 200,
    ok: true,
    durationMs: 10
  });
  rollingMetrics.record({
    id: 'conn_error',
    route: '/v1/chat/completions',
    model: 'rolling-model',
    status: 500,
    ok: false,
    durationMs: 10,
    error: 'test failure'
  });
  const rollingSnapshot = rollingMetrics.snapshot();
  assert.equal(rollingSnapshot.rolling.short.requests, 2);
  assert.equal(rollingSnapshot.rolling.short.errors, 1);
  assert.equal(rollingSnapshot.rolling.minute.errors, 1);

  // Prefix-cache hit rate and active total tok/s (merged across overlapping requests).
  assert.deepEqual(
    metricUsageFromOpenAI({
      prompt_tokens: 1000,
      completion_tokens: 50,
      prompt_tokens_details: { cached_tokens: 750 }
    }),
    { input_tokens: 1000, output_tokens: 50, total_tokens: 1050, cached_tokens: 750 }
  );
  assert.equal(metricUsageFromOpenAI({ prompt_tokens: 100, completion_tokens: 10 }).cached_tokens, undefined);
  assert.equal(
    metricUsageFromOpenAI({ input_tokens: 500, output_tokens: 20, cache_read_input_tokens: 400 }).cached_tokens,
    400
  );

  const cacheClockReal = Date;
  let cacheClock = cacheClockReal.parse('2026-12-19T17:00:00Z');
  globalThis.Date = class extends cacheClockReal {
    constructor(...args) {
      super(...(args.length ? args : [cacheClock]));
    }
    static now() {
      return cacheClock;
    }
  };
  try {
    // Legacy history with untracked input tokens must not dilute tracked cacheHitRate.
    const cacheStore = createMetricsStore({
      initialSnapshot: {
        totals: { requests: 100, durationMs: 10_000, inputTokens: 500_000, outputTokens: 10_000, totalTokens: 510_000 }
      }
    });
    assert.equal(cacheStore.snapshot().totals.cacheHitRate, null);
    assert.equal(cacheStore.snapshot().totals.activeTotalRateEstimated, true);

    const fresh = createMetricsStore();
    fresh.record({
      model: 'sparkseek',
      route: '/v1/chat/completions',
      ok: true,
      stream: true,
      durationMs: 2000,
      firstContentMs: 500,
      lastContentMs: 2000,
      usage: { input_tokens: 10_000, output_tokens: 100, total_tokens: 10_100, cached_tokens: 8000 }
    });
    // Overlapping second request finishes at the same timestamp -> union active wall time is still 2.0s.
    fresh.record({
      model: 'sparkseek',
      route: '/v1/chat/completions',
      ok: true,
      stream: true,
      durationMs: 1000,
      firstContentMs: 200,
      lastContentMs: 1000,
      usage: { input_tokens: 10_000, output_tokens: 100, total_tokens: 10_100, cached_tokens: 6000 }
    });
    // Non-cache-reporting request does not dilute cacheTrackedInputTokens.
    fresh.record({
      model: 'external',
      route: '/v1/chat/completions',
      ok: true,
      stream: false,
      durationMs: 1000,
      usage: { input_tokens: 5000, output_tokens: 50, total_tokens: 5050 }
    });
    const snap = fresh.snapshot();
    assert.equal(snap.totals.cachedTokens, 14_000);
    assert.equal(snap.totals.cacheTrackedInputTokens, 20_000);
    assert.equal(snap.totals.cacheHitRate, 0.7);
    assert.equal(snap.totals.cacheHitPercent, 70);
    assert.equal(snap.totals.activeTotalTokensPerSecond, 12_625);
    assert.equal(snap.totals.activeTotalRateEstimated, false);
    assert.equal(snap.totals.requestIntervals, undefined);
    assert.equal(snap.rolling.minute.cacheHitPercent, 70);
    const sparkModel = snap.models.find((m) => m.id === 'sparkseek');
    assert.equal(sparkModel.cacheHitPercent, 70);
    assert.equal(sparkModel.activeTotalTokensPerSecond, 10_100);

    // Persisted snapshot restores cache hit and active total tok/s identically.
    const roundTrip = createMetricsStore({ initialSnapshot: fresh.persistenceSnapshot() });
    assert.equal(roundTrip.snapshot().totals.cacheHitPercent, 70);
    assert.equal(roundTrip.snapshot().totals.activeTotalTokensPerSecond, 12_625);
    assert.equal(roundTrip.snapshot({ period: 'today' }).totals.cacheHitPercent, 70);

    // Single-packet 0ms SSE burst must not spike the 10-request rolling decodeTokensPerSecond.
    const baselineRate = roundTrip.snapshot().models.find((m) => m.id === 'sparkseek').decodeTokensPerSecond;
    roundTrip.record({
      model: 'sparkseek',
      route: '/v1/chat/completions',
      ok: true,
      stream: true,
      durationMs: 100,
      firstContentMs: 100,
      lastContentMs: 100,
      usage: { input_tokens: 1000, output_tokens: 80, total_tokens: 1080, cached_tokens: 900 }
    });
    assert.equal(roundTrip.snapshot().models.find((m) => m.id === 'sparkseek').decodeTokensPerSecond, baselineRate);
  } finally {
    globalThis.Date = cacheClockReal;
  }
} finally {
  rmSync(root, { recursive: true, force: true });
}

console.log('metrics persistence tests passed');
