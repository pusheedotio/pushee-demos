using Pushee.Maui;

namespace Brewly;

public sealed class App : Application
{
    public App()
    {
        // The client exists as soon as UsePushee ran; listeners added now also get a cold-start tap
        // (the SDK buffers up to 20 events until a listener is attached). They run on a background thread.
        var client = Sdk.Client;
        if (client != null)
        {
            client.AddNotificationReceivedListener(n => AppState.RecordNotification("received", n));
            client.AddNotificationOpenedListener(e =>
            {
                AppState.RecordNotification(e.ActionId == null ? "opened" : "opened via " + e.ActionId, e.Notification);
                // OpenLaunchUrl is false (MauiProgram), so the brewly:// link is ours to route.
                var link = e.Notification.LaunchUrl;
                if (link == null)
                {
                    e.Notification.Data.TryGetValue("pushee_url", out link);
                }

                DeepLinks.Open(link);
            });
        }
    }

    protected override Window CreateWindow(IActivationState? activationState) => new Window(new AppShell());

    protected override void OnStart()
    {
        // UsePushee starts InitAsync when the platform finished launching; surface its failure (e.g. a bad key).
        _ = WatchInitAsync();
    }

    private static async Task WatchInitAsync()
    {
        for (var i = 0; i < 50 && PusheeMaui.Initialization == null; i++)
        {
            await Task.Delay(100);
        }

        if (PusheeMaui.Initialization is not { } init)
        {
            return;
        }

        try
        {
            await init;
        }
        catch (Exception e)
        {
            AppState.SetError("init: " + e.Message);
        }
    }
}
