using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;

namespace Brewly.EditorTools
{
    /// <summary>
    /// A player build needs one scene in Build Settings. The demo builds its UI in code (BrewlyApp), so
    /// instead of committing scene YAML this creates an empty Assets/Scenes/Main.unity on first open and
    /// registers it (delete it any time; it is recreated), and sets the bundle id, product name and the
    /// Android minimum API level (24, required by the Pushee plugin) once.
    /// </summary>
    [InitializeOnLoad]
    internal static class BrewlySceneSetup
    {
        private const string ScenePath = "Assets/Scenes/Main.unity";
        private const string BundleId = "io.pushee.demo.brewly";

        static BrewlySceneSetup()
        {
            EditorApplication.delayCall += EnsureScene;
        }

        private static void EnsureScene()
        {
            if (EditorApplication.isPlayingOrWillChangePlaymode)
            {
                return;
            }

            if (!File.Exists(ScenePath))
            {
                if (!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo())
                {
                    return;
                }

                Directory.CreateDirectory("Assets/Scenes");
                var scene = EditorSceneManager.NewScene(NewSceneSetup.DefaultGameObjects, NewSceneMode.Single);
                EditorSceneManager.SaveScene(scene, ScenePath);
                AssetDatabase.Refresh();
            }

            if (EditorBuildSettings.scenes.Length == 0)
            {
                EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };
            }

            // Player settings the demo needs, applied once to a fresh project (instead of committing ProjectSettings.asset).
            if (PlayerSettings.productName != "Brewly")
            {
                PlayerSettings.companyName = "Pushee Demos";
                PlayerSettings.productName = "Brewly";
                PlayerSettings.SetApplicationIdentifier(BuildTargetGroup.Android, BundleId);
                PlayerSettings.SetApplicationIdentifier(BuildTargetGroup.iOS, BundleId);
                // The Pushee Android plugin needs API 24+.
                if (PlayerSettings.Android.minSdkVersion < AndroidSdkVersions.AndroidApiLevel24)
                {
                    PlayerSettings.Android.minSdkVersion = AndroidSdkVersions.AndroidApiLevel24;
                }
            }
        }
    }
}
