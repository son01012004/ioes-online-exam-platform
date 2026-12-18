// Resolve YOLO_CUSTOM_WEIGHTS with safe fallback when the value is absent.
function resolveWeightsConfig(customWeights, baseWeights) {
  const trimmed = typeof customWeights === 'string' ? customWeights.trim() : null;
  return {
    enabled: Boolean(trimmed),
    weights: trimmed || null,
    fallback: !trimmed,
    baseWeights,
  };
}

module.exports = { resolveWeightsConfig };
