import 'package:flutter/material.dart';

import '../app_state.dart';
import '../data.dart';
import 'product_screen.dart';

class MenuScreen extends StatelessWidget {
  const MenuScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final products = app.data.products;
    return Scaffold(
      appBar: AppBar(title: const Text('Brewly menu')),
      body: ListView.separated(
        itemCount: products.length,
        separatorBuilder: (_, _) => const Divider(height: 1),
        itemBuilder: (context, i) {
          final p = products[i];
          return ListTile(
            leading: ProductImage(product: p, size: 56),
            title: Text(p.name),
            subtitle: Text(p.category),
            trailing: Text(euro(p.price)),
            onTap: () => Navigator.of(context).push(ProductScreen.route(p)),
          );
        },
      ),
    );
  }
}

class ProductImage extends StatelessWidget {
  const ProductImage({super.key, required this.product, required this.size});

  final Product product;
  final double size;

  @override
  Widget build(BuildContext context) {
    final fallback = Container(
      width: size,
      height: size,
      color: Theme.of(context).colorScheme.surfaceContainerHighest,
      child: const Icon(Icons.local_cafe),
    );
    return ClipRRect(
      borderRadius: BorderRadius.circular(8),
      child: Image.network(
        product.image,
        width: size,
        height: size,
        fit: BoxFit.cover,
        errorBuilder: (_, _, _) => fallback,
      ),
    );
  }
}
