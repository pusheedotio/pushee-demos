// Brewly demo configuration. Replace the placeholder with the public app key (pk_...) of your
// Pushee project (a project without websites, see README).
window.BREWLY_CONFIG = {
  pusheeAppKey: 'pk_demo_replace_me',
  // Optional: a server demo's identity-hash endpoint (POST {external_id} -> {hash}), e.g.
  // 'http://10.0.2.2:8787/identity-hash' from the Android emulator; also add it to connect-src
  // in www/index.html. Empty = log in without a hash.
  identityHashUrl: '',
};
