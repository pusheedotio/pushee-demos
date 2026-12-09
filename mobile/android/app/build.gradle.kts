import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Pushes need your Firebase project's google-services.json next to this file. Without it the app
// still builds and runs (Brewly UI, tags, events, in-app messages, inbox); only FCM is missing.
if (file("google-services.json").exists()) {
    apply(plugin = "com.google.gms.google-services")
}

// pushee.appKey (and optionally pushee.applicationId) come from local.properties, never from git.
val local = Properties().apply {
    rootProject.file("local.properties").takeIf { it.exists() }?.inputStream()?.use { load(it) }
}
val appKey = local.getProperty("pushee.appKey")?.takeIf { it.isNotBlank() } ?: "pk_demo_replace_me"

android {
    namespace = "io.brewly.demo"
    compileSdk = 35

    defaultConfig {
        // Must equal the application id of the Android app in your Pushee project.
        applicationId = local.getProperty("pushee.applicationId") ?: "io.brewly.demo"
        minSdk = 23
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
        buildConfigField("String", "PUSHEE_APP_KEY", "\"$appKey\"")
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    buildFeatures {
        buildConfig = true
    }
}

dependencies {
    // Resolved from ../../.sdks/pushee-android through the composite build (settings.gradle.kts)
    // until it is on Maven Central; then this line works unchanged with mavenCentral().
    implementation("io.pushee:pushee-android:1.2.0")
    // Already part of the SDK; declared only so the status screen can ask FCM whether it has a token.
    implementation("com.google.firebase:firebase-messaging:25.1.3")
}
