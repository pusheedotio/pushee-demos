# Brewly server demo: Go

A small CLI and webhook receiver that runs the Brewly coffee chain's pushes through [`github.com/pusheedotio/pushee-go`](https://github.com/pusheedotio/pushee-go) v1.1.0. Standard library only otherwise. It reads the dummy data from [`../../data/brewly.json`](../../data/brewly.json), so run it from `server/go`.

## Prerequisites

- Go 1.21 or newer
- A Pushee project with a REST key (`sk_...`), a webhook endpoint and an identity secret

## Install

```bash
cd server/go
go build -o brewly .     # fetches pushee-go v1.1.0 from the Go proxy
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
./brewly --help                  # or: go run . --help
./brewly seed
./brewly send-user user_1001
./brewly send-segment "Gold members"
./brewly send-template prod_cold_brew
./brewly schedule
./brewly list 5 3                # 5 per page, 3 pages
./brewly track user_1004
./brewly identity-hash user_1001
./brewly webhooks
./brewly cleanup
```

| Command | What it calls |
| --- | --- |
| `seed` | `Users.UpdateAliases` (alias `email`), `Subscribers.Iter` with `ExternalID` + `Subscribers.UpdateTags`, `Segments.List/Create`, `Templates.List/Create`. Existing segments and templates (same name) are skipped |
| `send-user <external_id>` | `Notifications.Create` with `ExternalIDs`, the "Order ready" text filled with the user's favourite drink and nearest store |
| `send-segment "<name>"` | `Notifications.Create` with the segment's `SegmentID` and the matching campaign |
| `send-template [product_id]` | `Notifications.Create` with `TemplateID` of "Back in stock" to the 5 users |
| `schedule` | `Notifications.Create` with `pushee.ScheduleLocal("15:00", <tomorrow>)` to "Gold members" |
| `list [limit] [pages]` | `Notifications.List` and again with `Cursor: *page.NextCursor` (cursor pagination) |
| `track <external_id>` | `Events.Record` with `order_placed` (`order_id`, `total`, `items`) and `Value` |
| `identity-hash <external_id>` | `pushee.IdentityHash` (no API call) |
| `webhooks` | `pushee.ConstructWebhookEvent` on the raw body; `POST /identity-hash` |
| `cleanup` | `Segments.Delete`, `Templates.Delete`, `Users.UpdateAliases` with `{"email": nil}` |

### Webhooks

`./brewly webhooks` listens on `:8787`:

- `POST /webhooks` (any path except `/identity-hash`): checks `Pushee-Signature` against the raw body, logs `type id summary` and answers `204`; a bad or missing signature gets `400`.
- `POST /identity-hash` with `{"external_id": "user_1001"}` answers `{"hash": "..."}` for the mobile demos.

To receive real events, expose the port with a tunnel (for example `cloudflared tunnel --url http://localhost:8787`), add the public URL plus `/webhooks` as a webhook endpoint in the dashboard and put its secret in `PUSHEE_WEBHOOK_SECRET`. The dashboard's "Send test event" then shows up in the log.

## How Brewly maps onto Pushee

Every SPEC command is implemented; none had to be left out. A few things work differently from the dummy data's wording:

- **Users.** Pushee has no "create user" call: a user is everything under one external id (its devices and aliases). `seed` stores the email as an alias, which creates the user, and puts the Brewly tags on every device that already signed in with that external id. Devices appear once a mobile demo signs in as the user; run `seed` again afterwards.
- **Template variables.** Pushee templates have no per-send variables; their merge tags read the device's tags (`{{ tag.favorite_drink }}`). `seed` stores Brewly's `{{drink}}`, `{{store}}`, `{{product}}` and `{{product_id}}` as such merge tags with defaults. `send-template` passes the variables by sending `Title` and `Data` with the `TemplateID`: fields in the request replace the template's, the body comes from the template.
- **Segments.** A Brewly filter `{tag, relation: "=", value}` becomes `pushee.SegmentRule{Field: "tag:<tag>", Op: "eq", Value: ...}`.
- **Event properties** must be flat, so `items` is the number of items.
- **Schedule** uses local-time delivery: 15:00 tomorrow in each subscriber's own time zone.
- **cleanup** removes the segments, templates and email aliases. Device tags stay, because they belong to the devices and the mobile demos set the same tags.
- Sends to users without a device fail with a `422` on `targeting` ("No matching recipients"); the CLI prints the API error.
- The binary is called `brewly` (ignored by `.gitignore`).
