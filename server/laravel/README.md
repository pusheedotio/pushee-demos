# Brewly x Pushee: Laravel demo

A Laravel 13 app for the fictional coffee chain Brewly, built on
[`pushee/laravel`](https://packagist.org/packages/pushee/laravel): artisan commands, an `OrderReady`
notification through the package's `pushee` channel, the package's verified webhook route with a
listener, and `POST /identity-hash` for the mobile demos. The dummy data is read from
[`../../data/brewly.json`](../../data/brewly.json); the 5 dummy users live in a local SQLite
`users` table.

## Prerequisites

- PHP 8.3+ and Composer (for example through Laravel Herd)
- A Pushee project with a REST key (`sk_...`); for webhooks an endpoint and its signing secret, for
  identity hashes the project's identity secret

## Install

```bash
composer run setup   # composer install, .env, app key, SQLite database, migrations + the 5 users
```

No frontend build: the Vite / npm scaffolding of the template is removed.

## Configure

In `.env`, or as environment variables (they win over `.env`, also for `brewly:webhooks`):

| Variable | Used by |
| --- | --- |
| `PUSHEE_API_KEY` | every command that calls Pushee, the `pushee` channel |
| `PUSHEE_WEBHOOK_SECRET` | the webhook route (comma separated for several endpoints) |
| `PUSHEE_IDENTITY_SECRET` | `brewly:identity-hash`, `POST /identity-hash` |
| `PUSHEE_WEBHOOK_PATH` | `webhook`: turns the package's route on at `POST /webhook` |

## Run

```bash
php artisan brewly:seed
php artisan brewly:send-user user_1001
php artisan brewly:send-segment "Hamburg regulars"
php artisan brewly:send-template                # optional product id, default prod_beans_ethiopia
php artisan brewly:schedule
php artisan brewly:list --pages=2
php artisan brewly:track user_1002
php artisan brewly:identity-hash user_1001
php artisan brewly:webhooks                     # php artisan serve on 0.0.0.0:8787
php artisan brewly:cleanup
```

| Command / piece | What it uses |
| --- | --- |
| `brewly:seed` | Upserts the local users (`DatabaseSeeder`), then per user `Pushee::users()->updateAliases` (alias `email`), `Pushee::emailContacts()->create` (upserts by address, tags as fields) and `subscribers()->lookup` + `updateTags` for the user's devices; `segments()->create` and `templates()->create` for the names that do not exist yet |
| `brewly:send-user` | `$user->notify(new OrderReady(...))`: `app/Notifications/OrderReady.php` builds a `PusheeMessage`, `User::routeNotificationForPushee()` routes it to the external id, the package derives the idempotency key |
| `brewly:send-segment` | `Pushee::send(PusheeMessage::create(...)->toSegment($id))` with the campaign whose `segment` matches |
| `brewly:send-template` | `PusheeMessage::create($title)->template($id)` with the product's title and link, to the 5 dummy users |
| `brewly:schedule` | The happy-hour campaign to "Gold members" with `sendAtLocalTime('15:00', tomorrow)` (15:00 in each subscriber's time zone) |
| `brewly:list` | `Pushee::notifications()->list(['limit' => 10])` and `Page::next()`: status, recipients, sent, received, opened, clicked |
| `brewly:track` | `Pushee::events()->record` of an `order_placed` event (`order_id`, `total`, `items`, `value`) |
| `brewly:identity-hash` | `Pushee::identityHash()` (no API call) |
| `POST /webhook` | The package's route (`PUSHEE_WEBHOOK_PATH`): verifies `Pushee-Signature` (400 otherwise), skips event ids seen in the last 2 days, dispatches `PusheeWebhookReceived`. `app/Listeners/LogPusheeWebhook.php` logs each event to `storage/logs/laravel.log` |
| `POST /identity-hash` | `routes/api.php`: `{"external_id": "user_1001"}` answers `{"hash": "..."}` |
| `brewly:cleanup` | Deletes the seeded templates, segments and email contacts, removes the alias. Devices and their tags stay: they belong to the apps |

Watch the webhook log with `tail -f storage/logs/laravel.log` (or `php artisan pail`). Point a
Pushee webhook endpoint at `https://<your tunnel>/webhook` (for example `cloudflared` or `ngrok` to
port 8787).

### Notes

- **Users**: push devices are registered by the apps, never over REST. `brewly:seed` tags the devices
  that already carry a dummy external id (sign in as the user in a mobile demo first, then seed
  again) and stores what can exist without a device: an alias and an email contact.
- **Template variables**: Pushee templates have no variables of their own. `brewly:seed` stores the
  `{{drink}}`-style placeholders as merge tags with defaults (`{{ tag.drink | default: "coffee" }}`);
  `brewly:send-template` fills them for one product by sending the title and link next to the
  template id (fields sent with a template replace the template's).
- **Deep links** go into `data.url` (`->url($link, key: 'url')`), the same as the other server demos;
  the Pushee SDKs open an absolute `data.url` on a tap when there is no `launch_url`.
- **`POST /identity-hash`** answers for any external id. Fine for a local demo only: a real app
  serves it behind its auth, for the signed-in user alone.

Quick local check of the webhook route without Pushee (with `PUSHEE_WEBHOOK_SECRET=whsec_test123`):

```bash
BODY='{"id":"evt_1","type":"notification.sent","created_at":"2026-12-09T12:00:00Z","project_id":"p","data":{}}'
SIG=$(php -r 'require "vendor/autoload.php"; echo Pushee\Webhook::sign($argv[1], "whsec_test123");' "$BODY")
curl -i -X POST localhost:8787/webhook -H "Pushee-Signature: $SIG" --data-binary "$BODY"   # 204
```
