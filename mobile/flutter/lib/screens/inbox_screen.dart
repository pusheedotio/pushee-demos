import 'package:flutter/material.dart';
import 'package:pushee/pushee.dart';

import '../app_state.dart';
import '../deep_links.dart';

/// The SDK's drop-in Message Center: pull to refresh, paging, swipe to
/// delete, tap marks read, "Mark all read" bar.
class InboxScreen extends StatelessWidget {
  const InboxScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Inbox')),
      body: app.sdkReady
          ? PusheeInbox(
              onSelect: (message) {
                final link = message.deepLink;
                if (link != null) openDeepLink(link);
              },
            )
          : const Center(
              child: Padding(
                padding: EdgeInsets.all(32),
                child: Text(
                  'The inbox needs the Pushee SDK. See the Status tab.',
                  textAlign: TextAlign.center,
                ),
              ),
            ),
    );
  }
}
