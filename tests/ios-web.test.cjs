const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const vm = require('node:vm');

test('reconciled history search has its UI controls and filters synthetic workouts', () => {
  const html = readFileSync('index.html', 'utf8');
  for (const id of ['historySearch', 'historyFrom', 'historyTo', 'historyType', 'historySort', 'historyClear', 'historyResultCount']) {
    assert.ok(html.includes(`id="${id}"`), `Missing ${id}`);
  }
  const app = readFileSync('app.js', 'utf8');
  const start = app.indexOf('function filterHistoryWorkouts(');
  const end = app.indexOf('function historyFilters(', start + 1);
  assert.ok(start >= 0 && end > start);
  const filter = vm.runInNewContext(`(${app.slice(start, end).trim()})`);
  const items = [
    { id: 'a', name: 'Upper A', date: '2026-11-01', type: 'Upper', score: 40 },
    { id: 'b', name: 'Upper B', date: '2026-11-03', type: 'Upper', score: 90 },
    { id: 'c', name: 'Lower A', date: '2026-11-02', type: 'Lower', score: 100 }
  ];
  assert.deepEqual(Array.from(filter(items,
    { query: '  UPPER ', from: '2026-11-01', type: 'Upper', sort: 'highest' },
    w => ({ score: w.score }), w => w.type), w => w.id), ['b', 'a']);
});
