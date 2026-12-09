import 'package:flutter/widgets.dart';

import 'app_state.dart';
import 'screens/product_screen.dart';

final navigatorKey = GlobalKey<NavigatorState>();

String? _pending;

/// Opens `brewly://products/<id>` (product page) or `brewly://orders/latest`
/// (cart). Also accepts the path-only form Android's Flutter deep linking
/// hands over (`/prod_espresso`, `/latest`).
void openDeepLink(String link) {
  final navigator = navigatorKey.currentState;
  if (navigator == null) {
    _pending = link; // cold start: HomeScreen picks it up
    return;
  }
  final uri = Uri.tryParse(link);
  if (uri == null) return;
  final segments = [
    if (uri.scheme == 'brewly' && uri.host.isNotEmpty) uri.host,
    ...uri.pathSegments.where((s) => s.isNotEmpty),
  ];
  app.note('deep link: $link');

  String? productId;
  var cart = false;
  if (segments.length >= 2 && segments[0] == 'products') {
    productId = segments[1];
  } else if (segments.length == 1 && segments[0].startsWith('prod_')) {
    productId = segments[0];
  } else if ((segments.length >= 2 &&
          segments[0] == 'orders' &&
          segments[1] == 'latest') ||
      (segments.length == 1 && segments[0] == 'latest')) {
    cart = true;
  }

  final product = productId == null ? null : app.data.product(productId);
  if (product != null) {
    navigator.popUntil((r) => r.isFirst);
    app.selectTab(0);
    navigator.push(ProductScreen.route(product));
  } else if (cart) {
    navigator.popUntil((r) => r.isFirst);
    app.selectTab(1);
  } else {
    app.note('deep link not handled: $link');
  }
}

bool get hasPendingDeepLink => _pending != null;

/// Opens a link that arrived before the navigator existed.
void openPendingDeepLink() {
  final link = _pending;
  _pending = null;
  if (link != null) openDeepLink(link);
}

/// Receives brewly:// links the OS routes to Flutter while the app runs.
class DeepLinkObserver with WidgetsBindingObserver {
  @override
  Future<bool> didPushRouteInformation(
    RouteInformation routeInformation,
  ) async {
    openDeepLink(routeInformation.uri.toString());
    return true;
  }
}
