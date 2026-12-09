namespace Brewly;

// Embedded copy of data/brewly.json (the app cannot read the repo root at runtime).

public sealed record Product(string Id, string Name, double Price, string Category, string Image);

public sealed record DemoUser(string ExternalId, string Name, string Email, string LoyaltyTier, string FavoriteDrink, string City, int OrdersCount);

public sealed record Store(string Id, string Name, string City);

public static class BrewlyData
{
    public const string AppName = "Brewly";
    public const string Tagline = "Fresh coffee, brought back to you.";
    public const string Currency = "EUR";

    public static readonly IReadOnlyList<Product> Products = new[]
    {
        new Product("prod_espresso", "Espresso", 2.40, "coffee", "https://images.unsplash.com/photo-1510591509098-f4fdc6d0ff04?w=600"),
        new Product("prod_flat_white", "Flat White", 3.60, "coffee", "https://images.unsplash.com/photo-1577968897966-3d4325b36b61?w=600"),
        new Product("prod_cappuccino", "Cappuccino", 3.40, "coffee", "https://images.unsplash.com/photo-1572442388796-11668a67e53d?w=600"),
        new Product("prod_cold_brew", "Cold Brew", 3.90, "coffee", "https://images.unsplash.com/photo-1461023058943-07fcbe16d735?w=600"),
        new Product("prod_matcha_latte", "Matcha Latte", 4.20, "tea", "https://images.unsplash.com/photo-1515823064-d6e0c04616a7?w=600"),
        new Product("prod_croissant", "Butter Croissant", 2.80, "bakery", "https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=600"),
        new Product("prod_beans_ethiopia", "Ethiopia Yirgacheffe Beans 250g", 12.90, "beans", "https://images.unsplash.com/photo-1559056199-641a0ac8b55e?w=600"),
        new Product("prod_beans_brazil", "Brazil Santos Beans 250g", 10.90, "beans", "https://images.unsplash.com/photo-1587734195503-904fca47e0e9?w=600"),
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

    public static Product? FindProduct(string id) => Products.FirstOrDefault(p => p.Id == id);

    public static string Price(double amount) => amount.ToString("0.00", System.Globalization.CultureInfo.InvariantCulture) + " " + Currency;
}
