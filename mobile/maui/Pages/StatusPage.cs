using Pushee.Maui;

namespace Brewly.Pages;

/// <summary>Screen 7: what the SDK knows, and why calls fail.</summary>
public sealed class StatusPage : ContentPage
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
        var client = Sdk.Client;
        var subscriberId = client?.SubscriberId;
        var init = PusheeMaui.Initialization;
        var initState = init == null ? "not started"
            : init.IsFaulted ? "failed: " + init.Exception?.GetBaseException().Message
            : init.IsCompleted ? "done"
            : "running";

        var body = Ui.Stack(
            Ui.Title("Status"),
            Field("App key", AppConfig.HasRealKey ? "set" : AppConfig.Placeholder + " (placeholder: SDK calls fail)"),
            Field("Init", initState),
            Field("Subscriber id", subscriberId ?? "not registered yet"),
            // Pushee.Maui does not expose the token; the device registers once it has one (Android: FCM, iOS: APNs).
            Field("Push token", subscriberId != null ? "yes (device registered)" : "unknown (the SDK does not expose it)"),
            Field("Permission", AppState.PermissionGranted switch
            {
                true => "granted",
                false => "denied",
                null => "not asked in this launch",
            }),
            Field("Consent", client == null ? "-" : client.IsConsentGiven ? "given" : "not given"),
            Field("Signed in", AppState.CurrentUser?.ExternalId ?? "no"),
            Field("Last SDK error", AppState.LastError ?? "none"),
            Field("Last notification", AppState.LastPayload ?? "none"),
            Ui.Secondary("Refresh", Render),
            Ui.Secondary("Show onboarding", async () => await Navigation.PushModalAsync(new OnboardingPage(() => { }))),
            Ui.Secondary("Flush queue", () => Sdk.Fire("flush", c => c.FlushAsync())));

        Ui.Page(this, "Status", body);
    }

    private static View Field(string label, string value) =>
        new VerticalStackLayout { Spacing = 2, Children = { Ui.Note(label), Ui.Text(value) } };
}
