using Pushee;
using Pushee.Maui;

namespace Brewly;

public static class MauiProgram
{
    public static MauiApp CreateMauiApp()
    {
        var builder = MauiApp.CreateBuilder();
        builder
            .UseMauiApp<App>()
            .UsePushee(o =>
            {
                o.AppKey = AppConfig.PusheeAppKey;
                // The onboarding screen asks for permission; nothing is sent before the consent toggle is on.
                o.RequestPermissionOnInit = false;
                o.ConsentRequired = true;
                // brewly:// links are routed inside the app (DeepLinks.cs) instead of through the system launcher.
                o.OpenLaunchUrl = false;
                o.LogLevel = PusheeLogLevel.Debug;
            });

        return builder.Build();
    }
}
