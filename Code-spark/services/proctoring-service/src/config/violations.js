// src/config/violations.js
// Nguong vi pham AI proctoring — doc tu config/violation-thresholds.json.
// File nay la nguon su that duy nhat, dung chung voi Python AI service
// (ai-service/main.py doc cung file do).

const fs = require('fs');
const path = require('path');

const THRESHOLDS_PATH = path.resolve(__dirname, '../../config/violation-thresholds.json');

let cached = null;

function loadThresholds() {
  if (cached) {
    return cached;
  }

  try {
    cached = JSON.parse(fs.readFileSync(THRESHOLDS_PATH, 'utf-8'));
  } catch (error) {
    console.error(`[VIOLATIONS] Khong doc duoc ${THRESHOLDS_PATH}: ${error.message}`);
    cached = {};
  }

  return cached;
}

const thresholds = loadThresholds();

const severityConfig = thresholds.severity || {};
const eventTypeConfig = thresholds.eventTypes || {};
const autoActionConfig = thresholds.autoAction || {};

const SEVERITY_LEVELS = severityConfig.levels || ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const COUNTED_SEVERITIES = severityConfig.countedSeverities || ['MEDIUM', 'HIGH', 'CRITICAL'];
const HIGH_SEVERITIES = severityConfig.highSeverities || ['HIGH', 'CRITICAL'];
const DEFAULT_SEVERITY = severityConfig.default || 'MEDIUM';

const WARN_SEVERITIES = autoActionConfig.warnSeverities || ['MEDIUM', 'HIGH', 'CRITICAL'];
const AUTO_STOP_SEVERITIES = autoActionConfig.autoStopSeverities || ['HIGH', 'CRITICAL'];

/**
 * Chuan hoa severity ve chu in hoa.
 * Python AI tra 'low'/'medium'/'high'/'critical' hoac da viet hoa — luon tra ve uppercase.
 */
function normalizeSeverity(severity) {
  if (!severity) {
    return DEFAULT_SEVERITY;
  }
  const upper = String(severity).toUpperCase();
  return SEVERITY_LEVELS.includes(upper) ? upper : DEFAULT_SEVERITY;
}

/**
 * Severity mac dinh cua mot loai vi pham.
 */
function severityForEventType(eventType) {
  const entry = eventTypeConfig[eventType];
  return entry?.severity || DEFAULT_SEVERITY;
}

/**
 * Loai vi pham duoc luu vao proctoring_events.
 */
function isSavableEventType(eventType) {
  return eventTypeConfig[eventType]?.savable === true;
}

/**
 * Loai vi pham nghem trong duoc gui canh bao cho giam thi.
 */
function isSevereEventType(eventType) {
  return eventTypeConfig[eventType]?.severe === true;
}

/**
 * Mo ta tieng Viet cho loai vi pham.
 */
function describeEventType(eventType) {
  return eventTypeConfig[eventType]?.description || 'Phat hien hanh vi vi pham quy che thi';
}

/**
 * Danh sach tat ca loai vi pham bi luu.
 */
const SAVABLE_EVENT_TYPES = Object.keys(eventTypeConfig).filter(
  (eventType) => eventTypeConfig[eventType].savable
);

/**
 * Danh sach loai vi pham nghem trong.
 */
const SEVERE_EVENT_TYPES = Object.keys(eventTypeConfig).filter(
  (eventType) => eventTypeConfig[eventType].severe
);

module.exports = {
  THRESHOLDS_PATH,
  thresholds,
  SEVERITY_LEVELS,
  COUNTED_SEVERITIES,
  HIGH_SEVERITIES,
  DEFAULT_SEVERITY,
  WARN_SEVERITIES,
  AUTO_STOP_SEVERITIES,
  SAVABLE_EVENT_TYPES,
  SEVERE_EVENT_TYPES,
  normalizeSeverity,
  severityForEventType,
  isSavableEventType,
  isSevereEventType,
  describeEventType,
};
