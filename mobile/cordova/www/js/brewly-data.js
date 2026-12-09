// Copy of data/brewly.json (the WebView cannot read the repo root). Regenerate after changing the data.
window.BREWLY_DATA = {
  "app": {
    "name": "Brewly",
    "tagline": "Fresh coffee, brought back to you.",
    "currency": "EUR",
    "deep_link_scheme": "brewly"
  },
  "users": [
    { "external_id": "user_1001", "name": "Mara Lindqvist", "email": "mara@example.com", "phone": "+4915100001001", "language": "en", "tags": { "loyalty_tier": "gold", "favorite_drink": "flat_white", "city": "Hamburg", "orders_count": "27" } },
    { "external_id": "user_1002", "name": "Jonas Weber", "email": "jonas@example.com", "phone": "+4915100001002", "language": "de", "tags": { "loyalty_tier": "silver", "favorite_drink": "espresso", "city": "Berlin", "orders_count": "9" } },
    { "external_id": "user_1003", "name": "Aiko Tanaka", "email": "aiko@example.com", "phone": "+4915100001003", "language": "en", "tags": { "loyalty_tier": "bronze", "favorite_drink": "matcha_latte", "city": "Munich", "orders_count": "3" } },
    { "external_id": "user_1004", "name": "Luca Romano", "email": "luca@example.com", "phone": "+4915100001004", "language": "en", "tags": { "loyalty_tier": "gold", "favorite_drink": "cappuccino", "city": "Hamburg", "orders_count": "41" } },
    { "external_id": "user_1005", "name": "Sofia Novak", "email": "sofia@example.com", "phone": "+4915100001005", "language": "de", "tags": { "loyalty_tier": "bronze", "favorite_drink": "cold_brew", "city": "Cologne", "orders_count": "1" } }
  ],
  "products": [
    { "id": "prod_espresso", "name": "Espresso", "price": 2.40, "category": "coffee", "image": "https://images.unsplash.com/photo-1510591509098-f4fdc6d0ff04?w=600" },
    { "id": "prod_flat_white", "name": "Flat White", "price": 3.60, "category": "coffee", "image": "https://images.unsplash.com/photo-1577968897966-3d4325b36b61?w=600" },
    { "id": "prod_cappuccino", "name": "Cappuccino", "price": 3.40, "category": "coffee", "image": "https://images.unsplash.com/photo-1572442388796-11668a67e53d?w=600" },
    { "id": "prod_cold_brew", "name": "Cold Brew", "price": 3.90, "category": "coffee", "image": "https://images.unsplash.com/photo-1461023058943-07fcbe16d735?w=600" },
    { "id": "prod_matcha_latte", "name": "Matcha Latte", "price": 4.20, "category": "tea", "image": "https://images.unsplash.com/photo-1515823064-d6e0c04616a7?w=600" },
    { "id": "prod_croissant", "name": "Butter Croissant", "price": 2.80, "category": "bakery", "image": "https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=600" },
    { "id": "prod_beans_ethiopia", "name": "Ethiopia Yirgacheffe Beans 250g", "price": 12.90, "category": "beans", "image": "https://images.unsplash.com/photo-1559056199-641a0ac8b55e?w=600" },
    { "id": "prod_beans_brazil", "name": "Brazil Santos Beans 250g", "price": 10.90, "category": "beans", "image": "https://images.unsplash.com/photo-1587734195503-904fca47e0e9?w=600" }
  ],
  "stores": [
    { "id": "store_hh", "name": "Brewly Schanze", "city": "Hamburg" },
    { "id": "store_ber", "name": "Brewly Kreuzberg", "city": "Berlin" },
    { "id": "store_muc", "name": "Brewly Glockenbach", "city": "Munich" }
  ],
  "events": [
    { "name": "product_viewed", "properties": ["product_id"] },
    { "name": "added_to_cart", "properties": ["product_id", "price"] },
    { "name": "order_placed", "properties": ["order_id", "total", "items"] },
    { "name": "store_selected", "properties": ["store_id"] }
  ],
  "segments": [
    { "name": "Gold members", "filter": { "tag": "loyalty_tier", "relation": "=", "value": "gold" } },
    { "name": "Hamburg regulars", "filter": { "tag": "city", "relation": "=", "value": "Hamburg" } },
    { "name": "Cold brew fans", "filter": { "tag": "favorite_drink", "relation": "=", "value": "cold_brew" } }
  ],
  "templates": [
    { "name": "Order ready", "title": "Your {{drink}} is ready ☕", "body": "Pick it up at {{store}} — still hot.", "url": "brewly://orders/latest" },
    { "name": "Back in stock", "title": "{{product}} is back", "body": "Freshly roasted and waiting for you.", "url": "brewly://products/{{product_id}}" }
  ],
  "campaigns": [
    { "title": "Happy hour: 2 for 1 flat whites", "body": "Today 15–17h at every Brewly. Bring a friend.", "url": "brewly://products/prod_flat_white", "segment": "Gold members" },
    { "title": "New beans just landed", "body": "Ethiopia Yirgacheffe — bright, floral, limited.", "url": "brewly://products/prod_beans_ethiopia", "segment": "Hamburg regulars" },
    { "title": "Cold brew season is here", "body": "Your favourite is back on tap. 10% off this week.", "url": "brewly://products/prod_cold_brew", "segment": "Cold brew fans" }
  ]
}
;
