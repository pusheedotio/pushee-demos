namespace Brewly.Pages;

/// <summary>Screen 4: pick a dummy user to sign in (SDK login + tags), choose a store, sign out.</summary>
public sealed class AccountPage : ContentPage
{
    private static readonly string[] UserTags = { "loyalty_tier", "favorite_drink", "city", "orders_count", "store" };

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
        var body = Ui.Stack(Ui.Title("Account"));
        var user = AppState.CurrentUser;
        if (user == null)
        {
            body.Children.Add(Ui.Text("Sign in as one of the demo customers:"));
            foreach (var u in BrewlyData.Users)
            {
                body.Children.Add(Ui.Secondary($"{u.Name} · {u.LoyaltyTier} · {u.City}", () => SignIn(u)));
            }
        }
        else
        {
            body.Children.Add(Ui.Text($"Signed in as {user.Name} ({user.ExternalId})"));
            body.Children.Add(Ui.Note($"{user.Email} · {user.LoyaltyTier} · favourite: {user.FavoriteDrink} · {AppState.OrdersCount} orders"));
            body.Children.Add(Ui.Secondary("Sign out", SignOut));
        }

        body.Children.Add(Ui.Heading("Your store"));
        var picker = new Picker { Title = "Choose a store", ItemsSource = BrewlyData.Stores.Select(s => $"{s.Name} ({s.City})").ToList() };
        if (AppState.SelectedStore is { } selected)
        {
            picker.SelectedIndex = BrewlyData.Stores.ToList().IndexOf(selected);
        }

        picker.SelectedIndexChanged += (_, _) =>
        {
            if (picker.SelectedIndex < 0)
            {
                return;
            }

            var store = BrewlyData.Stores[picker.SelectedIndex];
            if (store == AppState.SelectedStore)
            {
                return;
            }

            AppState.SelectedStore = store;
            Sdk.Track("store_selected", new Dictionary<string, object?> { ["store_id"] = store.Id });
            Sdk.SetTags(new Dictionary<string, object?> { ["store"] = store.Id });
        };
        body.Children.Add(picker);

        Ui.Page(this, "Account", body);
    }

    private void SignIn(DemoUser user)
    {
        AppState.CurrentUser = user;
        AppState.OrdersCount = user.OrdersCount;

        // No identity hash: the demo project runs without identity verification. With it on, fetch the
        // hash from your backend (the server demos serve POST /identity-hash) and pass it as 2nd argument.
        Sdk.Fire("login " + user.ExternalId, c => c.LoginAsync(user.ExternalId));
        Sdk.SetTags(new Dictionary<string, object?>
        {
            ["loyalty_tier"] = user.LoyaltyTier,
            ["favorite_drink"] = user.FavoriteDrink,
            ["city"] = user.City,
        });
        AppState.Notify();
    }

    private void SignOut()
    {
        AppState.CurrentUser = null;
        AppState.SelectedStore = null;
        AppState.OrdersCount = 0;
        Sdk.Fire("logout", c => c.LogoutAsync(removeTags: UserTags));
        AppState.Notify();
    }
}
