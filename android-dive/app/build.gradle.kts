plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }
android {
    namespace = "ia.mon.dive"
    compileSdk = 35
    defaultConfig { applicationId = "ia.mon.dive"; minSdk = 24; targetSdk = 35; versionCode = 1; versionName = "1.0" }
    // Clave de firma de prueba guardada en el repositorio para que las actualizaciones se instalen encima sin desinstalar.
    // Para publicar en Google Play hace falta una clave propia y privada.
    signingConfigs { create("mon") { storeFile = file("mon-dive.keystore"); storePassword = "mondive"; keyAlias = "mondive"; keyPassword = "mondive" } }
    buildTypes {
        getByName("release") { isMinifyEnabled = false; signingConfig = signingConfigs.getByName("mon") }
        getByName("debug") { signingConfig = signingConfigs.getByName("mon") }
    }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
}
