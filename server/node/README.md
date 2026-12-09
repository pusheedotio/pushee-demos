# Brewly server demo: Node.js

A small CLI and webhook receiver that runs the Brewly coffee chain's pushes through [`@pushee/node`](https://github.com/pusheedotio/pushee-node). It reads the dummy data from [`../../data/brewly.json`](../../data/brewly.json).

## Prerequisites

- Node.js 20.12 or newer (for `process.loadEnvFile`)
- A Pushee project with a REST key (`sk_...`), a webhook endpoint and an identity secret
- The SDK in `.sdks/`: `@pushee/node` is not on npm yet, so run `scripts/fetch-sdks.sh` at the repo root first

## Install

```bash
cd server/node
npm install          # installs @pushee/node from ../../.sdks/pushee-node
```

## Configure

```bash
cp .env.example .env
```

| Variable | Used by |
| --- | --- |
| `PUSHEE_API_KEY` | every command that calls the API |
| `PUSHEE_WEBHOOK_SECRET` | `webhooks` (the endpoint's signing secret, shown once when you create it) |
| `PUSHEE_IDENTITY_SECRET` | `identity-hash` and `POST /identity-hash` (dashboard: project page, Identity verification) |
| `PORT` | `webhooks`, default `8787` |

Values already set in the environment win over `.env`.

## Run

```bash
node brewly.js --help
node brewly.js seed
node brewly.js send-user user_1001
node brewly.js send-segment "Gold members"
node brewly.js send-template prod_cold_brew
node brewly.js schedule
node brewly.js list 5 3                     # 5 per page, 3 pages
node brewly.js track user_1004
node brewly.js identity-hash user_1001
node brewly.js webhooks
node brewly.js cleanup
```

| Command | What it calls |
| --- | --- |
| `seed` | `users.updateAliases` (alias `email`), `subscribers.list({ external_id })` + `subscribers.updateTags`, `segments.list/create`, `templates.list/create`. Existing segments and templates (same name) are skipped |
| `send-user <external_id>` | `notifications.create` with `external_ids`, the "Order ready" text filled with the user's favourite drink and nearest store |
| `send-segment "<name>"` | `notifications.create` with the segment's `segment_id` and the matching campaign |
| `send-template [product_id]` | `notifications.create` with `template_id` of "Back in stock" to the 5 users |
| `schedule` | `notifications.create` with `schedule: { mode: 'local', time: '15:00', date: <tomorrow> }` to "Gold members" |
| `list [limit] [pages]` | `notifications.list` and `page.getNextPage()` (cursor pagination) |
| `track <external_id>` | `events.record` with `order_placed` (`order_id`, `total`, `items`) and `value` |
| `identity-hash <external_id>` | `identityHash` (no API call) |
| `webhooks` | `constructWebhookEvent` on the raw body; `POST /identity-hash` |
| `cleanup` | `segments.delete`, `templates.delete`, `users.updateAliases({ email: null })` |

### Webhooks

`node brewly.js webhooks` listens on `:8787`:

- `POST /webhooks` (any path except `/identity-hash`): checks `Pushee-Signature` against the raw body, logs `type id summary` and answers `204`; a bad or missing signature gets `400`.
- `POST /identity-hash` with `{"external_id": "user_1001"}` answers `{"hash": "..."}` for the mobile demos.

To receive real events, expose the port with a tunnel (for example `cloudflared tunnel --url http://localhost:8787`), add the public URL plus `/webhooks` as a webhook endpoint in the dashboard and put its secret in `PUSHEE_WEBHOOK_SECRET`. The dashboard's "Send test event" then shows up in the log.

## How Brewly maps onto Pushee

Every SPEC command is implemented; none had to be left out. A few things work differently from the dummy data's wording:

- **Users.** Pushee has no "create user" call: a user is everything under one external id (its devices and aliases). `seed` stores the email as an alias, which creates the user, and puts the Brewly tags on every device that already signed in with that external id. Devices appear once a mobile demo signs in as the user; run `seed` again afterwards.
- **Template variables.** Pushee templates have no per-send variables; their merge tags read the device's tags (`{{ tag.favorite_drink }}`). `seed` stores Brewly's `{{drink}}`, `{{store}}`, `{{product}}` and `{{product_id}}` as such merge tags with defaults. `send-template` passes the variables by sending `title` and `data` with the `template_id`: fields in the request replace the template's, the body comes from the template.
- **Segments.** A Brewly filter `{tag, relation: "=", value}` becomes the rule `{ field: 'tag:<tag>', op: 'eq', value }`.
- **Event properties** must be flat, so `items` is the number of items.
- **Schedule** uses local-time delivery: 15:00 tomorrow in each subscriber's own time zone.
- **cleanup** removes the segments, templates and email aliases. Device tags stay, because they belong to the devices and the mobile demos set the same tags.
- Sends to users without a device fail with a `422` on `targeting` ("No matching recipients"); the CLI prints the API error.
