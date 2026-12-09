using Foundation;
using Pushee.Maui;
using UIKit;

namespace Brewly;

[Register("AppDelegate")]
public class AppDelegate : MauiUIApplicationDelegate
{
    protected override MauiApp CreateMauiApp() => MauiProgram.CreateMauiApp();

    // MAUI has no lifecycle events for these, so forward them to Pushee (see the Pushee.Maui README).
    [Export("application:didRegisterForRemoteNotificationsWithDeviceToken:")]
    public void RegisteredForRemoteNotifications(UIApplication application, NSData deviceToken)
        => PusheeMaui.DidRegisterForRemoteNotifications(deviceToken);

    [Export("application:didFailToRegisterForRemoteNotificationsWithError:")]
    public void FailedToRegisterForRemoteNotifications(UIApplication application, NSError error)
        => PusheeMaui.DidFailToRegisterForRemoteNotifications(error);

    // Silent pushes; Info.plist has the "remote-notification" background mode.
    [Export("application:didReceiveRemoteNotification:fetchCompletionHandler:")]
    public void ReceivedRemoteNotification(UIApplication application, NSDictionary userInfo, Action<UIBackgroundFetchResult> completionHandler)
        => PusheeMaui.DidReceiveRemoteNotification(userInfo, completionHandler);
}
