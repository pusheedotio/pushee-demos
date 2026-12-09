#nullable enable
using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using Pushee;
using Pushee.Unity;
using UnityEngine;

namespace Brewly
{
    /// <summary>
    /// The whole Brewly demo: created at runtime by <see cref="Bootstrap"/>, so no scene needs to be
    /// set up by hand, and drawn with IMGUI (no UI packages). Every Pushee call goes through
    /// <see cref="PusheeUnity"/>; failures land on the Status tab instead of crashing.
    /// </summary>
    public sealed class BrewlyApp : MonoBehaviour
    {
        private enum Screen
        {
            Onboarding,
            Menu,
            Product,
            Cart,
            Account,
            Inbox,
            Status,
        }

        private const string OnboardedKey = "brewly.onboarded";
        private static readonly string[] Tabs = { "Menu", "Cart", "Account", "Inbox", "Status" };
        private static readonly Screen[] TabScreens = { Screen.Menu, Screen.Cart, Screen.Account, Screen.Inbox, Screen.Status };
        private static readonly string[] UserTags = { "loyalty_tier", "favorite_drink", "city", "orders_count", "store" };

        private Screen screen = Screen.Menu;
        private Product? product;
        private readonly List<KeyValuePair<Product, int>> cart = new List<KeyValuePair<Product, int>>();
        private DemoUser? user;
        private Store? store;
        private int ordersCount;
        private string? lastOrderId;

        // Status screen.
        private string initState = "not started";
        private bool? permissionGranted;
        private bool consentToggle;
        private string? lastError;
        private string? lastPayload;
        private readonly List<string> seen = new List<string>();

        private IDisposable? openedSubscription;
        private IDisposable? receivedSubscription;
        private Vector2 scroll;
        private GUIStyle? title;
        private GUIStyle? text;
        private GUIStyle? note;
        private GUIStyle? button;

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        private static void Bootstrap()
        {
            if (FindObjectOfType<BrewlyApp>() != null)
            {
                return;
            }

            if (Camera.main == null)
            {
                var cam = new GameObject("Brewly Camera").AddComponent<Camera>();
                cam.tag = "MainCamera";
                cam.clearFlags = CameraClearFlags.SolidColor;
                cam.backgroundColor = new Color(0.957f, 0.929f, 0.894f);
            }

            var go = new GameObject("Brewly");
            DontDestroyOnLoad(go);
            go.AddComponent<BrewlyApp>();
        }

        private async void Awake()
        {
            if (PlayerPrefs.GetInt(OnboardedKey, 0) == 0)
            {
                screen = Screen.Onboarding;
            }

            var options = new PusheeOptions
            {
                AppKey = AppConfig.PusheeAppKey,
                // Nothing is sent before the consent toggle on the onboarding screen is on.
                ConsentRequired = true,
                // The onboarding screen asks for permission.
                RequestPermissionOnInit = false,
                // brewly:// links are routed inside the app (OpenLink) instead of Application.OpenURL.
                OpenLaunchUrl = false,
                LogLevel = PusheeLogLevel.Debug,
            };

            Task init;
            try
            {
                // Early, on the main thread, so a tap that launched the app is reported.
                init = PusheeUnity.Initialize(options);
                openedSubscription = PusheeUnity.AddNotificationOpenedListener(OnOpened);
                receivedSubscription = PusheeUnity.AddNotificationReceivedListener(n => Record("received", n));
            }
            catch (Exception e)
            {
                initState = "failed: " + e.Message;
                SetError("init: " + e.Message);
                return;
            }

            initState = "running";
            try
            {
                await init;
                initState = "done";
                consentToggle = PusheeUnity.Client.IsConsentGiven;
            }
            catch (Exception e)
            {
                initState = "failed: " + e.Message;
                SetError("init: " + e.Message);
            }
        }

        private void OnDestroy()
        {
            openedSubscription?.Dispose();
            receivedSubscription?.Dispose();
        }

        // ------------------------------------------------------------------ Pushee

        private async void Fire(string what, Func<Task> call)
        {
            if (!PusheeUnity.IsInitialized)
            {
                SetError(what + ": the SDK is not initialized");
                return;
            }

            try
            {
                await call();
                Debug.Log("[Brewly] " + what + " ok");
            }
            catch (PusheeException e)
            {
                SetError(what + ": " + e.Code + ": " + e.Message);
            }
            catch (Exception e)
            {
                SetError(what + ": " + e.Message);
            }
        }

        private void Track(string name, Dictionary<string, object?> properties, double? value = null) =>
            Fire("track " + name, () => PusheeUnity.TrackEvent(name, properties, value));

        private void SetTags(Dictionary<string, object?> tags) =>
            Fire("set tags " + string.Join(",", tags.Keys), () => PusheeUnity.SetTags(tags));

        private async void RequestPermission()
        {
            if (!PusheeUnity.IsInitialized)
            {
                SetError("permission: the SDK is not initialized");
                return;
            }

            try
            {
                permissionGranted = await PusheeUnity.RequestPermission();
            }
            catch (Exception e)
            {
                SetError("permission: " + e.Message);
            }
        }

        private void SetConsent(bool given)
        {
            consentToggle = given;
            Fire("consent " + given, () => PusheeUnity.SetConsentGiven(given));
        }

        // Main thread (PusheeUnity posts listener calls to it).
        private void OnOpened(PusheeNotificationOpenedEvent e)
        {
            Record(e.ActionId == null ? "opened" : "opened via " + e.ActionId, e.Notification);
            var link = e.Notification.LaunchUrl;
            if (link == null && e.Notification.Data.TryGetValue("pushee_url", out var fromData))
            {
                link = fromData;
            }

            OpenLink(link);
        }

        /// <summary>brewly://products/&lt;id&gt; opens the product, brewly://orders/latest opens the cart.</summary>
        private void OpenLink(string? link)
        {
            if (string.IsNullOrEmpty(link) || !Uri.TryCreate(link, UriKind.Absolute, out var uri) || uri.Scheme != "brewly")
            {
                return;
            }

            var segment = uri.AbsolutePath.Trim('/');
            if (uri.Host == "products")
            {
                var p = BrewlyData.FindProduct(segment);
                if (p != null)
                {
                    OpenProduct(p);
                }
            }
            else if (uri.Host == "orders" && segment == "latest")
            {
                screen = Screen.Cart;
            }
        }

        private void Record(string source, PusheeNotification n)
        {
            var data = new List<string>();
            foreach (var kv in n.Data)
            {
                data.Add(kv.Key + "=" + kv.Value);
            }

            lastPayload = source + " at " + DateTime.Now.ToString("HH:mm:ss") +
                "\nid: " + (n.NotificationId ?? "-") +
                "\ntitle: " + (n.Title ?? "-") +
                "\nbody: " + (n.Body ?? "-") +
                "\nlaunch url: " + (n.LaunchUrl ?? "-") +
                "\nsilent: " + n.Silent +
                "\ndata: " + (data.Count == 0 ? "-" : string.Join(", ", data));
            seen.Insert(0, "[" + source + "] " + (n.Title ?? "(no title)") + ": " + (n.Body ?? string.Empty));
        }

        private void SetError(string message)
        {
            lastError = DateTime.Now.ToString("HH:mm:ss") + " " + message;
            Debug.LogWarning("[Brewly] " + message);
        }

        // ------------------------------------------------------------------ Actions

        private void OpenProduct(Product p)
        {
            product = p;
            screen = Screen.Product;
            scroll = Vector2.zero;
            Track("product_viewed", new Dictionary<string, object?> { { "product_id", p.Id } });
        }

        private void AddToCart(Product p)
        {
            var index = cart.FindIndex(l => l.Key.Id == p.Id);
            if (index < 0)
            {
                cart.Add(new KeyValuePair<Product, int>(p, 1));
            }
            else
            {
                cart[index] = new KeyValuePair<Product, int>(p, cart[index].Value + 1);
            }

            Track("added_to_cart", new Dictionary<string, object?> { { "product_id", p.Id }, { "price", p.Price } });
        }

        private void PlaceOrder()
        {
            double total = 0;
            int items = 0;
            foreach (var line in cart)
            {
                total += line.Key.Price * line.Value;
                items += line.Value;
            }

            total = Math.Round(total, 2);
            var orderId = "ord_" + DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            Track("order_placed", new Dictionary<string, object?> { { "order_id", orderId }, { "total", total }, { "items", items } }, total);

            ordersCount++;
            SetTags(new Dictionary<string, object?> { { "orders_count", ordersCount } });
            lastOrderId = orderId;
            cart.Clear();
        }

        private void SignIn(DemoUser u)
        {
            user = u;
            ordersCount = u.OrdersCount;
            // No identity hash: the demo project runs without identity verification. With it on, get the
            // hash from your backend (the server demos serve POST /identity-hash) and pass it as 2nd argument.
            Fire("login " + u.ExternalId, () => PusheeUnity.Login(u.ExternalId));
            SetTags(new Dictionary<string, object?>
            {
                { "loyalty_tier", u.LoyaltyTier },
                { "favorite_drink", u.FavoriteDrink },
                { "city", u.City },
            });
        }

        private void SignOut()
        {
            user = null;
            store = null;
            ordersCount = 0;
            Fire("logout", () => PusheeUnity.Logout(UserTags));
        }

        private void SelectStore(Store s)
        {
            if (store == s)
            {
                return;
            }

            store = s;
            Track("store_selected", new Dictionary<string, object?> { { "store_id", s.Id } });
            SetTags(new Dictionary<string, object?> { { "store", s.Id } });
        }

        // ------------------------------------------------------------------ IMGUI

        private void OnGUI()
        {
            EnsureStyles();
            float scale = UnityEngine.Screen.dpi > 0 ? Mathf.Max(1f, UnityEngine.Screen.dpi / 160f) : 1f;
            GUI.matrix = Matrix4x4.Scale(new Vector3(scale, scale, 1f));

            Rect safe = UnityEngine.Screen.safeArea;
            var area = new Rect(
                safe.x / scale + 12,
                (UnityEngine.Screen.height - safe.yMax) / scale + 12,
                safe.width / scale - 24,
                safe.height / scale - 24);

            GUILayout.BeginArea(area);
            if (screen != Screen.Onboarding)
            {
                int current = Array.IndexOf(TabScreens, screen == Screen.Product ? Screen.Menu : screen);
                int picked = GUILayout.Toolbar(current, Tabs, button, GUILayout.Height(44));
                if (picked != current)
                {
                    screen = TabScreens[picked];
                    scroll = Vector2.zero;
                }
            }

            scroll = GUILayout.BeginScrollView(scroll);
            switch (screen)
            {
                case Screen.Onboarding: DrawOnboarding(); break;
                case Screen.Menu: DrawMenu(); break;
                case Screen.Product: DrawProduct(); break;
                case Screen.Cart: DrawCart(); break;
                case Screen.Account: DrawAccount(); break;
                case Screen.Inbox: DrawInbox(); break;
                case Screen.Status: DrawStatus(); break;
            }

            GUILayout.EndScrollView();
            GUILayout.EndArea();
        }

        private void DrawOnboarding()
        {
            Title("Welcome to " + BrewlyData.AppName);
            Text(BrewlyData.Tagline);
            Text("We send a push when your order is ready, when new beans land, and for happy hour at your store. Nothing else.");
            if (Button("Allow notifications"))
            {
                RequestPermission();
            }

            Note(permissionGranted == null ? "Not asked yet." : permissionGranted.Value ? "Notifications are allowed." : "Notifications are off. You can enable them in Settings.");

            Title("Privacy");
            if (Button((consentToggle ? "[x]" : "[  ]") + " I agree that Brewly may use Pushee to send me notifications."))
            {
                SetConsent(!consentToggle);
            }

            Note("Off: the Pushee SDK registers nothing and drops events (ConsentRequired = true).");
            if (Button("Continue"))
            {
                PlayerPrefs.SetInt(OnboardedKey, 1);
                PlayerPrefs.Save();
                screen = Screen.Menu;
            }
        }

        private void DrawMenu()
        {
            Title("Menu");
            Note(BrewlyData.Tagline);
            foreach (var p in BrewlyData.Products)
            {
                if (Button(p.Name + "   " + BrewlyData.Price(p.Price)))
                {
                    OpenProduct(p);
                }
            }
        }

        private void DrawProduct()
        {
            if (product == null)
            {
                screen = Screen.Menu;
                return;
            }

            if (Button("< Menu"))
            {
                screen = Screen.Menu;
                return;
            }

            Title(product.Name);
            Note(product.Category);
            Text(BrewlyData.Price(product.Price));
            if (Button("Add to cart"))
            {
                AddToCart(product);
            }
        }

        private void DrawCart()
        {
            Title("Cart");
            if (lastOrderId != null)
            {
                Note("Latest order: " + lastOrderId);
            }

            if (cart.Count == 0)
            {
                Text("Your cart is empty.");
                return;
            }

            double total = 0;
            foreach (var line in cart)
            {
                total += line.Key.Price * line.Value;
                Text(line.Value + " x " + line.Key.Name + "   " + BrewlyData.Price(line.Key.Price * line.Value));
            }

            Title("Total " + BrewlyData.Price(total));
            if (Button("Place order"))
            {
                PlaceOrder();
            }
        }

        private void DrawAccount()
        {
            Title("Account");
            if (user == null)
            {
                Text("Sign in as one of the demo customers:");
                foreach (var u in BrewlyData.Users)
                {
                    if (Button(u.Name + " · " + u.LoyaltyTier + " · " + u.City))
                    {
                        SignIn(u);
                    }
                }
            }
            else
            {
                Text("Signed in as " + user.Name + " (" + user.ExternalId + ")");
                Note(user.Email + " · " + user.LoyaltyTier + " · favourite: " + user.FavoriteDrink + " · " + ordersCount + " orders");
                if (Button("Sign out"))
                {
                    SignOut();
                }
            }

            Title("Your store");
            foreach (var s in BrewlyData.Stores)
            {
                if (Button((store == s ? "● " : "○ ") + s.Name + " (" + s.City + ")"))
                {
                    SelectStore(s);
                }
            }
        }

        private void DrawInbox()
        {
            Title("Inbox");
            Note("The Pushee Unity SDK has no inbox API (no stored messages, read state or delete). Below are the pushes this launch saw through AddNotificationReceivedListener / AddNotificationOpenedListener.");
            if (seen.Count == 0)
            {
                Text("No notifications yet.");
            }

            foreach (var line in seen)
            {
                Text(line);
            }

            Title("In-app messages");
            Note("Not supported by the Pushee Unity SDK 1.1.0: it does not fetch or show in-app messages.");
        }

        private void DrawStatus()
        {
            Title("Status");
            var subscriberId = PusheeUnity.SubscriberId;
            Field("App key", AppConfig.HasRealKey ? "set" : AppConfig.Placeholder + " (placeholder: SDK calls fail)");
            Field("Init", initState);
            Field("Subscriber id", subscriberId ?? "not registered yet");
#if UNITY_EDITOR
            Field("Push token", "no (the Editor has no push token and never registers)");
#else
            // The SDK does not expose the token; the device registers once it has one.
            Field("Push token", subscriberId != null ? "yes (device registered)" : "unknown (the SDK does not expose it)");
#endif
            Field("Permission", permissionGranted == null ? "not asked in this launch" : permissionGranted.Value ? "granted" : "denied");
            Field("Consent", PusheeUnity.IsInitialized ? (PusheeUnity.Client.IsConsentGiven ? "given" : "not given") : "-");
            Field("Signed in", user?.ExternalId ?? "no");
            Field("Last SDK error", lastError ?? "none");
            Field("Last notification", lastPayload ?? "none");
            if (Button("Show onboarding"))
            {
                screen = Screen.Onboarding;
            }
        }

        // ------------------------------------------------------------------ Widgets

        private void EnsureStyles()
        {
            if (title != null)
            {
                return;
            }

            var espresso = new Color(0.231f, 0.165f, 0.125f);
            title = new GUIStyle(GUI.skin.label) { fontSize = 24, fontStyle = FontStyle.Bold, wordWrap = true, margin = new RectOffset(0, 0, 14, 6) };
            title.normal.textColor = espresso;
            text = new GUIStyle(GUI.skin.label) { fontSize = 16, wordWrap = true };
            text.normal.textColor = Color.black;
            note = new GUIStyle(GUI.skin.label) { fontSize = 13, wordWrap = true };
            note.normal.textColor = new Color(0.478f, 0.416f, 0.373f);
            button = new GUIStyle(GUI.skin.button) { fontSize = 16, wordWrap = true, padding = new RectOffset(12, 12, 10, 10) };
        }

        private void Title(string s) => GUILayout.Label(s, title);

        private void Text(string s) => GUILayout.Label(s, text);

        private void Note(string s) => GUILayout.Label(s, note);

        private bool Button(string s) => GUILayout.Button(s, button, GUILayout.MinHeight(44));

        private void Field(string label, string value)
        {
            Note(label);
            Text(value);
        }
    }
}
