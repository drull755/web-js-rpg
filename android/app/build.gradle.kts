plugins {
    // AGP 9 компилирует Kotlin сам (built-in Kotlin), отдельный kotlin-android не нужен.
    id("com.android.application")
}

android {
    namespace = "dev.drull.dustbelt"
    compileSdk = 36

    defaultConfig {
        applicationId = "dev.drull.dustbelt"
        minSdk = 24
        targetSdk = 36
        versionCode = 1
        versionName = "0.1"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
