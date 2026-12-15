# Roadmap

## Done
- [x] Friendly sign-in, page, report and action errors with retry/sign-in recovery options; verified live paused-service 503 and form retry in the browser, six tests passing.
- [x] Demo video on the home page — 32s clip filmed inside the app (upload → reports → saving tips), embedded under the hero, autoplaying muted and looping.
- [x] User report "I uploaded a statement, nothing's happening" — the file was read but never saved. Statement-reading code restored to its real version, and a real upload on the account imported 98 transactions with reports rendering; the sample data used for the clip has been removed again.

## Waiting on the user
- [ ] Restore sign-in availability — hosted database is paused; requires user to resume Lovable Cloud. Successful authenticated sign-in cannot be verified until resumed.
- [ ] Re-upload a real statement to confirm it now lands (account is back to empty).
