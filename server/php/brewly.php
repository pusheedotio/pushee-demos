<?php

declare(strict_types=1);

/*
 * Brewly x Pushee PHP SDK demo.
 *
 *   php brewly.php <command> [arguments]
 *
 * Run it without a command for the list. Reads PUSHEE_API_KEY, PUSHEE_WEBHOOK_SECRET and
 * PUSHEE_IDENTITY_SECRET from the environment or .env.
 */

require __DIR__.'/bootstrap.php';

use Pushee\Exceptions\ApiException;
use Pushee\Exceptions\PusheeException;
use Pushee\Identity;
use Pushee\Pushee;

const COMMANDS = [
    'seed' => 'Upsert the 5 dummy users, create the 3 segments and 2 templates',
    'send-user' => '<external_id>  Send an "order ready" push to one user',
    'send-segment' => '<segment name>  Send the matching campaign to a segment',
    'send-template' => '[product_id]  Send the "Back in stock" template with variables',
    'schedule' => 'Schedule the happy-hour campaign for tomorrow 15:00',
    'list' => '[pages]  List recent notifications with delivery / open stats',
    'track' => '<external_id>  Record a server-side order_placed event',
    'identity-hash' => '<external_id>  Print the identity-verification hash',
    'webhooks' => 'Start the webhook receiver on :8787 (also POST /identity-hash)',
    'cleanup' => 'Delete everything seed created',
];

$command = $argv[1] ?? null;
$args = array_slice($argv, 2);

if ($command === null || ! isset(COMMANDS[$command])) {
    usage($command);
    exit($command === null ? 0 : 1);
}

try {
    match ($command) {
        'seed' => seed(),
        'send-user' => send_user(required($args, 0, 'external_id')),
        'send-segment' => send_segment(required($args, 0, 'segment name', implode(' ', $args))),
        'send-template' => send_template($args[0] ?? 'prod_beans_ethiopia'),
        'schedule' => schedule(),
        'list' => list_notifications(max(1, (int) ($args[0] ?? 2))),
        'track' => track(required($args, 0, 'external_id')),
        'identity-hash' => print_identity_hash(required($args, 0, 'external_id')),
        'webhooks' => webhooks(),
        'cleanup' => cleanup(),
    };
} catch (ApiException $e) {
    fail(sprintf('Pushee answered %d (%s): %s%s', $e->status, $e::class, $e->getMessage(), $e->errors ? "\n".json_encode($e->errors, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE) : ''));
} catch (PusheeException|InvalidArgumentException|RuntimeException $e) {
    fail($e->getMessage());
}

// ---------------------------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------------------------

function seed(): void
{
    $pushee = client();
    $data = brewly();

    // Users. Push devices register themselves from the apps (there is no REST call to create one),
    // so "upserting" a user means: give its devices the tags, store an alias and an email contact.
    $lookup = $pushee->subscribers->lookup(array_column($data['users'], 'external_id'));
    $devices = array_column($lookup['data'] ?? [], 'subscribers', 'external_id');

    foreach ($data['users'] as $user) {
        $id = $user['external_id'];

        $pushee->users->updateAliases($id, ['brewly_email' => $user['email']]);

        $pushee->emailContacts->create([
            'email' => $user['email'],
            'name' => $user['name'],
            'external_id' => $id,
            'language' => $user['language'],
            'fields' => $user['tags'],
            'consent_source' => 'brewly_demo',
            'confirmed' => true,
        ]);

        foreach ($devices[$id] ?? [] as $device) {
            $pushee->subscribers->updateTags($device['id'], $user['tags']);
        }

        $count = count($devices[$id] ?? []);
        line("user      {$id} ({$user['name']}): alias + email contact, tags on {$count} device(s)");
    }

    if (($lookup['missing'] ?? []) !== []) {
        line('          no devices yet for '.implode(', ', $lookup['missing']).': sign in as them in a mobile demo, then seed again');
    }

    // Segments, skipping names that exist (names are unique per project, case-insensitive).
    $existing = names($pushee->segments->list());

    foreach ($data['segments'] as $segment) {
        if (isset($existing[strtolower($segment['name'])])) {
            line("segment   {$segment['name']}: exists, skipped");

            continue;
        }

        $created = $pushee->segments->create(['name' => $segment['name'], 'definition' => segment_definition($segment)]);
        line("segment   {$segment['name']}: created {$created['id']}");
    }

    // Templates. The dummy placeholders become merge tags that read the recipient's device tags.
    $existing = names($pushee->templates->list());
    $defaults = ['drink' => 'coffee', 'store' => 'your Brewly', 'product' => 'Your favourite', 'product_id' => 'prod_beans_ethiopia'];

    foreach ($data['templates'] as $template) {
        if (isset($existing[strtolower($template['name'])])) {
            line("template  {$template['name']}: exists, skipped");

            continue;
        }

        $created = $pushee->templates->create([
            'name' => $template['name'],
            'title' => to_merge_tags($template['title'], $defaults),
            'body' => to_merge_tags($template['body'], $defaults),
            'data' => ['url' => to_merge_tags($template['url'], $defaults)],
        ]);
        line("template  {$template['name']}: created {$created['id']}");
    }
}

function send_user(string $externalId): void
{
    $user = find_by('users', 'external_id', $externalId);
    $template = find_by('templates', 'name', 'Order ready');
    $variables = ['drink' => drink_name($user['tags']['favorite_drink']), 'store' => store_for($user)['name']];
    $orderId = 'ord_'.date('Ymd_His');

    $notification = client()->notifications->create([
        'title' => render($template['title'], $variables),
        'body' => render($template['body'], $variables),
        'data' => ['url' => $template['url'], 'order_id' => $orderId],
        'external_ids' => [$externalId],
    ], idempotencyKey: "order-ready-{$orderId}-{$externalId}");

    line("sent {$notification['id']} ({$notification['status']}) to {$externalId}: \"".render($template['title'], $variables).'"');
}

function send_segment(string $segmentName): void
{
    $pushee = client();
    $campaign = find_by('campaigns', 'segment', $segmentName);
    $segment = segment_by_name($pushee, $campaign['segment']);

    $notification = $pushee->notifications->create([
        'title' => $campaign['title'],
        'body' => $campaign['body'],
        'data' => ['url' => $campaign['url']],
        'segment_id' => $segment['id'],
    ]);

    line("sent {$notification['id']} ({$notification['status']}) to segment \"{$segment['name']}\": \"{$campaign['title']}\"");
}

function send_template(string $productId): void
{
    $pushee = client();
    $product = find_by('products', 'id', $productId);
    $template = find_by('templates', 'name', 'Back in stock');
    $saved = template_by_name($pushee, $template['name']);
    $variables = ['product' => $product['name'], 'product_id' => $product['id']];

    // The content comes from the saved template; the fields sent here replace its merge-tag
    // defaults with this product (docs/api.md, "Using a template").
    $notification = $pushee->notifications->create([
        'template_id' => $saved['id'],
        'title' => render($template['title'], $variables),
        'data' => ['url' => render($template['url'], $variables)],
        'external_ids' => array_column(brewly()['users'], 'external_id'),
    ]);

    line("sent {$notification['id']} ({$notification['status']}) from template \"{$saved['name']}\" for {$product['name']}");
}

function schedule(): void
{
    $pushee = client();
    $campaign = brewly()['campaigns'][0]; // Happy hour, for "Gold members"
    $segment = segment_by_name($pushee, $campaign['segment']);
    $tomorrow = (new DateTimeImmutable('tomorrow', new DateTimeZone('UTC')))->format('Y-m-d');

    // Local mode: 15:00 in each subscriber's own time zone.
    $notification = $pushee->notifications->create([
        'title' => $campaign['title'],
        'body' => $campaign['body'],
        'data' => ['url' => $campaign['url']],
        'segment_id' => $segment['id'],
        'schedule' => ['mode' => 'local', 'date' => $tomorrow, 'time' => '15:00'],
    ], idempotencyKey: "happy-hour-{$tomorrow}");

    line("scheduled {$notification['id']} ({$notification['status']}) for {$tomorrow} 15:00 local time to \"{$segment['name']}\"");
}

function list_notifications(int $pages): void
{
    $page = client()->notifications->list(['limit' => 10]);

    printf("%-26s %-10s %-25s %6s %6s %8s %6s %7s  %s\n", 'ID', 'STATUS', 'CREATED', 'RCPT', 'SENT', 'RECEIVED', 'OPENED', 'CLICKED', 'TITLE');

    for ($n = 1; $page !== null && $n <= $pages; $n++) {
        foreach ($page as $item) {
            printf(
                "%-26s %-10s %-25s %6s %6d %8d %6d %7d  %s\n",
                $item['id'], $item['status'], $item['created_at'], $item['recipient_count'] ?? '-',
                $item['sent_count'] ?? 0, $item['received_count'] ?? 0, $item['opened_count'] ?? 0, $item['clicked_count'] ?? 0,
                $item['title'] ?? '',
            );
        }

        line($page->hasMore() ? "-- page {$n}, more after cursor {$page->nextCursor}" : "-- page {$n}, last page");
        $page = $page->hasMore() && $n < $pages ? $page->next() : null;
    }
}

function track(string $externalId): void
{
    find_by('users', 'external_id', $externalId);
    $products = brewly()['products'];
    $items = [$products[1], $products[5]]; // a flat white and a croissant
    $total = round(array_sum(array_column($items, 'price')), 2);
    $orderId = 'ord_'.date('Ymd_His');

    $result = client()->events->record([[
        'name' => 'order_placed',
        'external_id' => $externalId,
        'properties' => ['order_id' => $orderId, 'total' => $total, 'items' => count($items)],
        'value' => $total,
    ]]);

    line("recorded {$result['recorded']} order_placed event for {$externalId} ({$orderId}, EUR {$total})");
}

function print_identity_hash(string $externalId): void
{
    line(identity_hash($externalId));
}

function webhooks(): void
{
    if (env('PUSHEE_WEBHOOK_SECRET') === null) {
        line('Note: PUSHEE_WEBHOOK_SECRET is not set, every webhook will be refused.');
    }

    line('Brewly webhook receiver on http://0.0.0.0:8787 (POST /webhook, POST /identity-hash). Ctrl+C stops it.');
    passthru(escapeshellarg(PHP_BINARY).' -S 0.0.0.0:8787 '.escapeshellarg(__DIR__.'/webhook.php'), $code);
    exit($code);
}

function cleanup(): void
{
    $pushee = client();
    $data = brewly();

    foreach ($pushee->templates->list() as $template) {
        if (in_array(strtolower($template['name']), array_map('strtolower', array_column($data['templates'], 'name')), true)) {
            $pushee->templates->delete($template['id']);
            line("template  {$template['name']}: deleted");
        }
    }

    foreach ($pushee->segments->list() as $segment) {
        if (in_array(strtolower($segment['name']), array_map('strtolower', array_column($data['segments'], 'name')), true)) {
            $pushee->segments->delete($segment['id']);
            line("segment   {$segment['name']}: deleted");
        }
    }

    $lookup = $pushee->subscribers->lookup(array_column($data['users'], 'external_id'));
    $devices = array_column($lookup['data'] ?? [], 'subscribers', 'external_id');

    foreach ($data['users'] as $user) {
        $id = $user['external_id'];

        foreach ($pushee->emailContacts->list(['email' => $user['email']]) as $contact) {
            $pushee->emailContacts->delete($contact['id']);
        }

        try {
            $pushee->users->updateAliases($id, ['brewly_email' => null]);
        } catch (\Pushee\Exceptions\NotFoundException) {
            // never seeded
        }

        // The devices stay (they belong to the apps); only the seeded tags are removed.
        foreach ($devices[$id] ?? [] as $device) {
            $pushee->subscribers->updateTags($device['id'], array_fill_keys(array_keys($user['tags']), null));
        }

        line("user      {$id}: email contact, alias and seeded tags removed");
    }
}

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------

function client(): Pushee
{
    static $client = null;

    if (env('PUSHEE_API_KEY') === null) {
        throw new RuntimeException('Set PUSHEE_API_KEY (a REST key, sk_...) in the environment or in .env.');
    }

    return $client ??= new Pushee(apiKey: env('PUSHEE_API_KEY'));
}

function identity_hash(string $externalId): string
{
    $secret = env('PUSHEE_IDENTITY_SECRET')
        ?? throw new RuntimeException('Set PUSHEE_IDENTITY_SECRET (dashboard, project page, Identity verification).');

    return Identity::hash($externalId, $secret);
}

/**
 * @param  list<array<string, mixed>>  $items
 * @return array<string, array<string, mixed>>  keyed by lowercased name
 */
function names(array $items): array
{
    $byName = [];

    foreach ($items as $item) {
        $byName[strtolower((string) $item['name'])] = $item;
    }

    return $byName;
}

/**
 * @return array<string, mixed>
 */
function segment_by_name(Pushee $pushee, string $name): array
{
    return names($pushee->segments->list())[strtolower($name)]
        ?? throw new RuntimeException("Segment \"{$name}\" not found: run `php brewly.php seed` first.");
}

/**
 * @return array<string, mixed>
 */
function template_by_name(Pushee $pushee, string $name): array
{
    return names($pushee->templates->list())[strtolower($name)]
        ?? throw new RuntimeException("Template \"{$name}\" not found: run `php brewly.php seed` first.");
}

/**
 * @param  list<string>  $args
 */
function required(array $args, int $index, string $name, ?string $value = null): string
{
    $value ??= $args[$index] ?? null;

    if ($value === null || $value === '') {
        throw new InvalidArgumentException("Missing <{$name}>. Run `php brewly.php` for the usage.");
    }

    return $value;
}

function usage(?string $unknown): void
{
    if ($unknown !== null) {
        line("Unknown command \"{$unknown}\".\n");
    }

    line("Brewly x Pushee (PHP SDK)\n\nUsage: php brewly.php <command> [arguments]\n");

    foreach (COMMANDS as $name => $description) {
        line(sprintf('  %-15s %s', $name, $description));
    }
}

function line(string $text): void
{
    fwrite(STDOUT, $text."\n");
}

function fail(string $message): never
{
    fwrite(STDERR, "Error: {$message}\n");
    exit(1);
}
