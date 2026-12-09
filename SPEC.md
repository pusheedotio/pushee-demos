# Demo spec

Every demo is the same fictional business, **Brewly** (a coffee chain), so the
apps can be compared side by side. Dummy data lives in
[`data/brewly.json`](data/brewly.json); each demo embeds a copy of what it
needs (mobile apps cannot read the repo root at runtime).

## Configuration

No key is ever committed. Each demo reads:

| Demo kind | Setting | Where |
|-----------|---------|-------|
| Mobile | `PUSHEE_APP_KEY` (`pk_...`) | the platform's usual config spot (Info.plist / `local.properties` / `--dart-define` / `app.json` extra / `.env`), with a placeholder `pk_demo_replace_me` |
| Server | `PUSHEE_API_KEY` (REST key), `PUSHEE_WEBHOOK_SECRET`, `PUSHEE_IDENTITY_SECRET` | environment / `.env` (with `.env.example`) |

Without a real key the mobile apps still start and show the Brewly UI; SDK
calls fail gracefully and the status screen says why.

## Mobile demos — screens

1. **Onboarding / consent**: explains pushes, "Allow notifications" asks for
   the permission through the SDK, a consent toggle maps to the SDK's consent API.
2. **Menu**: product list from the dummy data. Opening a product sends
   `product_viewed`; "Add to cart" sends `added_to_cart` (`product_id`, `price`).
3. **Cart / checkout**: "Place order" sends `order_placed`
   (`order_id`, `total`, `items`) and bumps the `orders_count` tag.
4. **Account**: pick one of the 5 dummy users to "sign in" → SDK login /
   identify with `external_id`; sets tags `loyalty_tier`, `favorite_drink`,
   `city`; store picker sends `store_selected` and sets tag `store`.
   "Sign out" → SDK logout.
5. **Inbox**: the SDK's message center (built-in view if the SDK has one,
   otherwise a list built on the SDK's inbox API: read, delete, mark all read).
6. **In-app messages**: triggered/shown the way the SDK documents it.
7. **Status / debug**: subscriber id, push token present yes/no, permission
   state, consent state, last SDK error, last received notification payload.
8. **Deep links**: tapping a push with `brewly://products/<id>` opens that
   product; `brewly://orders/latest` opens the cart.

Use only what the SDK actually offers (read its README). Platform extras the
SDK has (Live Activities, notification service extension, rich media) are
wired in when the SDK documents them.

## Server demos — commands

Each server demo is a small CLI plus a tiny webhook receiver:

| Command | Does |
|---------|------|
| `seed` | upserts the 5 dummy users with their tags, creates the 3 segments and 2 templates (skips ones that exist) |
| `send-user <external_id>` | sends an "order ready" push to one user |
| `send-segment <segment name>` | sends the matching campaign from the dummy data to a segment |
| `send-template` | sends the "Back in stock" template with variables |
| `schedule` | schedules the happy-hour campaign for tomorrow 15:00 |
| `list` | lists recent notifications with delivery / open stats, using pagination |
| `track <external_id>` | records a server-side `order_placed` event |
| `identity-hash <external_id>` | prints the identity-verification hash |
| `webhooks` | starts an HTTP server on `:8787` that verifies signatures and logs events; also `POST /identity-hash` returning `{hash}` for mobile demos |
| `cleanup` | deletes everything `seed` created |

Only call methods the SDK exposes; if a resource is missing in an SDK, leave
the command out and say so in the demo README.

## Rules

- Smallest working app per platform; no extra libraries beyond the SDK and
  what the platform template brings.
- One `README.md` per demo: prerequisites, install, configure, run.
- SDKs come from the public registry when live (pub.dev, Packagist, Go proxy,
  SwiftPM, UPM git URL, Cordova git URL, pip git URL), otherwise from
  `.sdks/` populated by `scripts/fetch-sdks.sh`.
