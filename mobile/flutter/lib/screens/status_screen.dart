import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:pushee/pushee.dart';

import '../app_state.dart';

/// What the SDK knows about this device, plus in-app message controls.
class StatusScreen extends StatefulWidget {
  const StatusScreen({super.key});

  @override
  State<StatusScreen> createState() => _StatusScreenState();
}

class _StatusScreenState extends State<StatusScreen> {
  bool _inAppPaused = false;

  String _yesNo(bool? v, {String unknown = 'unknown'}) =>
      v == null ? unknown : (v ? 'yes' : 'no');

  @override
  Widget build(BuildContext context) {
    final n = app.lastNotification;
    final subscriberId = Pushee.subscriberId ?? app.subscriberId;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Status'),
        actions: [
          IconButton(
            tooltip: 'Refresh',
            icon: const Icon(Icons.refresh),
            onPressed: app.refreshPermission,
          ),
        ],
      ),
      body: ListView(
        children: [
          _row(
            'App key',
            usingPlaceholderKey
                ? 'placeholder (pk_demo_replace_me)'
                : '${pusheeAppKey.substring(0, 6)}…',
          ),
          _row('SDK initialised', _yesNo(app.sdkReady)),
          _row(
            'Subscriber id',
            subscriberId ?? 'not registered yet',
            copy: subscriberId,
          ),
          _row(
            'Push token present',
            _yesNo(app.tokenPresent, unknown: 'unknown (not reported yet)'),
          ),
          _row('Notification permission', _yesNo(app.permission)),
          _row(
            'Privacy consent',
            _yesNo(app.consent, unknown: 'not changed this session'),
          ),
          _row(
            'Pushes enabled in app',
            _yesNo(app.sdkReady ? Pushee.pushEnabled : null),
          ),
          _row('Last SDK error', app.lastError ?? 'none'),
          _row(
            'Last notification',
            n == null
                ? 'none yet'
                : '${app.lastNotificationKind} at '
                      '${app.lastNotificationAt!.toIso8601String().substring(11, 19)}\n'
                      '${const JsonEncoder.withIndent('  ').convert({'id': n.id, 'title': n.title, 'body': n.body, 'imageUrl': n.imageUrl, 'launchUrl': n.launchUrl, 'actionId': n.actionId, 'silent': n.silent, 'data': n.data})}',
          ),
          const Divider(),
          const Padding(
            padding: EdgeInsets.fromLTRB(16, 8, 16, 0),
            child: Text(
              'In-app messages come from the dashboard. Adding to the cart, '
              'viewing a product and placing an order fire local events of the '
              'same name; these buttons fire more.',
            ),
          ),
          SwitchListTile(
            title: const Text('Pause in-app messages'),
            value: _inAppPaused,
            onChanged: (v) {
              v ? Pushee.inAppMessages.pause() : Pushee.inAppMessages.resume();
              setState(() => _inAppPaused = v);
            },
          ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Wrap(
              spacing: 8,
              children: [
                OutlinedButton(
                  onPressed: () {
                    Pushee.inAppMessages.triggerEvent('show_promo');
                    app.note('in-app event: show_promo');
                  },
                  child: const Text('Event "show_promo"'),
                ),
                OutlinedButton(
                  onPressed: () {
                    final tier = app.user?.tags['loyalty_tier'] ?? 'guest';
                    Pushee.inAppMessages.addTrigger('loyalty_tier', tier);
                    app.note('in-app trigger: loyalty_tier = $tier');
                  },
                  child: const Text('Trigger loyalty_tier'),
                ),
                OutlinedButton(
                  onPressed: () {
                    Pushee.inAppMessages.clearTriggers();
                    app.note('in-app triggers cleared');
                  },
                  child: const Text('Clear triggers'),
                ),
              ],
            ),
          ),
          const Divider(),
          ExpansionTile(
            title: Text('SDK log (${app.logs.length})'),
            children: [
              for (final line in app.logs.take(80))
                Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 16,
                    vertical: 2,
                  ),
                  child: Align(
                    alignment: Alignment.centerLeft,
                    child: Text(
                      line,
                      style: const TextStyle(
                        fontFamily: 'monospace',
                        fontSize: 11,
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _row(String label, String value, {String? copy}) => ListTile(
    dense: true,
    title: Text(label),
    subtitle: SelectableText(value),
    trailing: copy == null
        ? null
        : IconButton(
            tooltip: 'Copy',
            icon: const Icon(Icons.copy),
            onPressed: () => Clipboard.setData(ClipboardData(text: copy)),
          ),
  );
}
