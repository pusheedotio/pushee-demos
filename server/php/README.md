# Brewly x Pushee: PHP SDK demo

A small CLI (`brewly.php`) and a webhook receiver (`webhook.php`) for the fictional coffee chain
Brewly, built on [`pushee/pushee-php`](https://packagist.org/packages/pushee/pushee-php). The dummy
data comes from [`../../data/brewly.json`](../../data/brewly.json).

## Prerequisites

- PHP 8.2+ and Composer
- A Pushee project with a REST key (`sk_...`); for `webhooks` a webhook endpoint and its signing
  secret, for `identity-hash` the project's identity secret

## Install

```bash
composer install
```

## Configure

```bash
cp .env.example .env
```

| Variable | Used by |
| --- | --- |
| `PUSHEE_API_KEY` | every command that calls Pushee |
| `PUSHEE_WEBHOOK_SECRET` | `webhooks` (signature check) |
| `PUSHEE_IDENTITY_SECRET` | `identity-hash`, `POST /identity-hash` |

Real environment variables win over `.env`.

## Run

```bash
php brewly.php                                  # list of commands
php brewly.php seed
php brewly.php send-user user_1001
php brewly.php send-segment "Hamburg regulars"
php brewly.php send-template                    # optional product id, default prod_beans_ethiopia
php brewly.php schedule
php brewly.php list                             # optional number of pages, default 2
php brewly.php track user_1002
php brewly.php identity-hash user_1001
php brewly.php webhooks                         # same as: php -S 0.0.0.0:8787 webhook.php
php brewly.php cleanup
```

| Command | What it does with the SDK |
| --- | --- |
| `seed` | Per user: `users->updateAliases` (alias `brewly_email`), `emailContacts->create` (upserts by address, tags as fields), and `subscribers->lookup` + `subscribers->updateTags` for the user's devices. Then `segments->create` and `templates->create` for the names that do not exist yet |
| `send-user` | `notifications->create` to `external_ids`, the "Order ready" text filled with the user's favourite drink and city store, with an idempotency key |
| `send-segment` | Looks the segment up by name and sends the campaign whose `segment` matches with `segment_id` |
| `send-template` | `notifications->create` with the saved "Back in stock" `template_id`, overriding `title` and `data.url` with the product, to the 5 dummy users |
| `schedule` | The happy-hour campaign to "Gold members" with `schedule: {mode: local, date: tomorrow, time: 15:00}` (15:00 in each subscriber's time zone) |
| `list` | `notifications->list(['limit' => 10])` and `Page::next()` for the following pages: status, recipients, sent, received, opened, clicked |
| `track` | `events->record` of an `order_placed` event (`order_id`, `total`, `items`, `value`) |
| `identity-hash` | `Identity::hash` (no API call) |
| `webhooks` | `Webhook::constructEvent` on `POST /webhook` (also `POST /`), logs each event to the console; `POST /identity-hash` with `{"external_id": "..."}` answers `{"hash": "..."}` for the mobile demos |
| `cleanup` | Deletes the seeded templates, segments and email contacts, removes the alias and the seeded device tags. Devices stay: they belong to the apps |

Point a Pushee webhook endpoint at `https://<your tunnel>/webhook` (for example through
`cloudflared` or `ngrok` to port 8787).

### Notes

- **Users**: push devices are registered by the apps, never over REST. `seed` therefore tags the
  devices that already carry a dummy external id (sign in as the user in a mobile demo first, then
  run `seed` again) and stores what can exist without a device: an alias and an email contact.
- **Template variables**: Pushee templates have no variables of their own. `seed` stores the
  `{{drink}}`-style placeholders as merge tags with defaults (`{{ tag.drink | default: "coffee" }}`),
  and `send-template` fills them for one product by sending `title` and `data.url` next to
  `template_id` (fields sent with a template replace the template's).
- **`POST /identity-hash`** answers for any external id. That is fine for a local demo only: a real
  server hands out the hash for the signed-in user alone.

Quick local check of the webhook route without Pushee (with `PUSHEE_WEBHOOK_SECRET=whsec_test123`):

```bash
BODY='{"id":"evt_1","type":"notification.sent","created_at":"2026-12-09T12:00:00Z","project_id":"p","data":{}}'
SIG=$(php -r 'require "vendor/autoload.php"; echo Pushee\Webhook::sign($argv[1], "whsec_test123");' "$BODY")
curl -i -X POST localhost:8787/webhook -H "Pushee-Signature: $SIG" --data-binary "$BODY"   # 204
```
