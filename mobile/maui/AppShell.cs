using Brewly.Pages;

namespace Brewly;

public sealed class AppShell : Shell
{
    private const string OnboardedKey = "brewly.onboarded";
    private bool appeared;

    public AppShell()
    {
        Routing.RegisterRoute("product", typeof(ProductPage));

        var tabs = new TabBar();
        tabs.Items.Add(MakeTab("Menu", "menu", typeof(MenuPage)));
        tabs.Items.Add(MakeTab("Cart", "cart", typeof(CartPage)));
        tabs.Items.Add(MakeTab("Account", "account", typeof(AccountPage)));
        tabs.Items.Add(MakeTab("Inbox", "inbox", typeof(InboxPage)));
        tabs.Items.Add(MakeTab("Status", "status", typeof(StatusPage)));
        Items.Add(tabs);
    }

    private static ShellContent MakeTab(string title, string route, Type page) => new()
    {
        Title = title,
        Route = route,
        ContentTemplate = new DataTemplate(page),
    };

    protected override async void OnAppearing()
    {
        base.OnAppearing();
        if (appeared)
        {
            return;
        }

        appeared = true;
        if (!Preferences.Default.Get(OnboardedKey, false))
        {
            await Navigation.PushModalAsync(new OnboardingPage(() => Preferences.Default.Set(OnboardedKey, true)));
        }

        DeepLinks.ShellReady();
    }
}
