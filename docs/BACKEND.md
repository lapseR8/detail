# Server contract

Nothing here is deployed. Both apps already speak this format through files, so
a server only has to store and forward the same JSON. All times without an
offset are local to `timeZone`; times ending in `Z` are UTC.

## Scheduler (desktop) — `Authorization: Bearer <scheduler token>`

| Call | Purpose |
|---|---|
| `PUT /v1/orgs/{org}/weeks/{YYYY-MM-DD}` | Body: `detail.publish`. Reject a `version` that is not higher than the stored one with 409. |
| `GET /v1/orgs/{org}/requests?after={cursor}` | Returns `{ "envelopes": [detail.requests, …], "cursor": "…" }` |
| `POST /v1/orgs/{org}/requests/{id}/decision` | Body: `{ "status": "approved" \| "declined" }` |

## Employee (phone) — `Authorization: Bearer <device token>`

| Call | Purpose |
|---|---|
| `POST /v1/invites/redeem` | Body: `{ "code": "…" }`, no auth. Returns `{ "token": "…", "orgId": "…", "personId": "…" }`. One use, short expiry. |
| `GET /v1/me/weeks?from={YYYY-MM-DD}` | Returns `{ "weeks": [detail.publish, …], "decisions": [{ "id", "status" }] }` with `me` set |
| `POST /v1/me/requests` | Body: `detail.requests` |

Rules the server must enforce, because clients cannot be trusted to:

- The org and person come from the token, never from the body. Replace `orgId`
  and `personId` in incoming envelopes.
- An employee may only give up their own shift.
- Requests are append-only and keyed by `id`; a repeat is ignored.
- Store only hashes of tokens and invite codes. Rate-limit `redeem`.
- If the employer hides coworkers, filter `people` and `shifts` before sending.

## `detail.publish`

Built from an allow-list in `core/publish.js`. It never contains pay, contact
details, certifications, availability or time off.

    { "format": "detail.publish", "formatVersion": 1,
      "org": {"id","name"}, "product": {"id","name","accent"},
      "vocab": {"person","people","shift","area","position"},
      "title", "week": "2026-12-28", "timeZone": "America/Chicago",
      "version": 3, "publishedAt": "…Z", "me": null | personId,
      "people": [{"id","name","color"}], "areas": [{"id","name"}], "positions": [{"id","name"}],
      "shifts": [{"id","personId","start":"2026-12-28T07:00","end":"2026-12-28T15:00",
                  "positionId","areaId","details":[{"label","value"}]}] }

## `detail.requests`

    { "format": "detail.requests", "formatVersion": 1, "orgId", "personId", "sentAt",
      "requests": [ … ] }

Every request has `id` (6–64 of `A–Z a–z 0–9 _ -`), `type`, `createdAt` (UTC), `note`, plus:

- `timeOff`: `from`, `to` (dates, inclusive)
- `swap`: `shiftId`, `week`, `toPersonId` or null
- `availability`: `unavailable`, weekdays with 0 = Sunday
- `clock`: `event` (`in`/`out`), `at` (UTC), `shiftId` or null

Check-ins are informal. Selling this as a time clock brings wage-record and
privacy duties; get legal review first.
