plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
}

android {
    namespace = "tn.isg.portal"
    compileSdk = 36

    defaultConfig {
        applicationId = "tn.isg.portal"
        minSdk = 26
        targetSdk = 36
        versionCode = 3
        versionName = "1.2"

        // The app's own backend (holds the AdaptiveAuth secret key)
        buildConfigField("String", "PORTAL_API_URL", "\"https://isg-portal-api.nassim-rached777.workers.dev\"")
        // AdaptiveAuth client endpoints + PUBLIC key (safe to ship in the app)
        buildConfigField("String", "ADAPTIVE_AUTH_URL", "\"https://yxjbamzijbpwtuxwplrl.supabase.co/functions/v1\"")
        buildConfigField("String", "ADAPTIVE_AUTH_PUBLIC_KEY", "\"pk_live_e804c8e28ed0ecd4733ab95da72efb37\"")
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            // Signs with the debug key so the release APK installs for demos.
            // For Play Store distribution, create your own keystore (Build > Generate Signed APK).
            signingConfig = signingConfigs.getByName("debug")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.activity.compose)
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.graphics)
    implementation(libs.androidx.compose.ui.tooling.preview)
    implementation(libs.androidx.compose.material3)
    // Passkeys (fingerprint / face) via Android Credential Manager
    implementation(libs.androidx.credentials)
    implementation(libs.androidx.credentials.play.services)
    debugImplementation(libs.androidx.compose.ui.tooling)
}
