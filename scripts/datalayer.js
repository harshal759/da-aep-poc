// Minimal data layer for the AEP proof of concept.
// window.dataLayer holds the data, window.updateDataLayer(updates) merges into it.
// custom-events.js waits for window._dataLayerReady before it fires page-view.

import { getMetadata } from './aem.js';

window._dataLayerQueue = window._dataLayerQueue || [];
window._dataLayerReady = false;
window._dataLayerUpdating = false;

let dataLayer = null;

function isObject(item) {
  return item && typeof item === 'object' && !Array.isArray(item);
}

function deepMerge(target, source) {
  const output = { ...target };
  Object.keys(source).forEach((key) => {
    output[key] = isObject(source[key]) && isObject(target[key])
      ? deepMerge(target[key], source[key])
      : source[key];
  });
  return output;
}

function publish() {
  window.dataLayer = dataLayer;
  document.dispatchEvent(new CustomEvent('dataLayerUpdated', { detail: { dataLayer } }));
}

function apply(updates, merge) {
  window._dataLayerUpdating = true;
  dataLayer = merge ? deepMerge(dataLayer, updates) : { ...dataLayer, ...updates };
  window._dataLayerUpdating = false;
  publish();
}

window.updateDataLayer = (updates, merge = true) => {
  if (!isObject(updates)) return;
  if (!window._dataLayerReady) {
    window._dataLayerQueue.push({ updates, merge });
    return;
  }
  apply(updates, merge);
};

function init() {
  const title = getMetadata('og:title') || document.title || '';
  dataLayer = {
    page: {
      title,
      name: title.toLowerCase(),
    },
  };
  window._dataLayerReady = true;
  publish();
  window._dataLayerQueue.splice(0).forEach(({ updates, merge }) => apply(updates, merge));
}

init();
