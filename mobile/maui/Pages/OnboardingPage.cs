namespace Brewly.Pages;

/// <summary>Screen 1: explains pushes, asks for permission and records privacy consent.</summary>
public sealed class OnboardingPage : ContentPage
{
    private readonly Action onDone;
    private readonly Label permissionLabel = Ui.Note("Not asked yet.");
    private readonly Switch consentSwitch = new() { OnColor = Ui.Espresso };

    public OnboardingPage(Action onDone)
    {
        this.onDone = onDone;
        consentSwitch.IsToggled = Sdk.Client is { } c && c.IsConsentGiven;
        consentSwitch.Toggled += (_, e) =>
            // ConsentRequired is on (MauiProgram): until this is true the SDK sends nothing.
            Sdk.Fire("consent " + e.Value, c => c.SetConsentGivenAsync(e.Value));

        Ui.Page(this, "Welcome", Ui.Stack(
            Ui.Title("Welcome to " + BrewlyData.AppName),
            Ui.Text(BrewlyData.Tagline),
            Ui.Text("We send a push when your order is ready, when new beans land, and for happy hour at your store. Nothing else."),
            Ui.Primary("Allow notifications", RequestPermission),
            permissionLabel,
            Ui.Heading("Privacy"),
            Ui.Row(Ui.Text("I agree that Brewly may use Pushee to send me notifications."), consentSwitch),
            Ui.Note("Off: the Pushee SDK registers nothing and drops events (ConsentRequired = true)."),
            Ui.Secondary("Continue", Done)));
    }

    private async void RequestPermission()
    {
        if (Sdk.Client is not { } client)
        {
            permissionLabel.Text = "The SDK is not initialized.";
            return;
        }

        try
        {
            var granted = await client.RequestPermissionAsync();
            AppState.PermissionGranted = granted;
            permissionLabel.Text = granted ? "Notifications are allowed." : "Notifications are off. You can enable them in Settings.";
            AppState.Notify();
        }
        catch (Exception e)
        {
            permissionLabel.Text = "Permission request failed: " + e.Message;
            AppState.SetError("permission: " + e.Message);
        }
    }

    private async void Done()
    {
        onDone();
        await Navigation.PopModalAsync();
    }
}
