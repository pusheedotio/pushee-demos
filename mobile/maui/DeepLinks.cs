namespace Brewly;

/// <summary>
/// Routes brewly:// links from a tapped push:
///   brewly://products/&lt;id&gt;  opens that product
///   brewly://orders/latest    opens the cart
/// A link that arrives before the shell is ready (cold start) waits in <see cref="pending"/>.
/// </summary>
public static class DeepLinks
{
    private static string? pending;
    private static bool shellReady;

    public static void Open(string? link)
    {
        if (string.IsNullOrEmpty(link))
        {
            return;
        }

        MainThread.BeginInvokeOnMainThread(() =>
        {
            pending = link;
            if (shellReady)
            {
                _ = NavigatePendingAsync();
            }
        });
    }

    /// <summary>Called by <see cref="AppShell"/> once it is on screen.</summary>
    public static void ShellReady()
    {
        shellReady = true;
        _ = NavigatePendingAsync();
    }

    private static async Task NavigatePendingAsync()
    {
        var link = pending;
        pending = null;
        if (link == null || !Uri.TryCreate(link, UriKind.Absolute, out var uri) || uri.Scheme != "brewly")
        {
            return;
        }

        var segment = uri.AbsolutePath.Trim('/');
        try
        {
            if (uri.Host == "products" && BrewlyData.FindProduct(segment) is { } product)
            {
                await Shell.Current.GoToAsync("//menu/product?id=" + Uri.EscapeDataString(product.Id));
            }
            else if (uri.Host == "orders" && segment == "latest")
            {
                await Shell.Current.GoToAsync("//cart");
            }
        }
        catch (Exception e)
        {
            AppState.SetError("deep link " + link + ": " + e.Message);
        }
    }
}
