import 'dart:convert';

import 'package:flutter/services.dart';

/// The Brewly dummy data, loaded from `assets/brewly.json` (a copy of the
/// repo's `data/brewly.json`).
class BrewlyData {
  BrewlyData._(this.tagline, this.users, this.products, this.stores);

  final String tagline;
  final List<BrewlyUser> users;
  final List<Product> products;
  final List<Store> stores;

  static Future<BrewlyData> load() async {
    final json = jsonDecode(
      await rootBundle.loadString('assets/brewly.json'),
    ) as Map<String, dynamic>;
    List<Map<String, dynamic>> list(String key) =>
        (json[key] as List).cast<Map<String, dynamic>>();
    return BrewlyData._(
      (json['app'] as Map<String, dynamic>)['tagline'] as String,
      list('users').map(BrewlyUser.fromJson).toList(),
      list('products').map(Product.fromJson).toList(),
      list('stores').map(Store.fromJson).toList(),
    );
  }

  Product? product(String id) {
    for (final p in products) {
      if (p.id == id) return p;
    }
    return null;
  }
}

class BrewlyUser {
  BrewlyUser.fromJson(Map<String, dynamic> json)
    : externalId = json['external_id'] as String,
      name = json['name'] as String,
      email = json['email'] as String,
      tags = (json['tags'] as Map).cast<String, String>();

  final String externalId;
  final String name;
  final String email;
  final Map<String, String> tags;
}

class Product {
  Product.fromJson(Map<String, dynamic> json)
    : id = json['id'] as String,
      name = json['name'] as String,
      price = (json['price'] as num).toDouble(),
      category = json['category'] as String,
      image = json['image'] as String;

  final String id;
  final String name;
  final double price;
  final String category;
  final String image;
}

class Store {
  Store.fromJson(Map<String, dynamic> json)
    : id = json['id'] as String,
      name = json['name'] as String,
      city = json['city'] as String;

  final String id;
  final String name;
  final String city;
}

String euro(double amount) => '€${amount.toStringAsFixed(2)}';
