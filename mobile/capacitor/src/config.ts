// Brewly demo configuration. Replace the placeholder with the public app key (pk_...) of your
// Pushee project. capacitor.config.ts reads the same value, so the native SDK starts with it.
// Typed as string: with a literal type, the placeholder check in main.ts stops compiling once a real key is set.
export const PUSHEE_APP_KEY: string = 'pk_demo_replace_me';

// Optional: the identity-hash endpoint of a server demo (POST {external_id} -> {hash}), e.g.
// 'http://10.0.2.2:8787/identity-hash' from the Android emulator. Empty = log in without a hash.
export const IDENTITY_HASH_URL = '';
