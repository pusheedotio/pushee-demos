<?php

declare(strict_types=1);

/*
 * Shared setup of brewly.php and webhook.php: the autoloader, the .env file, the dummy data and a
 * few helpers. Nothing here calls Pushee.
 */

require __DIR__.'/vendor/autoload.php';

load_env(__DIR__.'/.env');

/**
 * Reads KEY=value lines into the environment (real environment variables win). Enough for this
 * demo; a real app would use its framework's loader.
 */
function load_env(string $path): void
{
    if (! is_file($path)) {
        return;
    }

    foreach (file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $line) {
        $line = trim($line);

        if ($line === '' || str_starts_with($line, '#') || ! str_contains($line, '=')) {
            continue;
        }

        [$key, $value] = array_map('trim', explode('=', $line, 2));
        $value = trim($value, "\"'");

        if (getenv($key) === false) {
            putenv("{$key}={$value}");
            $_ENV[$key] = $value;
        }
    }
}

function env(string $key): ?string
{
    $value = getenv($key);

    return is_string($value) && $value !== '' ? $value : null;
}

/**
 * The Brewly dummy data shared by every demo (data/brewly.json at the repo root).
 *
 * @return array<string, mixed>
 */
function brewly(): array
{
    static $data = null;

    return $data ??= json_decode((string) file_get_contents(__DIR__.'/../../data/brewly.json'), true, flags: JSON_THROW_ON_ERROR);
}

/**
 * @return array<string, mixed>
 */
function find_by(string $collection, string $key, string $value): array
{
    foreach (brewly()[$collection] as $item) {
        if (strcasecmp((string) $item[$key], $value) === 0) {
            return $item;
        }
    }

    throw new InvalidArgumentException("No {$collection} entry with {$key} \"{$value}\" in data/brewly.json.");
}

/**
 * Fills the `{{name}}` placeholders of the dummy templates with values.
 *
 * @param  array<string, string>  $variables
 */
function render(string $text, array $variables): string
{
    return preg_replace_callback('/\{\{\s*(\w+)\s*\}\}/', fn (array $m): string => $variables[$m[1]] ?? $m[0], $text) ?? $text;
}

/**
 * Turns the `{{name}}` placeholders of the dummy templates into Pushee merge tags, which read the
 * device tag `name` per recipient (docs/api.md, "Merge tags"). Pushee templates have no variables
 * of their own: a send either relies on these merge tags or overrides the text.
 *
 * @param  array<string, string>  $defaults
 */
function to_merge_tags(string $text, array $defaults): string
{
    return preg_replace_callback('/\{\{\s*(\w+)\s*\}\}/', function (array $m) use ($defaults): string {
        $default = addcslashes($defaults[$m[1]] ?? '', '"');

        return '{{ tag.'.$m[1].' | default: "'.$default.'" }}';
    }, $text) ?? $text;
}

/**
 * The display name of a drink tag value (`flat_white` is "Flat White").
 */
function drink_name(string $drink): string
{
    foreach (brewly()['products'] as $product) {
        if ($product['id'] === 'prod_'.$drink) {
            return $product['name'];
        }
    }

    return ucwords(str_replace('_', ' ', $drink));
}

/**
 * The Brewly store in the user's city, or the first one.
 *
 * @param  array<string, mixed>  $user
 * @return array<string, mixed>
 */
function store_for(array $user): array
{
    foreach (brewly()['stores'] as $store) {
        if ($store['city'] === $user['tags']['city']) {
            return $store;
        }
    }

    return brewly()['stores'][0];
}

/**
 * A segment of the dummy data as a Pushee segment definition (`=` becomes `eq`).
 *
 * @param  array<string, mixed>  $segment
 * @return array<string, mixed>
 */
function segment_definition(array $segment): array
{
    $ops = ['=' => 'eq', '!=' => 'neq', '>' => 'gt', '<' => 'lt'];
    $filter = $segment['filter'];

    return [
        'match' => 'all',
        'rules' => [[
            'field' => 'tag:'.$filter['tag'],
            'op' => $ops[$filter['relation']] ?? $filter['relation'],
            'value' => $filter['value'],
        ]],
    ];
}
