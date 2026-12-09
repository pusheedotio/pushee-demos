<?php

namespace App\Support;

use Pushee\Laravel\Facades\Pushee;

/**
 * The Brewly dummy data (data/brewly.json at the repo root) and the small helpers the commands share.
 */
class Brewly
{
    /** Defaults of the merge tags the dummy templates turn into. */
    public const MERGE_TAG_DEFAULTS = [
        'drink' => 'coffee',
        'store' => 'your Brewly',
        'product' => 'Your favourite',
        'product_id' => 'prod_beans_ethiopia',
    ];

    /**
     * @return array<string, mixed>
     */
    public static function data(): array
    {
        static $data = null;

        return $data ??= json_decode(file_get_contents(base_path('../../data/brewly.json')), true, flags: JSON_THROW_ON_ERROR);
    }

    /**
     * @return array<string, mixed>
     */
    public static function find(string $collection, string $key, string $value): array
    {
        return collect(self::data()[$collection])->first(fn (array $item) => strcasecmp((string) $item[$key], $value) === 0)
            ?? throw new \InvalidArgumentException("No {$collection} entry with {$key} \"{$value}\" in data/brewly.json.");
    }

    /**
     * Fills the `{{name}}` placeholders of the dummy templates.
     *
     * @param  array<string, string>  $variables
     */
    public static function render(string $text, array $variables): string
    {
        return preg_replace_callback('/\{\{\s*(\w+)\s*\}\}/', fn (array $m) => $variables[$m[1]] ?? $m[0], $text);
    }

    /**
     * Turns `{{name}}` into the Pushee merge tag `{{ tag.name | default: "..." }}`: Pushee templates
     * have no variables of their own, merge tags read the recipient's device tags.
     */
    public static function toMergeTags(string $text): string
    {
        return preg_replace_callback('/\{\{\s*(\w+)\s*\}\}/', function (array $m) {
            return '{{ tag.'.$m[1].' | default: "'.addcslashes(self::MERGE_TAG_DEFAULTS[$m[1]] ?? '', '"').'" }}';
        }, $text);
    }

    /** "flat_white" is "Flat White". */
    public static function drinkName(string $drink): string
    {
        return collect(self::data()['products'])->firstWhere('id', 'prod_'.$drink)['name']
            ?? ucwords(str_replace('_', ' ', $drink));
    }

    /**
     * The store in the city, or the first one.
     *
     * @return array<string, mixed>
     */
    public static function storeIn(?string $city): array
    {
        return collect(self::data()['stores'])->firstWhere('city', $city) ?? self::data()['stores'][0];
    }

    /**
     * A dummy segment as a Pushee segment definition (`=` is `eq`).
     *
     * @param  array<string, mixed>  $segment
     * @return array<string, mixed>
     */
    public static function segmentDefinition(array $segment): array
    {
        $filter = $segment['filter'];
        $op = ['=' => 'eq', '!=' => 'neq', '>' => 'gt', '<' => 'lt'][$filter['relation']] ?? $filter['relation'];

        return ['match' => 'all', 'rules' => [['field' => 'tag:'.$filter['tag'], 'op' => $op, 'value' => $filter['value']]]];
    }

    /**
     * A saved segment of the project by name.
     *
     * @return array<string, mixed>
     */
    public static function segment(string $name): array
    {
        return collect(Pushee::segments()->list())->first(fn (array $s) => strcasecmp($s['name'], $name) === 0)
            ?? throw new \RuntimeException("Segment \"{$name}\" not found: run `php artisan brewly:seed` first.");
    }

    /**
     * A saved template of the project by name.
     *
     * @return array<string, mixed>
     */
    public static function template(string $name): array
    {
        return collect(Pushee::templates()->list())->first(fn (array $t) => strcasecmp($t['name'], $name) === 0)
            ?? throw new \RuntimeException("Template \"{$name}\" not found: run `php artisan brewly:seed` first.");
    }
}
