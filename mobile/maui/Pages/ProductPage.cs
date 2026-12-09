namespace Brewly.Pages;

/// <summary>Product detail (route "product?id=..."), also the target of brewly://products/&lt;id&gt;.</summary>
public sealed class ProductPage : ContentPage, IQueryAttributable
{
    public void ApplyQueryAttributes(IDictionary<string, object> query)
    {
        var id = query.TryGetValue("id", out var value) ? value?.ToString() : null;
        if (id == null || BrewlyData.FindProduct(id) is not { } product)
        {
            Ui.Page(this, "Product", Ui.Text("Unknown product."));
            return;
        }

        Sdk.Track("product_viewed", new Dictionary<string, object?> { ["product_id"] = product.Id });

        Ui.Page(this, product.Name, Ui.Stack(
            new Image { Source = product.Image, HeightRequest = 240, Aspect = Aspect.AspectFill },
            Ui.Title(product.Name),
            Ui.Note(product.Category),
            Ui.Text(BrewlyData.Price(product.Price)),
            Ui.Primary("Add to cart", () =>
            {
                AppState.AddToCart(product);
                Sdk.Track("added_to_cart", new Dictionary<string, object?>
                {
                    ["product_id"] = product.Id,
                    ["price"] = product.Price,
                });
                _ = DisplayAlert("Added", product.Name + " is in your cart.", "OK");
            })));
    }
}
