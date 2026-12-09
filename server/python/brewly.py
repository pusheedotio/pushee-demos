#!/usr/bin/env python3
"""Brewly server demo for the Pushee Python SDK: one CLI, one tiny webhook receiver."""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import NoReturn

import pushee

HERE = Path(__file__).resolve().parent
BREWLY = json.loads((HERE / "../../data/brewly.json").read_text(encoding="utf-8"))


def load_dotenv(path: Path) -> None:
    """Reads KEY=value lines from .env without overriding the real environment."""
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip("'\""))


load_dotenv(HERE / ".env")


# --- Brewly data helpers -----------------------------------------------------------------------------------------


def fail(message: str) -> NoReturn:
    print(message, file=sys.stderr)
    sys.exit(1)


def env(name: str) -> str:
    return os.environ.get(name) or fail("%s is not set (copy .env.example to .env)." % name)


def user(external_id: str) -> dict:
    for u in BREWLY["users"]:
        if u["external_id"] == external_id:
            return u
    fail("Unknown user %s. Known: %s" % (external_id, ", ".join(u["external_id"] for u in BREWLY["users"])))


def product(product_id: str):
    return next((p for p in BREWLY["products"] if p["id"] == product_id), None)


def store_for(u: dict) -> dict:
    return next((s for s in BREWLY["stores"] if s["city"] == u["tags"]["city"]), BREWLY["stores"][0])


def template(name: str) -> dict:
    return next(t for t in BREWLY["templates"] if t["name"] == name)


def same_name(a: str, b: str) -> bool:
    return a.lower() == b.lower()


PLACEHOLDER = re.compile(r"\{\{(\w+)\}\}")


def render(text: str, variables: dict) -> str:
    """Fills Brewly's {{placeholders}} on our side."""
    return PLACEHOLDER.sub(lambda m: str(variables.get(m.group(1), "")), text)


# Pushee has no per-send template variables: templates use merge tags that read the device's tags.
# Brewly placeholders map to tags like this when a template is stored.
MERGE_TAGS = {
    "drink": '{{ tag.favorite_drink | default: "coffee" }}',
    "store": '{{ tag.store | default: "your Brewly" }}',
    "product": '{{ tag.product | default: "Your favourite" }}',
    "product_id": "{{ tag.product_id }}",
}


def to_merge_tags(text: str) -> str:
    return PLACEHOLDER.sub(lambda m: MERGE_TAGS.get(m.group(1), m.group(0)), text)


# Brewly's {tag, relation, value} filter becomes a Pushee segment rule.
OPS = {"=": "eq", "!=": "neq", ">": "gt", "<": "lt"}


def to_definition(f: dict) -> dict:
    return {"match": "all", "rules": [{"field": "tag:" + f["tag"], "op": OPS.get(f["relation"], "eq"), "value": f["value"]}]}


# --- Commands ----------------------------------------------------------------------------------------------------

_client = None


def client() -> pushee.Pushee:
    global _client
    if _client is None:
        _client = pushee.Pushee()  # reads PUSHEE_API_KEY
    return _client


def cmd_seed(_args) -> None:
    for u in BREWLY["users"]:
        # A Pushee user is "everything under one external id": aliases can be set before any device exists.
        client().users.update_aliases(u["external_id"], {"email": u["email"]})
        # Tags live on devices. Tag every device that already signed in as this user.
        devices = 0
        for s in client().subscribers.iterate(external_id=u["external_id"], limit=100):
            client().subscribers.update_tags(s["id"], u["tags"])
            devices += 1
        hint = "" if devices else " (sign in from a mobile demo to get one)"
        print("user %s: alias email set, tags on %d device(s)%s" % (u["external_id"], devices, hint))

    segments = client().segments.list()
    for s in BREWLY["segments"]:
        existing = next((x for x in segments if same_name(x["name"], s["name"])), None)
        if existing:
            print('segment "%s" exists (%s)' % (s["name"], existing["id"]))
            continue
        created = client().segments.create(name=s["name"], definition=to_definition(s["filter"]))
        print('segment "%s" created (%s)' % (s["name"], created["id"]))

    templates = client().templates.list()
    for t in BREWLY["templates"]:
        existing = next((x for x in templates if same_name(x["name"], t["name"])), None)
        if existing:
            print('template "%s" exists (%s)' % (t["name"], existing["id"]))
            continue
        created = client().templates.create(
            name=t["name"],
            title=to_merge_tags(t["title"]),
            body=to_merge_tags(t["body"]),
            data={"url": to_merge_tags(t["url"])},
        )
        print('template "%s" created (%s)' % (t["name"], created["id"]))


def cmd_send_user(args) -> None:
    u = user(args.external_id)
    drink = (product("prod_" + u["tags"]["favorite_drink"]) or {"name": "coffee"})["name"]
    t = template("Order ready")
    variables = {"drink": drink, "store": store_for(u)["name"]}
    n = client().notifications.create(
        title=render(t["title"], variables),
        body=render(t["body"], variables),
        data={"url": t["url"]},
        external_ids=[u["external_id"]],
    )
    print_notification("sent", n)


def cmd_send_segment(args) -> None:
    name = " ".join(args.segment)
    campaign = next((c for c in BREWLY["campaigns"] if same_name(c["segment"], name)), None)
    if campaign is None:
        fail('No campaign for segment "%s". Known: %s' % (name, ", ".join(c["segment"] for c in BREWLY["campaigns"])))
    segment = find_segment(campaign["segment"])
    n = client().notifications.create(
        title=campaign["title"], body=campaign["body"], data={"url": campaign["url"]}, segment_id=segment["id"]
    )
    print_notification("sent", n)


def cmd_send_template(args) -> None:
    p = product(args.product_id) or fail("Unknown product %s" % args.product_id)
    stored = next((x for x in client().templates.list() if same_name(x["name"], "Back in stock")), None)
    if stored is None:
        fail('Template "Back in stock" not found. Run seed first.')
    # The variables: title and data replace the template's; the body comes from the template.
    t = template("Back in stock")
    variables = {"product": p["name"], "product_id": p["id"]}
    n = client().notifications.create(
        template_id=stored["id"],
        title=render(t["title"], variables),
        data={"url": render(t["url"], variables)},
        external_ids=[u["external_id"] for u in BREWLY["users"]],
    )
    print_notification("sent", n)


def cmd_schedule(_args) -> None:
    campaign = BREWLY["campaigns"][0]  # Happy hour
    segment = find_segment(campaign["segment"])
    tomorrow = (datetime.now(timezone.utc).date() + timedelta(days=1)).isoformat()
    n = client().notifications.create(
        title=campaign["title"],
        body=campaign["body"],
        data={"url": campaign["url"]},
        segment_id=segment["id"],
        schedule={"mode": "local", "time": "15:00", "date": tomorrow},
    )
    print_notification("scheduled for %s 15:00 local time" % tomorrow, n)


def cmd_list(args) -> None:
    page = client().notifications.list(limit=args.limit)
    for i in range(1, args.pages + 1):
        print("-- page %d" % i)
        for n in page:
            print(
                '%s  %-9s  recipients %s  sent %d  received %d  opened %d  clicked %d  "%s"'
                % (
                    n["id"], n["status"], n.get("recipient_count") if n.get("recipient_count") is not None else "-",
                    n["sent_count"], n["received_count"], n["opened_count"], n["clicked_count"], n["title"],
                )
            )
        if not page.has_more:
            print("-- no more pages")
            return
        page = client().notifications.list(limit=args.limit, cursor=page.next_cursor)


def cmd_track(args) -> None:
    u = user(args.external_id)
    items = [product("prod_" + u["tags"]["favorite_drink"]) or BREWLY["products"][0], product("prod_croissant")]
    total = round(sum(p["price"] for p in items), 2)
    order_id = "ord_%d" % int(time.time() * 1000)
    result = client().events.record([
        {
            "name": "order_placed",
            "external_id": u["external_id"],
            "properties": {"order_id": order_id, "total": total, "items": len(items)},
            "value": total,
        }
    ])
    print("order_placed %s (%s %s) for %s: recorded %d" % (order_id, total, BREWLY["app"]["currency"], u["external_id"], result["recorded"]))


def cmd_identity_hash(args) -> None:
    print(pushee.identity_hash(args.external_id, env("PUSHEE_IDENTITY_SECRET")))


class WebhookHandler(BaseHTTPRequestHandler):
    secret = ""

    def _send(self, status: int, body=None) -> None:
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        payload = b"" if body is None else json.dumps(body).encode()
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_OPTIONS(self) -> None:  # noqa: N802
        self._send(204)

    def do_GET(self) -> None:  # noqa: N802
        self._send(404, {"error": "POST /webhooks or POST /identity-hash"})

    def do_POST(self) -> None:  # noqa: N802
        raw = self.rfile.read(int(self.headers.get("Content-Length") or 0))  # the raw bytes: verify before parsing

        if self.path == "/identity-hash":
            try:
                external_id = json.loads(raw or b"{}").get("external_id")
            except (ValueError, AttributeError):
                external_id = None
            if not isinstance(external_id, str) or not external_id:
                return self._send(422, {"error": 'Send {"external_id": "..."}'})
            identity_secret = os.environ.get("PUSHEE_IDENTITY_SECRET")
            if not identity_secret:
                return self._send(500, {"error": "PUSHEE_IDENTITY_SECRET is not set"})
            return self._send(200, {"hash": pushee.identity_hash(external_id, identity_secret)})

        try:
            event = pushee.construct_event(raw, self.headers.get("Pushee-Signature"), self.secret)
        except pushee.WebhookSignatureError as error:
            print("%s  rejected: %s" % (now(), error), flush=True)
            return self._send(400, {"error": "invalid signature"})
        print("%s  %s  %s  %s" % (now(), event["type"], event["id"], summary(event)), flush=True)
        self._send(204)

    def log_message(self, *_args) -> None:  # keep the output to one line per event
        pass


def cmd_webhooks(_args) -> None:
    WebhookHandler.secret = env("PUSHEE_WEBHOOK_SECRET")
    port = int(os.environ.get("PORT") or 8787)
    server = ThreadingHTTPServer(("", port), WebhookHandler)
    print("Brewly webhook receiver on http://localhost:%d (POST /webhooks, POST /identity-hash)" % port, flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


def cmd_cleanup(_args) -> None:
    for s in client().segments.list():
        if any(same_name(b["name"], s["name"]) for b in BREWLY["segments"]):
            client().segments.delete(s["id"])
            print('segment "%s" deleted' % s["name"])
    for t in client().templates.list():
        if any(same_name(b["name"], t["name"]) for b in BREWLY["templates"]):
            client().templates.delete(t["id"])
            print('template "%s" deleted' % t["name"])
    for u in BREWLY["users"]:
        try:
            client().users.update_aliases(u["external_id"], {"email": None})
            print("user %s: alias email removed" % u["external_id"])
        except pushee.NotFoundError:
            pass
    print("Device tags stay: they belong to the devices (the mobile demos set them too).")


# --- Plumbing ----------------------------------------------------------------------------------------------------


def find_segment(name: str) -> dict:
    found = next((s for s in client().segments.list() if same_name(s["name"], name)), None)
    return found or fail('Segment "%s" not found. Run seed first.' % name)


def summary(event: dict) -> str:
    d = event.get("data") or {}
    if "notification" in d:
        n = d["notification"]
        return '"%s" %s sent=%s' % (n.get("title"), n.get("status"), n.get("sent_count", 0))
    if "subscriber" in d:
        return "subscriber %s %s" % (d["subscriber"].get("id"), d["subscriber"].get("external_id") or "")
    if "notification_id" in d:
        return "notification %s by %s" % (d["notification_id"], d.get("external_id") or d.get("subscriber_id"))
    return json.dumps(d)[:120]


def print_notification(what: str, n: dict) -> None:
    print('%s: %s (%s) "%s"' % (what, n["id"], n["status"], n["title"]))


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def main() -> None:
    parser = argparse.ArgumentParser(
        prog="brewly.py",
        description="Brewly x Pushee (Python). Env: PUSHEE_API_KEY, PUSHEE_WEBHOOK_SECRET, PUSHEE_IDENTITY_SECRET.",
    )
    sub = parser.add_subparsers(dest="command", required=True, metavar="<command>")

    sub.add_parser("seed", help="upsert the 5 users (aliases + device tags), create 3 segments and 2 templates").set_defaults(func=cmd_seed)
    p = sub.add_parser("send-user", help='send an "order ready" push to one user')
    p.add_argument("external_id")
    p.set_defaults(func=cmd_send_user)
    p = sub.add_parser("send-segment", help="send that segment's campaign")
    p.add_argument("segment", nargs="+", help='"Gold members", "Hamburg regulars" or "Cold brew fans"')
    p.set_defaults(func=cmd_send_segment)
    p = sub.add_parser("send-template", help='send the "Back in stock" template to the 5 users')
    p.add_argument("product_id", nargs="?", default="prod_beans_ethiopia")
    p.set_defaults(func=cmd_send_template)
    sub.add_parser("schedule", help="schedule the happy-hour campaign for tomorrow 15:00 (local time)").set_defaults(func=cmd_schedule)
    p = sub.add_parser("list", help="recent notifications with delivery / open stats, paginated")
    p.add_argument("limit", nargs="?", type=int, default=5)
    p.add_argument("pages", nargs="?", type=int, default=2)
    p.set_defaults(func=cmd_list)
    p = sub.add_parser("track", help="record a server-side order_placed event")
    p.add_argument("external_id")
    p.set_defaults(func=cmd_track)
    p = sub.add_parser("identity-hash", help="print the identity-verification hash")
    p.add_argument("external_id")
    p.set_defaults(func=cmd_identity_hash)
    sub.add_parser("webhooks", help="webhook receiver on :8787 (POST /webhooks, POST /identity-hash)").set_defaults(func=cmd_webhooks)
    sub.add_parser("cleanup", help="delete what seed created").set_defaults(func=cmd_cleanup)

    args = parser.parse_args()
    try:
        args.func(args)
    except pushee.APIError as error:
        fail("Pushee API %s: %s%s" % (error.status, error.message, " " + json.dumps(error.errors) if error.errors else ""))
    except pushee.PusheeError as error:
        fail("Pushee: %s" % error)


if __name__ == "__main__":
    main()
