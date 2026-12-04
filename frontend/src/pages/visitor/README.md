# visitor portal

Public visitor website / PWA for UC-01 Normal Visitor, on mock data (`src/mock/visitor.js`, `src/mock/visitorApi.js`).

- `/visit` Welcome
- `/visit/register` 5-step wizard: verify mobile (OTP), visit and location, your details (live photo), host and visit, review and submit
- `/visit/pass` My Pass: status card per master doc section 15; QR only when APPROVED / PASS_ISSUED

The form is drawn from the location policy. Unconfirmed choices are marked `ASSUMPTION (Qn)` in the code, matching the open questions in the Visitor Page Plan.
Mock OTP in dev: 123456. A "Mock only, preview status" picker on My Pass (dev builds only) lets you see each status.
