import 'package:flutter/material.dart';
import 'package:pushee/pushee.dart';

import '../app_state.dart';
import 'onboarding_screen.dart';

class AccountScreen extends StatelessWidget {
  const AccountScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final user = app.user;
    return Scaffold(
      appBar: AppBar(title: const Text('Account')),
      body: ListView(
        children: [
          if (user == null) ...[
            const Padding(
              padding: EdgeInsets.fromLTRB(16, 16, 16, 8),
              child: Text(
                'Sign in as one of the demo users (Pushee.login with their '
                'external id, then their tags).',
              ),
            ),
            for (final u in app.data.users)
              ListTile(
                leading: CircleAvatar(child: Text(u.name[0])),
                title: Text(u.name),
                subtitle: Text(
                  '${u.externalId} · ${u.tags['loyalty_tier']} · ${u.tags['city']}',
                ),
                onTap: () => app.signIn(u),
              ),
          ] else ...[
            ListTile(
              leading: CircleAvatar(child: Text(user.name[0])),
              title: Text(user.name),
              subtitle: Text('${user.email}\n${user.externalId}'),
              isThreeLine: true,
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final key in ['loyalty_tier', 'favorite_drink', 'city'])
                    Chip(label: Text('$key: ${user.tags[key]}')),
                  Chip(label: Text('orders_count: ${app.ordersCount}')),
                  if (app.store != null)
                    Chip(label: Text('store: ${app.store!.id}')),
                ],
              ),
            ),
            const Padding(
              padding: EdgeInsets.fromLTRB(16, 24, 16, 8),
              child: Text('Your store'),
            ),
            for (final s in app.data.stores)
              ListTile(
                leading: Icon(
                  app.store?.id == s.id
                      ? Icons.radio_button_checked
                      : Icons.radio_button_unchecked,
                ),
                title: Text(s.name),
                subtitle: Text(s.city),
                onTap: () => app.selectStore(s),
              ),
            Padding(
              padding: const EdgeInsets.all(16),
              child: OutlinedButton.icon(
                icon: const Icon(Icons.logout),
                label: const Text('Sign out'),
                onPressed: app.signOut,
              ),
            ),
          ],
          const Divider(),
          SwitchListTile(
            title: const Text('Brewly pushes'),
            subtitle: const Text('In-app opt-out (Pushee.setPushEnabled)'),
            value: app.sdkReady && Pushee.pushEnabled,
            onChanged: (v) async {
              await app.sdk('setPushEnabled', () => Pushee.setPushEnabled(v));
              app.note('push enabled: $v');
            },
          ),
          ListTile(
            leading: const Icon(Icons.privacy_tip_outlined),
            title: const Text('Notifications & privacy'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => Navigator.of(context).push(OnboardingScreen.route()),
          ),
        ],
      ),
    );
  }
}
