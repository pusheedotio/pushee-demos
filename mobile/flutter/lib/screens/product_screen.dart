import 'package:flutter/material.dart';
import 'package:pushee/pushee.dart';

import '../app_state.dart';
import '../data.dart';
import 'menu_screen.dart';

class ProductScreen extends StatefulWidget {
  const ProductScreen({super.key, required this.product});

  final Product product;

  static Route<void> route(Product product) =>
      MaterialPageRoute(builder: (_) => ProductScreen(product: product));

  @override
  State<ProductScreen> createState() => _ProductScreenState();
}

class _ProductScreenState extends State<ProductScreen> {
  @override
  void initState() {
    super.initState();
    final id = widget.product.id;
    app.sdk(
      'trackEvent product_viewed',
      () => Pushee.trackEvent('product_viewed', properties: {'product_id': id}),
    );
    // In-app messages with an `event` condition on product_viewed show now.
    Pushee.inAppMessages.triggerEvent('product_viewed');
  }

  @override
  Widget build(BuildContext context) {
    final p = widget.product;
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(p.name)),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          ProductImage(product: p, size: MediaQuery.sizeOf(context).width - 32),
          const SizedBox(height: 16),
          Text(p.name, style: theme.textTheme.headlineSmall),
          const SizedBox(height: 4),
          Text('${p.category} · ${euro(p.price)}'),
          const SizedBox(height: 24),
          FilledButton.icon(
            icon: const Icon(Icons.add_shopping_cart),
            label: const Text('Add to cart'),
            onPressed: () async {
              await app.addToCart(p);
              if (!context.mounted) return;
              ScaffoldMessenger.of(context).showSnackBar(
                SnackBar(
                  content: Text('${p.name} added to your cart.'),
                  action: SnackBarAction(
                    label: 'View cart',
                    onPressed: () {
                      Navigator.of(context).popUntil((r) => r.isFirst);
                      app.selectTab(1);
                    },
                  ),
                ),
              );
            },
          ),
        ],
      ),
    );
  }
}
