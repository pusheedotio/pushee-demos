using System.Reflection;

namespace Brewly;

/// <summary>Build-time configuration (see the PusheeAppKey property in Brewly.csproj).</summary>
public static class AppConfig
{
    public const string Placeholder = "pk_demo_replace_me";

    public static string PusheeAppKey { get; } =
        typeof(AppConfig).Assembly
            .GetCustomAttributes<AssemblyMetadataAttribute>()
            .FirstOrDefault(a => a.Key == "PusheeAppKey")?.Value is { Length: > 0 } key
            ? key
            : Placeholder;

    public static bool HasRealKey => PusheeAppKey != Placeholder;
}
