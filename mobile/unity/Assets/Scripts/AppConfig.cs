#nullable enable
using System;
using UnityEngine;

namespace Brewly
{
    /// <summary>
    /// Reads the Pushee app key from Assets/Resources/PusheeConfig.txt (one line: pk_...).
    /// In the Editor the PUSHEE_APP_KEY environment variable wins, so the key never has to be committed.
    /// </summary>
    public static class AppConfig
    {
        public const string Placeholder = "pk_demo_replace_me";

        private static string? key;

        public static string PusheeAppKey => key ??= Load();

        public static bool HasRealKey => PusheeAppKey != Placeholder;

        private static string Load()
        {
#if UNITY_EDITOR
            var fromEnv = Environment.GetEnvironmentVariable("PUSHEE_APP_KEY");
            if (!string.IsNullOrWhiteSpace(fromEnv))
            {
                return fromEnv.Trim();
            }
#endif
            var asset = Resources.Load<TextAsset>("PusheeConfig");
            var value = asset != null ? asset.text.Trim() : string.Empty;
            return value.Length > 0 ? value : Placeholder;
        }
    }
}
