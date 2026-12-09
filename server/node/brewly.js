#!/usr/bin/env node
// Brewly server demo for @pushee/node: one CLI, one tiny webhook receiver.
import { readFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { Pushee, ApiError, PusheeError, NotFoundError, constructWebhookEvent, WebhookSignatureError, identityHash } from '@pushee/node';

const here = dirname(fileURLToPath(import.meta.url));
if (existsSync(join(here, '.env'))) process.loadEnvFile(join(here, '.env'));

const brewly = JSON.parse(readFileSync(join(here, '../../data/brewly.json'), 'utf8'));

const USAGE = `Brewly x Pushee (Node.js)

Usage: node brewly.js <command> [args]

  seed                         upsert the 5 users (aliases + device tags), create 3 segments and 2 templates
  send-user <external_id>      send an "order ready" push to one user
  send-segment "<segment>"     send that segment's campaign ("Gold members", "Hamburg regulars", "Cold brew fans")
  send-template [product_id]   send the "Back in stock" template (default prod_beans_ethiopia) to the 5 users
  schedule                     schedule the happy-hour campaign for tomorrow 15:00 (each user's local time)
  list [limit] [pages]         recent notifications with delivery / open stats (default 5 per page, 2 pages)
  track <external_id>          record a server-side order_placed event
  identity-hash <external_id>  print the identity-verification hash
  webhooks                     webhook receiver on :8787 (POST /webhooks, POST /identity-hash)
  cleanup                      delete what seed created

Env: PUSHEE_API_KEY, PUSHEE_WEBHOOK_SECRET, PUSHEE_IDENTITY_SECRET (see .env.example)`;

// --- Brewly data helpers -------------------------------------------------------------------------------------------

const user = (externalId) => {
    const found = brewly.users.find((u) => u.external_id === externalId);
    if (!found) fail(`Unknown user ${externalId}. Known: ${brewly.users.map((u) => u.external_id).join(', ')}`);
    return found;
};
const product = (id) => brewly.products.find((p) => p.id === id);
const storeFor = (u) => brewly.stores.find((s) => s.city === u.tags.city) ?? brewly.stores[0];
const template = (name) => brewly.templates.find((t) => t.name === name);

/** Fills Brewly's {{placeholders}} on our side. */
const render = (text, vars) => text.replace(/\{\{(\w+)\}\}/g, (_, key) => String(vars[key] ?? ''));

// Pushee has no per-send template variables: templates use merge tags that read the device's tags.
// Brewly placeholders map to tags like this when a template is stored.
const MERGE_TAGS = {
    drink: '{{ tag.favorite_drink | default: "coffee" }}',
    store: '{{ tag.store | default: "your Brewly" }}',
    product: '{{ tag.product | default: "Your favourite" }}',
    product_id: '{{ tag.product_id }}',
};
const toMergeTags = (text) => text.replace(/\{\{(\w+)\}\}/g, (match, key) => MERGE_TAGS[key] ?? match);

// Brewly's {tag, relation, value} filter becomes a Pushee segment rule.
const OPS = { '=': 'eq', '!=': 'neq', '>': 'gt', '<': 'lt' };
const toDefinition = (filter) => ({
    match: 'all',
    rules: [{ field: `tag:${filter.tag}`, op: OPS[filter.relation] ?? 'eq', value: filter.value }],
});

const sameName = (a, b) => a.toLowerCase() === b.toLowerCase();

// --- Commands ------------------------------------------------------------------------------------------------------

let client;
const pushee = () => (client ??= new Pushee());

async function seed() {
    for (const u of brewly.users) {
        // A Pushee user is "everything under one external id": aliases can be set before any device exists.
        await pushee().users.updateAliases(u.external_id, { email: u.email });
        // Tags live on devices. Tag every device that already signed in as this user.
        let devices = 0;
        for await (const s of pushee().subscribers.list({ external_id: u.external_id, limit: 100 })) {
            await pushee().subscribers.updateTags(s.id, u.tags);
            devices++;
        }
        console.log(`user ${u.external_id}: alias email set, tags on ${devices} device(s)${devices ? '' : ' (sign in from a mobile demo to get one)'}`);
    }

    const { data: segments } = await pushee().segments.list();
    for (const s of brewly.segments) {
        const existing = segments.find((x) => sameName(x.name, s.name));
        if (existing) { console.log(`segment "${s.name}" exists (${existing.id})`); continue; }
        const created = await pushee().segments.create({ name: s.name, definition: toDefinition(s.filter) });
        console.log(`segment "${s.name}" created (${created.id})`);
    }

    const { data: templates } = await pushee().templates.list();
    for (const t of brewly.templates) {
        const existing = templates.find((x) => sameName(x.name, t.name));
        if (existing) { console.log(`template "${t.name}" exists (${existing.id})`); continue; }
        const created = await pushee().templates.create({
            name: t.name,
            title: toMergeTags(t.title),
            body: toMergeTags(t.body),
            data: { url: toMergeTags(t.url) },
        });
        console.log(`template "${t.name}" created (${created.id})`);
    }
}

async function sendUser(externalId) {
    const u = user(externalId);
    const drink = product(`prod_${u.tags.favorite_drink}`)?.name ?? 'coffee';
    const t = template('Order ready');
    const vars = { drink, store: storeFor(u).name };
    const n = await pushee().notifications.create({
        title: render(t.title, vars),
        body: render(t.body, vars),
        data: { url: t.url },
        external_ids: [u.external_id],
    });
    printNotification('sent', n);
}

async function sendSegment(...words) {
    const name = words.join(' ');
    if (!name) fail('Usage: send-segment "<segment name>"');
    const campaign = brewly.campaigns.find((c) => sameName(c.segment, name));
    if (!campaign) fail(`No campaign for segment "${name}". Known: ${brewly.campaigns.map((c) => c.segment).join(', ')}`);
    const segment = await findSegment(campaign.segment);
    const n = await pushee().notifications.create({
        title: campaign.title,
        body: campaign.body,
        data: { url: campaign.url },
        segment_id: segment.id,
    });
    printNotification('sent', n);
}

async function sendTemplate(productId = 'prod_beans_ethiopia') {
    const p = product(productId) ?? fail(`Unknown product ${productId}`);
    const { data: templates } = await pushee().templates.list();
    const stored = templates.find((x) => sameName(x.name, 'Back in stock')) ?? fail('Template "Back in stock" not found. Run seed first.');
    // The variables: title and data replace the template's; the body comes from the template.
    const t = template('Back in stock');
    const vars = { product: p.name, product_id: p.id };
    const n = await pushee().notifications.create({
        template_id: stored.id,
        title: render(t.title, vars),
        data: { url: render(t.url, vars) },
        external_ids: brewly.users.map((u) => u.external_id),
    });
    printNotification('sent', n);
}

async function schedule() {
    const campaign = brewly.campaigns[0]; // Happy hour
    const segment = await findSegment(campaign.segment);
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const n = await pushee().notifications.create({
        title: campaign.title,
        body: campaign.body,
        data: { url: campaign.url },
        segment_id: segment.id,
        schedule: { mode: 'local', time: '15:00', date: tomorrow },
    });
    printNotification(`scheduled for ${tomorrow} 15:00 local time`, n);
}

async function list(limit = '5', pages = '2') {
    let page = await pushee().notifications.list({ limit: Number(limit) });
    for (let i = 1; page && i <= Number(pages); i++) {
        console.log(`-- page ${i}`);
        for (const n of page.data) {
            console.log(
                `${n.id}  ${n.status.padEnd(9)}  recipients ${n.recipient_count ?? '-'}  sent ${n.sent_count}  received ${n.received_count}` +
                    `  opened ${n.opened_count}  clicked ${n.clicked_count}  "${n.title}"`,
            );
        }
        if (!page.hasMore) { console.log('-- no more pages'); break; }
        page = await page.getNextPage();
    }
}

async function track(externalId) {
    const u = user(externalId);
    const items = [product(`prod_${u.tags.favorite_drink}`) ?? brewly.products[0], product('prod_croissant')];
    const total = Math.round(items.reduce((sum, p) => sum + p.price, 0) * 100) / 100;
    const orderId = `ord_${Date.now()}`;
    const result = await pushee().events.record([
        { name: 'order_placed', external_id: u.external_id, properties: { order_id: orderId, total, items: items.length }, value: total },
    ]);
    console.log(`order_placed ${orderId} (${total} ${brewly.app.currency}) for ${u.external_id}: recorded ${result.recorded}`);
}

function hash(externalId) {
    if (!externalId) fail('Usage: identity-hash <external_id>');
    console.log(identityHash(externalId, env('PUSHEE_IDENTITY_SECRET')));
}

function webhooks() {
    const secret = env('PUSHEE_WEBHOOK_SECRET');
    const port = Number(process.env.PORT ?? 8787);
    const send = (res, status, body) => {
        res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' });
        res.end(body === undefined ? undefined : JSON.stringify(body));
    };

    createServer(async (req, res) => {
        if (req.method === 'OPTIONS') return send(res, 204);
        if (req.method !== 'POST') return send(res, 404, { error: 'POST /webhooks or POST /identity-hash' });

        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const raw = Buffer.concat(chunks); // the raw bytes: verify before parsing

        if (req.url === '/identity-hash') {
            let externalId;
            try { externalId = JSON.parse(raw.toString('utf8')).external_id; } catch { /* handled below */ }
            if (typeof externalId !== 'string' || externalId === '') return send(res, 422, { error: 'Send {"external_id": "..."}' });
            const identitySecret = process.env.PUSHEE_IDENTITY_SECRET;
            if (!identitySecret) return send(res, 500, { error: 'PUSHEE_IDENTITY_SECRET is not set' });
            return send(res, 200, { hash: identityHash(externalId, identitySecret) });
        }

        try {
            const event = constructWebhookEvent(raw, req.headers['pushee-signature'], secret);
            console.log(`${new Date().toISOString()}  ${event.type}  ${event.id}  ${summary(event)}`);
            send(res, 204);
        } catch (error) {
            if (!(error instanceof WebhookSignatureError)) throw error;
            console.log(`${new Date().toISOString()}  rejected: ${error.message}`);
            send(res, 400, { error: 'invalid signature' });
        }
    }).listen(port, () => console.log(`Brewly webhook receiver on http://localhost:${port} (POST /webhooks, POST /identity-hash)`));
}

async function cleanup() {
    const { data: segments } = await pushee().segments.list();
    for (const s of segments.filter((x) => brewly.segments.some((b) => sameName(b.name, x.name)))) {
        await pushee().segments.delete(s.id);
        console.log(`segment "${s.name}" deleted`);
    }
    const { data: templates } = await pushee().templates.list();
    for (const t of templates.filter((x) => brewly.templates.some((b) => sameName(b.name, x.name)))) {
        await pushee().templates.delete(t.id);
        console.log(`template "${t.name}" deleted`);
    }
    for (const u of brewly.users) {
        try {
            await pushee().users.updateAliases(u.external_id, { email: null });
            console.log(`user ${u.external_id}: alias email removed`);
        } catch (error) {
            if (!(error instanceof NotFoundError)) throw error;
        }
    }
    console.log('Device tags stay: they belong to the devices (the mobile demos set them too).');
}

// --- Plumbing ------------------------------------------------------------------------------------------------------

async function findSegment(name) {
    const { data } = await pushee().segments.list();
    return data.find((s) => sameName(s.name, name)) ?? fail(`Segment "${name}" not found. Run seed first.`);
}

function summary(event) {
    const d = event.data ?? {};
    if (d.notification) return `"${d.notification.title}" ${d.notification.status} sent=${d.notification.sent_count ?? 0}`;
    if (d.subscriber) return `subscriber ${d.subscriber.id} ${d.subscriber.external_id ?? ''}`;
    if (d.notification_id) return `notification ${d.notification_id} by ${d.external_id ?? d.subscriber_id}`;
    return JSON.stringify(d).slice(0, 120);
}

function printNotification(what, n) {
    console.log(`${what}: ${n.id} (${n.status}) "${n.title}"`);
}

function env(name) {
    return process.env[name] || fail(`${name} is not set (copy .env.example to .env).`);
}

function fail(message) {
    console.error(message);
    process.exit(1);
}

const commands = {
    seed, 'send-user': sendUser, 'send-segment': sendSegment, 'send-template': sendTemplate, schedule, list, track,
    'identity-hash': hash, webhooks, cleanup,
};

const [command, ...args] = process.argv.slice(2);
if (!command || command === '--help' || command === '-h' || command === 'help') {
    console.log(USAGE);
} else if (!commands[command]) {
    fail(`Unknown command "${command}".\n\n${USAGE}`);
} else if (['send-user', 'track'].includes(command) && !args[0]) {
    fail(`Usage: ${command} <external_id>`);
} else {
    try {
        await commands[command](...args);
    } catch (error) {
        if (error instanceof ApiError) {
            fail(`Pushee API ${error.status}: ${error.message}${Object.keys(error.errors).length ? ` ${JSON.stringify(error.errors)}` : ''}`);
        }
        if (error instanceof PusheeError) fail(`Pushee: ${error.message}`);
        throw error;
    }
}
