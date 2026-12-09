import 'package:flutter/material.dart';
import 'package:pushee/pushee.dart';

import '../app_state.dart';

/// Explains pushes, asks for the permission and records privacy consent.
class OnboardingScreen extends StatelessWidget {
  const OnboardingScreen({super.key});

  static Route<void> route() => MaterialPageRoute(
    fullscreenDialog: true,
    builder: (_) => const OnboardingScreen(),
  );

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Welcome to Brewly')),
      body: ListenableBuilder(
        listenable: app,
        builder: (context, _) => ListView(
          padding: const EdgeInsets.all(24),
          children: [
            Icon(Icons.local_cafe, size: 72, color: theme.colorScheme.primary),
            const SizedBox(height: 16),
            Text(
              app.data.tagline,
              textAlign: TextAlign.center,
              style: theme.textTheme.headlineSmall,
            ),
            const SizedBox(height: 16),
            const Text(
              'We send a push when your order is ready, when fresh beans land '
              'at your store and for the occasional happy hour. Nothing else.',
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 24),
            Card(
              child: SwitchListTile(
                title: const Text('Share usage with Pushee'),
                subtitle: const Text(
                  'Privacy consent. Until it is on, the SDK sends nothing '
                  '(Pushee.setConsentGiven).',
                ),
                value: app.consent ?? false,
                onChanged: app.setConsent,
              ),
            ),
            const SizedBox(height: 16),
            FilledButton.icon(
              icon: const Icon(Icons.notifications_active),
              label: Text(
                app.permission == true
                    ? 'Notifications allowed'
                    : 'Allow notifications',
              ),
              onPressed: () async {
                final granted = await app.sdk(
                  'requestPermission',
                  Pushee.requestPermission,
                );
                await app.refreshPermission();
                if (!context.mounted) return;
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(
                    content: Text(
                      granted == true ? 'Notifications are on.' : 'Notifications are off. You can change this in Settings.',
                    ),
                  ),
                );
              },
            ),
            const SizedBox(height: 8),
            TextButton(
              onPressed: () => Navigator.of(context).pop(),
              child: const Text('Continue to the menu'),
            ),
          ],
        ),
      ),
    );
  }
}
