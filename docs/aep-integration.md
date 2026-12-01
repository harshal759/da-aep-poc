# AEP on a DA site: forms and Launch (POC summary)

A Document Authoring (DA) site can render an AEM Adaptive Form and send its events to AEP through Launch. Everything runs in the browser on the Edge Delivery site. DA only holds the page.

## How it works

1. A DA page has a `Form` block that holds one link: the AEM form's `model.json` on AEM Publish.
2. The form block (the Adobe Adaptive Forms block, copied from `secur-financial-mobile`) fetches that JSON and builds the form. The fields, the Rule Editor rules and the custom functions path all come from the JSON. The block runs the rules with its built-in rule engine.
3. Each field's `name` is its data layer path, for example `personalEmail.address` or `person.name.firstName`.
4. A rule on the Submit button calls the custom function `trackSubmit`. It validates the form, pushes the values into `window.dataLayer`, sets the identity, fires the Launch custom event (for example `create-account-submit`) and then submits.
5. A Launch rule listens for that event and sends it with the Web SDK to the datastream and AEP.

## What was added to this repo

| File | Purpose |
|---|---|
| `blocks/form/` | Adaptive Forms block with the rule engine, copied unchanged from `secur-financial-mobile` except `constant.js` |
| `blocks/form/constant.js` | `submitBaseUrl` set to the AEM Publish host |
| `blocks/form/functions.js` | Custom functions: `pushFormToDataLayer`, `setLaunchIdentity`, `fireLaunchEvent`, `setMobileEventType`, `trackWizard`, `trackSubmit` |
| `scripts/datalayer.js` | Minimal `window.dataLayer` and `window.updateDataLayer(updates)` |
| `scripts/custom-events.js` | `dispatchCustomEvent(name)`: fires a browser event with a data layer snapshot, queues it until Launch is ready, fires `page-view` |
| `scripts/form-data-layer.js` | Turns form values into data layer updates |
| `scripts/scripts.js` | Imports the data layer and starts the custom events after load |
| `head.html` | Launch loader (see below) |
| `drafts/form-poc.html` | Local test page only. `aem up` serves it. aem.page does not |

## Where the Launch script is

The Launch library is hosted by Adobe. This repo holds only its URL.

- `head.html` has an inline script. It fetches `/placeholders.json`, reads the `launch` key, loads that script, then sets `window._launchReady` and fires a `launchReady` event.
- There is no `placeholders` sheet in the DA site yet. Until a `launch` row exists, the loader uses the fallback constant `FALLBACK_LAUNCH_URL` in `head.html`. That is the Secur development property, so events go to the Secur datastream.
- Secur's repo loads Launch the same way. Events fired before Launch is ready are queued by `custom-events.js` and sent once it is.

## Authoring

- **AEM:** create the form in the Forms console (Blank Form, EDS). Name fields as data layer paths. Add the Submit rule. Set `customFunctionsPath` to `/blocks/form/functions.js`. Publish it. The test form is `/content/forms/af/create-account-aep-poc`.
- **DA:** add a `Form` block to a page and paste the model link as its content:
  `https://publish-p35437-e2207568.adobeaemcloud.com/content/forms/af/create-account-aep-poc/jcr:content/root/section/form.model.json`
- **Publish CORS:** the site's origin must be in the Publish CORS policy (`CORSPolicyImpl~da-demo-forms`). `da-aep-poc` was added in `mobile-app` on `dispatcher-cors-da-preview`, commit `bc0a981`, and deployed.

## Status

Working, checked on `localhost:3000/form-poc` and the live preview:
- The form renders from the Publish `model.json`.
- Typing fills the data layer under the right paths.
- `page-view` and `create-account-submit` fire and the Launch rules run.
- The values reached the AEP profile.

Not working: **submitting from aem.page to AEM Publish.** The Sling Referrer Filter rejects the POST (the Publish error log shows "Rejected referrer header for POST request to /adobe/forms/af/submit/…"). Localhost works because the filter allows loopback by default.

Ways to fix it:
1. Add `org.apache.sling.security.impl.ReferrerFilter.cfg.json` under `config.publish` in `mobile-app`, allowing the site's aem.page and aem.live hosts, and deploy. It replaces the built-in config and affects every site that posts to Publish.
2. For a POC only, post the form data from the browser to a public test endpoint instead. This skips AEM's submit action and its thank-you message.

The Forms Submission Service (spreadsheet action) was checked and does not fit: it needs the form definition on the DA site and an Adobe allowlist.

## AEP on non-form blocks (cards, hero and so on)

Use the same three steps for any block:
1. Update the data layer, for example the card id: `window.updateDataLayer({ ... })`.
2. Fire an event: `dispatchCustomEvent('card-click')`, on a click or when the block scrolls into view.
3. Add a Launch rule that listens for that event name and sends it with the Web SDK.

`secur-financial-mobile` already does this in many blocks (`cards.js`, `product-card.js`, `header.js`, `video.js`). To keep it light on DA, fire `page-view` from page metadata, add one delegated click listener in `scripts.js`, and use an `IntersectionObserver` for view events.
