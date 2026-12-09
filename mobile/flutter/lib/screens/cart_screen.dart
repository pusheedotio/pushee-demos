import 'package:flutter/material.dart';

import '../app_state.dart';
import '../data.dart';

class CartScreen extends StatelessWidget {
  const CartScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final lines = app.cart.entries.toList();
    return Scaffold(
      appBar: AppBar(title: const Text('Your cart')),
      body: ListView(
        children: [
          if (app.latestOrderId != null)
            Card(
              margin: const EdgeInsets.all(16),
              child: ListTile(
                leading: const Icon(Icons.receipt_long),
                title: Text('Latest order ${app.latestOrderId}'),
                subtitle: Text(
                  'Total ${euro(app.latestOrderTotal ?? 0)}'
                  '${app.store == null ? '' : ' · pick up at ${app.store!.name}'}',
                ),
              ),
            ),
          if (lines.isEmpty)
            const Padding(
              padding: EdgeInsets.all(32),
              child: Text(
                'Your cart is empty. Pick something from the menu.',
                textAlign: TextAlign.center,
              ),
            ),
          for (final line in lines)
            ListTile(
              title: Text(app.data.product(line.key)?.name ?? line.key),
              subtitle: Text(
                '${line.value} × ${euro(app.data.product(line.key)?.price ?? 0)}',
              ),
              trailing: IconButton(
                tooltip: 'Remove one',
                icon: const Icon(Icons.remove_circle_outline),
                onPressed: () => app.removeFromCart(line.key),
              ),
            ),
          if (lines.isNotEmpty) ...[
            const Divider(),
            ListTile(
              title: const Text('Total'),
              trailing: Text(
                euro(app.cartTotal),
                style: Theme.of(context).textTheme.titleMedium,
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(16),
              child: FilledButton(
                onPressed: () async {
                  final id = await app.placeOrder();
                  if (!context.mounted || id == null) return;
                  ScaffoldMessenger.of(
                    context,
                  ).showSnackBar(SnackBar(content: Text('Order $id placed.')));
                },
                child: const Text('Place order'),
              ),
            ),
          ],
        ],
      ),
    );
  }
}
