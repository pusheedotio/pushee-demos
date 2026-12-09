import 'dart:async';
import 'dart:ui';

import 'package:flutter/material.dart';
import 'package:pushee/pushee.dart';

import 'app_state.dart';
import 'data.dart';
import 'deep_links.dart';
import 'screens/account_screen.dart';
import 'screens/cart_screen.dart';
import 'screens/inbox_screen.dart';
import 'screens/menu_screen.dart';
import 'screens/onboarding_screen.dart';
import 'screens/status_screen.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  app.data = await BrewlyData.load();

  // brewly:// links the OS hands to Flutter (adb / xcrun simctl openurl, other apps).
  WidgetsBinding.instance.addObserver(DeepLinkObserver());

  // Streams and in-app settings work before init.
  Pushee.onRegistered.listen(app.onRegistered);
  Pushee.onNotificationReceived.listen(
    (n) => app.onNotification('received', n),
  );
  Pushee.onNotificationOpened.listen((n) {
    app.onNotification(
      n.actionId == null ? 'opened' : 'opened (${n.actionId})',
      n,
    );
    final link = n.launchUrl ?? n.data['deep_link'];
    if (link != null) openDeepLink(link);
  });
  Pushee.inAppMessages.setClickListener(
    (c) =>
        app.note('in-app click: message ${c.messageId}, button ${c.buttonId}'),
  );
  Pushee.inAppMessages.setDeepLinkHandler((url) {
    if (url.scheme != 'brewly') return false; // let the OS open the rest
    openDeepLink(url.toString());
    return true;
  });

  try {
    await Pushee.init(
      pusheeAppKey,
      // The consent toggle on the onboarding screen gates every SDK request.
      consentRequired: true,
      // We route brewly:// launch URLs ourselves in onNotificationOpened.
      openLaunchUrl: false,
      logLevel: PusheeLogLevel.debug,
      onLog: app.onSdkLog,
      identityHashProvider: identityHashUrl.isEmpty
          ? null
          : app.fetchIdentityHash,
    );
    app.sdkReady = true;
    if (usingPlaceholderKey) {
      app.lastError =
          'No app key: run with --dart-define=PUSHEE_APP_KEY=pk_... '
          '(SDK calls will fail until then).';
    }
    unawaited(app.refreshPermission());
  } catch (e) {
    app.lastError = 'Pushee.init failed: $e';
  }

  runApp(const BrewlyApp());
}

class BrewlyApp extends StatelessWidget {
  const BrewlyApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Brewly',
      navigatorKey: navigatorKey,
      theme: ThemeData(
        colorSchemeSeed: const Color(0xFF6F4E37),
        useMaterial3: true,
      ),
      darkTheme: ThemeData(
        colorSchemeSeed: const Color(0xFF6F4E37),
        brightness: Brightness.dark,
        useMaterial3: true,
      ),
      // In-app messages from the dashboard render above every route.
      builder: (context, child) => PusheeInAppMessageHost(child: child!),
      // The initial route may be a deep link; DeepLinkObserver handles it.
      onGenerateInitialRoutes: (_) => [
        MaterialPageRoute<void>(builder: (_) => const HomeScreen()),
      ],
      // Flutter 3.47 asserts that a navigatorKey + builder app can build some route: any other route
      // name falls back to the home screen (deep links are pushed by the app itself).
      onGenerateRoute: (_) => MaterialPageRoute<void>(builder: (_) => const HomeScreen()),
    );
  }
}

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> with WidgetsBindingObserver {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      final initial = PlatformDispatcher.instance.defaultRouteName;
      if (initial != '/') {
        openDeepLink(initial);
      } else if (hasPendingDeepLink) {
        openPendingDeepLink();
      } else if (app.permission != true) {
        await Navigator.of(context).push(OnboardingScreen.route());
      }
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) app.refreshPermission();
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: app,
      builder: (context, _) => Scaffold(
        body: IndexedStack(
          index: app.tab,
          // Not const: the tabs rebuild whenever AppState changes.
          // ignore: prefer_const_constructors
          children: [
            MenuScreen(),
            CartScreen(),
            InboxScreen(),
            AccountScreen(),
            StatusScreen(),
          ],
        ),
        bottomNavigationBar: NavigationBar(
          selectedIndex: app.tab,
          onDestinationSelected: app.selectTab,
          destinations: [
            const NavigationDestination(
              icon: Icon(Icons.local_cafe_outlined),
              selectedIcon: Icon(Icons.local_cafe),
              label: 'Menu',
            ),
            NavigationDestination(
              icon: Badge.count(
                count: app.cartCount,
                isLabelVisible: app.cartCount > 0,
                child: const Icon(Icons.shopping_bag_outlined),
              ),
              label: 'Cart',
            ),
            NavigationDestination(
              icon: app.sdkReady
                  ? ValueListenableBuilder<int>(
                      valueListenable: Pushee.inbox.unreadCountListenable,
                      builder: (context, count, _) => Badge.count(
                        count: count,
                        isLabelVisible: count > 0,
                        child: const Icon(Icons.inbox_outlined),
                      ),
                    )
                  : const Icon(Icons.inbox_outlined),
              label: 'Inbox',
            ),
            const NavigationDestination(
              icon: Icon(Icons.person_outline),
              selectedIcon: Icon(Icons.person),
              label: 'Account',
            ),
            const NavigationDestination(
              icon: Icon(Icons.bug_report_outlined),
              selectedIcon: Icon(Icons.bug_report),
              label: 'Status',
            ),
          ],
        ),
      ),
    );
  }
}
