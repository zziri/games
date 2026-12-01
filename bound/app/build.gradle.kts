plugins {
    id("com.android.application")
}

android {
    namespace = "com.throuu.bound"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.throuu.bound"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "1.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }
}

dependencies {
    implementation("androidx.activity:activity:1.10.1")
    implementation("androidx.webkit:webkit:1.14.0")
}
