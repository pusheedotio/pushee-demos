namespace Brewly.Pages;

/// <summary>
/// Screens 5 and 6. Pushee.Maui 1.1.0 has no inbox / message-center API and no in-app messages
/// (see its README, "Not supported"), so this page says so and lists the pushes the SDK's
/// received/opened listeners reported in this launch.
/// </summary>
public sealed class InboxPage : ContentPage
{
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
        var body = Ui.Stack(
            Ui.Title("Inbox"),
            Ui.Note("Pushee.Maui has no inbox API (no stored messages, read state or delete). Below are the pushes this launch saw through AddNotificationReceivedListener / AddNotificationOpenedListener."));

        if (AppState.SeenNotifications.Count == 0)
        {
            body.Children.Add(Ui.Text("No notifications yet."));
        }

        foreach (var line in AppState.SeenNotifications)
        {
            body.Children.Add(Ui.Text(line));
        }

        body.Children.Add(Ui.Heading("In-app messages"));
        body.Children.Add(Ui.Note("Not supported by Pushee.Maui 1.1.0: the SDK does not fetch or show in-app messages. Use the Swift, Flutter, Expo or native Android SDK for them."));

        Ui.Page(this, "Inbox", body);
    }
}
