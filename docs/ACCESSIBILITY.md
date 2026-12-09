# Accessibility checklist

- [x] One page heading and one main landmark in the signed-in shells, sign-in, loading and error views. Skip links move focus to the corresponding main landmark.
- [x] Admin navigation lives in the sidebar. The mobile menu, workspace search and admin dialogs keep keyboard focus inside, close with Escape and restore focus.
- [x] Form controls have labels and visible keyboard focus. Field validation connects messages with `aria-describedby`, announces updates and uses text alongside color.
- [x] Field screens reflow to 320px. Field form controls, photo buttons and the bottom navigation use 44px touch targets.
- [x] Data tables use captions and scoped headers. The calendar has native table markup. KPI charts have equivalent data in a table or a labelled list.
- [x] Evidence images use the metadata available to the web app. Animation follows the reduced-motion preference.

## Run the checks

Start the local stack against Postgres and Azurite. See the [README](../README.md) for the environment variables and start-up commands. Populate the development database, then run the web and browser checks.

```sh
npm run db:seed
npm run db:seed:demo
npm run db:seed:5roles -w @nirman/api
npx playwright install chromium
npm run typecheck
npm run lint
npm test -w @nirman/web
npx tsc -p e2e
npm run test:e2e -- a11y.spec.ts --reporter=list
```

The browser suite scans all five role surfaces and sign-in with axe WCAG 2.2 A/AA tags and best-practice rules. It also exercises skip links, validation, dialog focus and the field layout. Set `E2E_BASE_URL` if the web app uses an address other than `http://localhost:3000`.

## Integration checks

- Repeat the contrast audit once U2’s dark palette is merged. The suite runs with both color-scheme preferences. The checked-out theme displays the light palette in both.
- Add descriptions for the content of evidence photos when captions or filenames give too little context. The evidence stored today does not consistently include a photo description.
- Verify live announcements and reading order with a screen reader on desktop and on a phone. Axe and the keyboard checks cover only part of WCAG 2.2 AA.
