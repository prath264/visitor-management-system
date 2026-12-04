# Host portal

Built from the Host Dashboard Plan (master document sections 16–18), first release.
Runs on mock data: `src/mock/host.js` and the mock API in `src/mock/hostApi.js`.

| Route | Screen |
| --- | --- |
| `/host` | Home: 4 stat cards, "Needs your decision" (oldest first), today's visitors |
| `/host/approvals` | My Approvals: Pending / Approved / Rejected / All, search, date range |
| `/host/visits` | My Visitors: visit history with status filters, search, date range |
| `/host/settings` | Alert settings (linked from Home) |
| `?request=VR-…` on any host page | Opens the request detail panel (also the email link target) |

Rules built in: Approve has a confirm step and goes straight to `APPROVED` (no security step, D3).
Reject needs a REJ code, and REJ-15 Other needs remarks. No Undo.
Cancel and reschedule need a reason and are only offered before the visit starts.
Lists refresh every 60 seconds. Email only, no WhatsApp wording.

## Assumptions (open questions Q1–Q7 in the plan, using its recommendations)

Search the code for `ASSUMPTION` to find each one.

- **Q1** A decision can't be changed from the UI. Changing it later will be a separate audited action (not built).
- **Q2** The email button doesn't approve without sign-in. It opens `/host/approvals?request=<id>` after SSO.
- **Q3** A pending request is flagged for reception follow-up after 2 hours (`FOLLOW_UP_AFTER_MIN`).
- **Q4** No delegation in phase 1.
- **Q5** Hosts see the visitor's live photo in the detail panel (initials until photos exist).
- **Q6** No Invite button (pre-invite stays parked).
- **Q7** Hosts can cancel an approved visit with a reason; the pass is revoked.
- Not in the plan: a host's own reschedule counts as their approval, so it goes to security (when
  needed) or straight to a new pass, rather than back to the same host.
