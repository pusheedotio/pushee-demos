namespace Brewly.Pages;

/// <summary>Screen 3: cart and checkout, also the target of brewly://orders/latest.</summary>
public sealed class CartPage : ContentPage
{
    private string? lastOrderId;

    protected override void OnAppearing()
    {
        base.OnAppearing();
        AppState.Changed += Render;
        Render();
    }

    protected override void OnDisappearing()
    {
        AppState.Changed -= Render;
        base.OnDisappearing();
    }

    private void Render()
    {
        var body = Ui.Stack(Ui.Title("Cart"));
        if (lastOrderId != null)
        {
            body.Children.Add(Ui.Note("Latest order: " + lastOrderId));
        }

        if (AppState.Cart.Count == 0)
        {
            body.Children.Add(Ui.Text("Your cart is empty."));
        }
        else
        {
            foreach (var line in AppState.Cart)
            {
                body.Children.Add(Ui.Row(
                    Ui.Text(line.Quantity + " × " + line.Product.Name),
                    Ui.Text(BrewlyData.Price(line.Product.Price * line.Quantity))));
            }

            body.Children.Add(Ui.Row(Ui.Heading("Total"), Ui.Heading(BrewlyData.Price(AppState.CartTotal))));
            body.Children.Add(Ui.Primary("Place order", PlaceOrder));
        }

        Ui.Page(this, "Cart", body);
    }

    private void PlaceOrder()
    {
        var orderId = "ord_" + DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var total = Math.Round(AppState.CartTotal, 2);
        Sdk.Track("order_placed", new Dictionary<string, object?>
        {
            ["order_id"] = orderId,
            ["total"] = total,
            ["items"] = AppState.CartItems,
        }, total);

        AppState.OrdersCount++;
        Sdk.SetTags(new Dictionary<string, object?> { ["orders_count"] = AppState.OrdersCount });

        lastOrderId = orderId;
        AppState.Cart.Clear();
        AppState.Notify();
    }
}
