#nullable enable
using System.Collections.Generic;
using System.Globalization;

namespace Brewly
{
    // Embedded copy of data/brewly.json (the app cannot read the repo root at runtime).
    // Plain classes, not records: Unity's C# compiler has no IsExternalInit.

    public sealed class Product
    {
        public Product(string id, string name, double price, string category)
        {
            Id = id;
            Name = name;
            Price = price;
            Category = category;
        }

        public string Id { get; }
        public string Name { get; }
        public double Price { get; }
        public string Category { get; }
    }

    public sealed class DemoUser
    {
        public DemoUser(string externalId, string name, string email, string loyaltyTier, string favoriteDrink, string city, int ordersCount)
        {
            ExternalId = externalId;
            Name = name;
            Email = email;
            LoyaltyTier = loyaltyTier;
            FavoriteDrink = favoriteDrink;
            City = city;
            OrdersCount = ordersCount;
        }

        public string ExternalId { get; }
        public string Name { get; }
        public string Email { get; }
        public string LoyaltyTier { get; }
        public string FavoriteDrink { get; }
        public string City { get; }
        public int OrdersCount { get; }
    }

    public sealed class Store
    {
        public Store(string id, string name, string city)
        {
            Id = id;
            Name = name;
            City = city;
        }

        public string Id { get; }
        public string Name { get; }
        public string City { get; }
    }

    public static class BrewlyData
    {
        public const string AppName = "Brewly";
        public const string Tagline = "Fresh coffee, brought back to you.";
        public const string Currency = "EUR";

        public static readonly IReadOnlyList<Product> Products = new[]
        {
            new Product("prod_espresso", "Espresso", 2.40, "coffee"),
            new Product("prod_flat_white", "Flat White", 3.60, "coffee"),
            new Product("prod_cappuccino", "Cappuccino", 3.40, "coffee"),
            new Product("prod_cold_brew", "Cold Brew", 3.90, "coffee"),
            new Product("prod_matcha_latte", "Matcha Latte", 4.20, "tea"),
            new Product("prod_croissant", "Butter Croissant", 2.80, "bakery"),
            new Product("prod_beans_ethiopia", "Ethiopia Yirgacheffe Beans 250g", 12.90, "beans"),
            new Product("prod_beans_brazil", "Brazil Santos Beans 250g", 10.90, "beans"),
        };

        public static readonly IReadOnlyList<DemoUser> Users = new[]
        {
            new DemoUser("user_1001", "Mara Lindqvist", "mara@example.com", "gold", "flat_white", "Hamburg", 27),
            new DemoUser("user_1002", "Jonas Weber", "jonas@example.com", "silver", "espresso", "Berlin", 9),
            new DemoUser("user_1003", "Aiko Tanaka", "aiko@example.com", "bronze", "matcha_latte", "Munich", 3),
            new DemoUser("user_1004", "Luca Romano", "luca@example.com", "gold", "cappuccino", "Hamburg", 41),
            new DemoUser("user_1005", "Sofia Novak", "sofia@example.com", "bronze", "cold_brew", "Cologne", 1),
        };

        public static readonly IReadOnlyList<Store> Stores = new[]
        {
            new Store("store_hh", "Brewly Schanze", "Hamburg"),
            new Store("store_ber", "Brewly Kreuzberg", "Berlin"),
            new Store("store_muc", "Brewly Glockenbach", "Munich"),
        };

        public static Product? FindProduct(string id)
        {
            foreach (var p in Products)
            {
                if (p.Id == id)
                {
                    return p;
                }
            }

            return null;
        }

        public static string Price(double amount) => amount.ToString("0.00", CultureInfo.InvariantCulture) + " " + Currency;
    }
}
