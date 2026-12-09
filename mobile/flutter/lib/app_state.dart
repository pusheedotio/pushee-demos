import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:pushee/pushee.dart';

import 'data.dart';

/// `flutter run --dart-define=PUSHEE_APP_KEY=pk_...`
const pusheeAppKey = String.fromEnvironment(
  'PUSHEE_APP_KEY',
  defaultValue: 'pk_demo_replace_me',
);

/// Optional: `--dart-define=IDENTITY_HASH_URL=http://10.0.2.2:8787/identity-hash`
/// (the server demos' `webhooks` command). Empty: sign-in without a hash.
const identityHashUrl = String.fromEnvironment('IDENTITY_HASH_URL');

bool get usingPlaceholderKey => pusheeAppKey == 'pk_demo_replace_me';

/// Everything the screens share: dummy data, cart, signed-in user and what
/// the Status tab shows about the SDK.
class AppState extends ChangeNotifier {
  late BrewlyData data;

  // SDK state for the Status tab.
  bool sdkReady = false;
  String? lastError;
  bool? permission;
  bool?
  consent; // null: not changed this session (the SDK keeps the old choice)
  bool? tokenPresent; // the SDK does not expose the token; derived from logs
  String? subscriberId;
  PusheeNotification? lastNotification;
  String? lastNotificationKind;
  DateTime? lastNotificationAt;
  final List<String> logs = [];

  // Shop state.
  final Map<String, int> cart = {};
  BrewlyUser? user;
  Store? store;
  int ordersCount = 0;
  String? latestOrderId;
  double? latestOrderTotal;

  int tab = 0;

  void selectTab(int index) {
    tab = index;
    notifyListeners();
  }

  int get cartCount => cart.values.fold(0, (a, b) => a + b);

  double get cartTotal => cart.entries.fold(
    0,
    (sum, e) => sum + (data.product(e.key)?.price ?? 0) * e.value,
  );

  /// Runs an SDK call; any error ends up in "last SDK error" instead of
  /// crashing the demo (e.g. without a real app key).
  Future<T?> sdk<T>(String label, Future<T> Function() call) async {
    if (!sdkReady) {
      _error('$label: SDK not initialised');
      return null;
    }
    try {
      return await call();
    } catch (e) {
      _error('$label: $e');
      return null;
    }
  }

  void _error(String message) {
    lastError = message;
    _log('ERROR $message');
    notifyListeners();
  }

  void _log(String line) {
    final t = DateTime.now().toIso8601String().substring(11, 19);
    logs.insert(0, '$t $line');
    if (logs.length > 200) logs.removeLast();
  }

  /// `Pushee.init(onLog:)` handler.
  void onSdkLog(PusheeLogLevel level, String message) {
    _log('${level.name.toUpperCase()} $message');
    if (level == PusheeLogLevel.warning || level == PusheeLogLevel.error) {
      lastError = message;
    }
    final m = message.toLowerCase();
    if (m.contains('new push token') || m.contains('device registered')) {
      tokenPresent = true;
    } else if (m.contains('could not get a push token') ||
        m.contains('could not issue a push token') ||
        m.contains('firebase is not configured')) {
      tokenPresent = false;
    }
    notifyListeners();
  }

  void onRegistered(PusheeRegistration registration) {
    subscriberId = registration.subscriberId;
    tokenPresent = true; // registration needs a push token
    consent ??= true; // nothing registers without consent
    notifyListeners();
  }

  void onNotification(String kind, PusheeNotification n) {
    lastNotification = n;
    lastNotificationKind = kind;
    lastNotificationAt = DateTime.now();
    _log('push $kind: ${n.title ?? '(no title)'} ${n.launchUrl ?? ''}');
    notifyListeners();
  }

  void note(String line) {
    _log(line);
    notifyListeners();
  }

  Future<void> refreshPermission() async {
    permission = await sdk('hasPermission', Pushee.hasPermission);
    subscriberId = Pushee.subscriberId ?? subscriberId;
    notifyListeners();
  }

  Future<void> setConsent(bool given) async {
    await sdk('setConsentGiven', () => Pushee.setConsentGiven(given));
    consent = given;
    notifyListeners();
  }

  // ---- Shop ----

  Future<void> addToCart(Product p) async {
    cart.update(p.id, (q) => q + 1, ifAbsent: () => 1);
    notifyListeners();
    await sdk(
      'trackEvent added_to_cart',
      () => Pushee.trackEvent(
        'added_to_cart',
        properties: {'product_id': p.id, 'price': p.price},
        value: p.price,
      ),
    );
    Pushee.inAppMessages.triggerEvent('added_to_cart');
  }

  void removeFromCart(String productId) {
    final q = cart[productId];
    if (q == null) return;
    if (q <= 1) {
      cart.remove(productId);
    } else {
      cart[productId] = q - 1;
    }
    notifyListeners();
  }

  Future<String?> placeOrder() async {
    if (cart.isEmpty) return null;
    final orderId = 'ord_${DateTime.now().millisecondsSinceEpoch}';
    final total = double.parse(cartTotal.toStringAsFixed(2));
    final items = cartCount;
    cart.clear();
    latestOrderId = orderId;
    latestOrderTotal = total;
    ordersCount++;
    notifyListeners();
    await sdk(
      'trackEvent order_placed',
      () => Pushee.trackEvent(
        'order_placed',
        properties: {'order_id': orderId, 'total': total, 'items': items},
        value: total,
      ),
    );
    await sdk(
      'setTags orders_count',
      () => Pushee.setTags({'orders_count': ordersCount}),
    );
    Pushee.inAppMessages.triggerEvent('order_placed');
    return orderId;
  }

  // ---- Account ----

  Future<void> signIn(BrewlyUser u) async {
    user = u;
    ordersCount = int.tryParse(u.tags['orders_count'] ?? '') ?? 0;
    notifyListeners();
    final hash = await fetchIdentityHash(u.externalId);
    await sdk('login', () => Pushee.login(u.externalId, identityHash: hash));
    await sdk(
      'setTags',
      () => Pushee.setTags({
        'loyalty_tier': u.tags['loyalty_tier'],
        'favorite_drink': u.tags['favorite_drink'],
        'city': u.tags['city'],
      }),
    );
  }

  Future<void> signOut() async {
    user = null;
    store = null;
    ordersCount = 0;
    notifyListeners();
    await sdk(
      'logout',
      () => Pushee.logout(
        removeTags: const [
          'loyalty_tier',
          'favorite_drink',
          'city',
          'orders_count',
          'store',
        ],
      ),
    );
  }

  Future<void> selectStore(Store s) async {
    store = s;
    notifyListeners();
    await sdk(
      'trackEvent store_selected',
      () => Pushee.trackEvent('store_selected', properties: {'store_id': s.id}),
    );
    await sdk('setTags store', () => Pushee.setTags({'store': s.id}));
  }

  /// Asks the demo backend for `hex(HMAC-SHA256(identity secret, externalId))`.
  /// Never compute it in the app: the secret must stay on the server.
  Future<String?> fetchIdentityHash(String externalId) async {
    if (identityHashUrl.isEmpty) return null;
    final client = HttpClient()..connectionTimeout = const Duration(seconds: 5);
    try {
      final req = await client.postUrl(Uri.parse(identityHashUrl));
      req.headers.contentType = ContentType.json;
      req.write(jsonEncode({'external_id': externalId}));
      final res = await req.close();
      final body = await res.transform(utf8.decoder).join();
      if (res.statusCode != 200) {
        _error('identity hash: HTTP ${res.statusCode}');
        return null;
      }
      return (jsonDecode(body) as Map)['hash'] as String?;
    } catch (e) {
      _error('identity hash: $e');
      return null;
    } finally {
      client.close();
    }
  }
}

final app = AppState();
