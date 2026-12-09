pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "brewly-android"
include(":app")

// The Pushee Android SDK is not on Maven Central yet, so it is built from source: a composite
// build of the clone made by scripts/fetch-sdks.sh. Once io.pushee:pushee-android:1.2.0 is
// published, delete everything below and keep only the dependency in app/build.gradle.kts.
val pusheeSdk = file("../../.sdks/pushee-android")
require(pusheeSdk.isDirectory) { "Pushee SDK not found at $pusheeSdk: run scripts/fetch-sdks.sh from the repo root." }

// The SDK build only includes its Android module when it finds an Android SDK (ANDROID_HOME or
// its own local.properties). Hand it this project's sdk.dir when ANDROID_HOME is not set.
if (System.getenv("ANDROID_HOME").isNullOrBlank() && System.getenv("ANDROID_SDK_ROOT").isNullOrBlank()) {
    val sdkDir = file("local.properties").takeIf { it.exists() }?.readLines()?.firstOrNull { it.trim().startsWith("sdk.dir=") }
    val sdkLocal = pusheeSdk.resolve("local.properties")
    if (sdkDir != null && !sdkLocal.exists()) sdkLocal.writeText(sdkDir.trim() + "\n")
}

includeBuild(pusheeSdk) {
    dependencySubstitution {
        // The library module is called :pushee; its published artifact is pushee-android.
        substitute(module("io.pushee:pushee-android")).using(project(":pushee"))
        substitute(module("io.pushee:pushee-core")).using(project(":pushee-core"))
    }
}
