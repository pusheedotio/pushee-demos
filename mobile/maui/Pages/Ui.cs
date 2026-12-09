namespace Brewly.Pages;

/// <summary>Tiny view helpers so the pages stay short (plain C#, no XAML).</summary>
public static class Ui
{
    public static readonly Color Espresso = Color.FromArgb("#3B2A20");
    public static readonly Color Crema = Color.FromArgb("#F4EDE4");
    public static readonly Color Muted = Color.FromArgb("#7A6A5F");

    public static Label Title(string text) => new()
    {
        Text = text,
        FontSize = 26,
        FontAttributes = FontAttributes.Bold,
        TextColor = Espresso,
    };

    public static Label Heading(string text) => new()
    {
        Text = text,
        FontSize = 18,
        FontAttributes = FontAttributes.Bold,
        TextColor = Espresso,
        Margin = new Thickness(0, 12, 0, 0),
    };

    public static Label Text(string text) => new() { Text = text, FontSize = 15, TextColor = Colors.Black };

    public static Label Note(string text) => new() { Text = text, FontSize = 13, TextColor = Muted };

    public static Button Primary(string text, Action onClick)
    {
        var b = new Button { Text = text, BackgroundColor = Espresso, TextColor = Colors.White, CornerRadius = 10 };
        b.Clicked += (_, _) => onClick();
        return b;
    }

    public static Button Secondary(string text, Action onClick)
    {
        var b = new Button { Text = text, BackgroundColor = Crema, TextColor = Espresso, CornerRadius = 10 };
        b.Clicked += (_, _) => onClick();
        return b;
    }

    public static ContentPage Page(ContentPage page, string title, View body)
    {
        page.Title = title;
        page.BackgroundColor = Colors.White;
        page.Content = new ScrollView { Content = new VerticalStackLayout { Padding = 20, Spacing = 12, Children = { body } } };
        return page;
    }

    public static VerticalStackLayout Stack(params View[] views)
    {
        var s = new VerticalStackLayout { Spacing = 10 };
        foreach (var v in views)
        {
            s.Children.Add(v);
        }

        return s;
    }

    public static View Row(View left, View right) => new Grid
    {
        ColumnDefinitions = { new ColumnDefinition(GridLength.Star), new ColumnDefinition(GridLength.Auto) },
        Children = { left, WithColumn(right, 1) },
    };

    private static View WithColumn(View v, int column)
    {
        Grid.SetColumn(v, column);
        return v;
    }
}
