using Pushee;
using Pushee.Maui;

namespace Brewly;

/// <summary>In-memory demo state shared by the pages, plus what the status screen shows.</summary>
public static class AppState
{
    public static readonly List<CartLine> Cart = new();
    public static DemoUser? CurrentUser { get; set; }
    public static Store? SelectedStore { get; set; }
    public static int OrdersCount { get; set; }

    /// <summary>Result of the last <see cref="PusheeClient.RequestPermissionAsync"/> (null: not asked in this launch).</summary>
    public static bool? PermissionGranted { get; set; }
    public static string? LastError { get; private set; }
    public static string? LastPayload { get; private set; }

    /// <summary>Pushes seen in this launch (received in the foreground or opened).</summary>
    public static readonly List<string> SeenNotifications = new();

    /// <summary>Raised on the main thread whenever something a page shows changed.</summary>
    public static event Action? Changed;

    public static double CartTotal => Cart.Sum(l => l.Product.Price * l.Quantity);
    public static int CartItems => Cart.Sum(l => l.Quantity);

    public static void AddToCart(Product product)
    {
        var line = Cart.FirstOrDefault(l => l.Product.Id == product.Id);
        if (line == null)
        {
            Cart.Add(new CartLine(product));
        }
        else
        {
            line.Quantity++;
        }

        Notify();
    }

    public static void SetError(string message)
    {
        LastError = DateTime.Now.ToString("HH:mm:ss") + " " + message;
        Notify();
    }

    public static void RecordNotification(string source, PusheeNotification n)
    {
        var data = string.Join(", ", n.Data.Select(kv => kv.Key + "=" + kv.Value));
        LastPayload =
            $"{source} at {DateTime.Now:HH:mm:ss}\n" +
            $"id: {n.NotificationId ?? "-"}\n" +
            $"title: {n.Title ?? "-"}\n" +
            $"body: {n.Body ?? "-"}\n" +
            $"launch url: {n.LaunchUrl ?? "-"}\n" +
            $"silent: {n.Silent}\n" +
            $"data: {(data.Length == 0 ? "-" : data)}";
        SeenNotifications.Insert(0, $"[{source}] {n.Title ?? "(no title)"}: {n.Body ?? ""}");
        Notify();
    }

    public static void Notify() => MainThread.BeginInvokeOnMainThread(() => Changed?.Invoke());
}

public sealed class CartLine
{
    public CartLine(Product product) => Product = product;

    public Product Product { get; }
    public int Quantity { get; set; } = 1;
}

/// <summary>
/// Thin wrapper over <see cref="PusheeMaui.Client"/>: calls are fire-and-forget from the UI, and a failure
/// (no real app key, no network, consent missing, validation) lands on the status screen instead of crashing.
/// </summary>
public static class Sdk
{
    public static PusheeClient? Client
    {
        get
        {
            try
            {
                return PusheeMaui.Client;
            }
            catch (PusheeException)
            {
                return null;
            }
        }
    }

    public static async void Fire(string what, Func<PusheeClient, Task> call)
    {
        var client = Client;
        if (client == null)
        {
            AppState.SetError(what + ": the SDK is not initialized");
            return;
        }

        try
        {
            await call(client);
            System.Diagnostics.Debug.WriteLine("[Brewly] " + what + " ok");
        }
        catch (PusheeException e)
        {
            AppState.SetError($"{what}: {e.Code}: {e.Message}");
        }
        catch (Exception e)
        {
            AppState.SetError($"{what}: {e.Message}");
        }
    }

    public static void Track(string name, Dictionary<string, object?> properties, double? value = null) =>
        Fire("track " + name, c => c.TrackEventAsync(name, properties, value));

    public static void SetTags(Dictionary<string, object?> tags) =>
        Fire("set tags " + string.Join(",", tags.Keys), c => c.SetTagsAsync(tags));
}
