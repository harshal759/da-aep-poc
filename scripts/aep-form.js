// AEP tracking for sheet-driven forms (no AEM Forms needed).
// Field names are data layer paths, for example personalEmail.address.
// The page author sets the event names as key/value rows in the Form block:
//   start-event | form-start
//   submit-event | create-account-submit
//   abandon-event | form-abandoned
//   thank-you | Thanks, your account was created.

import { toClassName } from './aem.js';
import { buildDataLayerUpdatesFromData } from './form-data-layer.js';
import { dispatchCustomEvent } from './custom-events.js';

/**
 * Reads the key/value rows of a block (rows without a link) into an object.
 * The keys are lower-cased and dashed, so "Start Event" becomes "start-event".
 */
export function readBlockConfig(block) {
  const config = {};
  [...block.children].forEach((row) => {
    if (row.querySelector('a')) return;
    const [keyCell, valueCell] = [...row.children];
    if (!keyCell || !valueCell) return;
    const key = toClassName(keyCell.textContent.trim());
    if (key) config[key] = valueCell.textContent.trim();
  });
  return config;
}

/** Stores the email so Launch and the Web SDK can identify the user. */
export function setLaunchIdentity(email) {
  const id = String(email || '').trim();
  if (!id) return false;
  const identity = JSON.stringify({ Email: [{ id, primary: true, authenticatedState: 'authenticated' }] });
  try {
    localStorage.setItem('com.adobe.reactor.dataElements.Identities', identity);
    sessionStorage.setItem('com.adobe.reactor.dataElements.Identity Map', identity);
    localStorage.setItem('com.adobe.reactor.dataElements.Profile - Email', id);
    // eslint-disable-next-line no-underscore-dangle
    window._satellite?.setVar?.('Profile - Email', id);
    return true;
  } catch (e) {
    return false;
  }
}

function pushFormValues(payload) {
  const updates = buildDataLayerUpdatesFromData(payload);
  if (updates && typeof window.updateDataLayer === 'function') window.updateDataLayer(updates);
}

/**
 * Wires a rendered form to the data layer and Launch.
 * @param {HTMLFormElement} form
 * @param {object} config the block's key/value rows
 * @param {Function} getPayload returns the form's values by field name
 * @returns {{ submit: Function }} call submit() once the form is valid, before posting it
 */
export function trackForm(form, config, getPayload) {
  const startEvent = config['start-event'];
  const submitEvent = config['submit-event'];
  const abandonEvent = config['abandon-event'];

  // keep the data layer current as people type
  const sync = () => pushFormValues(getPayload(form));
  form.addEventListener('input', sync);
  form.addEventListener('change', sync);

  let submitted = false;
  let abandoned = false;
  const abandon = () => {
    if (submitted || abandoned || !abandonEvent) return;
    abandoned = true;
    dispatchCustomEvent(abandonEvent);
  };
  window.addEventListener('pagehide', abandon);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') abandon();
  });

  if (startEvent) dispatchCustomEvent(startEvent);

  return {
    submit() {
      submitted = true;
      pushFormValues(getPayload(form));
      setLaunchIdentity(form.querySelector('input[type="email"]')?.value);
      if (submitEvent) dispatchCustomEvent(submitEvent);
    },
  };
}
