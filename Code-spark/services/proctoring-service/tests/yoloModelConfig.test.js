// Unit test for YOLO weights resolution (TDD RED first).
const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveWeightsConfig } = require('../src/services/yoloModelConfig');

test('env unset -> fallback mode without custom weights', () => {
  const result = resolveWeightsConfig(undefined, '/safe/base.pt');
  assert.equal(result.enabled, false);
  assert.equal(result.weights, null);
  assert.equal(result.fallback, true);
});

test('env set -> custom weights forwarded to AI service', () => {
  const result = resolveWeightsConfig('/models/yolo_best.pt', '/safe/base.pt');
  assert.equal(result.enabled, true);
  assert.equal(result.weights, '/models/yolo_best.pt');
  assert.equal(result.fallback, false);
});
