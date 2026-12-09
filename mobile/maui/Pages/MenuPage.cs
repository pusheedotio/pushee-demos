namespace Brewly.Pages;

/// <summary>Screen 2: the product list. Tapping a product opens it (which tracks product_viewed).</summary>
public sealed class MenuPage : ContentPage
{
    public MenuPage()
    {
        var list = Ui.Stack(Ui.Title("Menu"), Ui.Note(BrewlyData.Tagline));
        foreach (var product in BrewlyData.Products)
        {
            list.Children.Add(Row(product));
        }

        Ui.Page(this, "Menu", list);
    }

    private static View Row(Product product)
    {
        var row = new Grid
        {
            ColumnSpacing = 12,
            ColumnDefinitions = { new ColumnDefinition(new GridLength(64)), new ColumnDefinition(GridLength.Star) },
        };
        row.Add(new Image { Source = product.Image, HeightRequest = 64, WidthRequest = 64, Aspect = Aspect.AspectFill }, 0, 0);
        row.Add(Ui.Stack(Ui.Text(product.Name), Ui.Note(product.Category + " · " + BrewlyData.Price(product.Price))), 1, 0);

        var tap = new TapGestureRecognizer();
        tap.Tapped += async (_, _) => await Shell.Current.GoToAsync("product?id=" + Uri.EscapeDataString(product.Id));
        row.GestureRecognizers.Add(tap);
        return row;
    }
}
