import java.net.URI
import java.security.MessageDigest
import java.util.zip.ZipInputStream

plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }

// La firma nunca está en el repositorio (es público): una app que controla el teléfono no puede tener su clave a la vista.
val keystore = System.getenv("MON_KEYSTORE")?.let { file(it) }?.takeIf { it.exists() }

android {
    namespace = "ia.mon.app"
    compileSdk = 35
    defaultConfig {
        applicationId = "ia.mon.app"; minSdk = 26; targetSdk = 35; versionCode = 3; versionName = "1.2"
        ndk { abiFilters += listOf("arm64-v8a", "armeabi-v7a") + if (project.hasProperty("emulador")) listOf("x86_64") else emptyList() }
    }
    signingConfigs { if (keystore != null) create("mon") { storeFile = keystore; storePassword = System.getenv("MON_KEYSTORE_PASSWORD"); keyAlias = "monia"; keyPassword = System.getenv("MON_KEYSTORE_PASSWORD") } }
    buildTypes { getByName("release") { isMinifyEnabled = false; if (keystore != null) signingConfig = signingConfigs.getByName("mon") } }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
    packaging { jniLibs { useLegacyPackaging = true } }
    testOptions { unitTests { isReturnDefaultValues = true; isIncludeAndroidResources = true; all { it.systemProperty("jna.encoding", "UTF-8"); it.systemProperty("robolectric.dependency.repo.url", "https://maven-central.storage-download.googleapis.com/maven2"); it.systemProperty("file.encoding", "UTF-8") } } }
    lint { checkReleaseBuilds = false }
}
dependencies {
    implementation("com.alphacephei:vosk-android:0.3.75@aar")
    implementation("net.java.dev.jna:jna:5.18.1@aar")
    implementation("com.microsoft.onnxruntime:onnxruntime-android:1.31.1")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.14.1") { exclude(group = "org.robolectric", module = "nativeruntime-dist-compat") }
    testImplementation("net.java.dev.jna:jna:5.18.1")
    testImplementation("org.json:json:20240303")
    testImplementation("com.squareup.okhttp3:mockwebserver:4.12.0")
    testImplementation("com.squareup.okhttp3:okhttp-tls:4.12.0")
}

// El reconocedor de voz en español (Vosk, licencia Apache 2.0) va dentro de la app: así «Hey Mon» funciona sin internet desde el primer día.
val voskDir = layout.buildDirectory.dir("generated/vosk")
val fetchVosk by tasks.registering {
    val name = "vosk-model-small-es-0.42"; val sha = "09b239888f633ef2f0b4e09736e3d9936acfd810bc65d53fad45261762c6511f"
    outputs.dir(voskDir)
    doLast {
        val zip = temporaryDir.resolve("$name.zip")
        fun hash() = MessageDigest.getInstance("SHA-256").digest(zip.readBytes()).joinToString("") { "%02x".format(it) }
        if (!zip.exists() || hash() != sha) URI("https://alphacephei.com/vosk/models/$name.zip").toURL().openStream().use { i -> zip.outputStream().use { i.copyTo(it) } }
        check(hash() == sha) { "El modelo de voz no coincide con su huella" }
        val out = voskDir.get().asFile; out.deleteRecursively()
        ZipInputStream(zip.inputStream()).use { z -> generateSequence { z.nextEntry }.filter { !it.isDirectory }.forEach { e ->
            val f = out.resolve("vosk-es/" + e.name.removePrefix("$name/")); check(f.canonicalPath.startsWith(out.canonicalPath)); f.parentFile.mkdirs(); f.outputStream().use { z.copyTo(it) } } }
        out.resolve("vosk-es/version").writeText(sha)
    }
}
android.sourceSets.getByName("main").assets.srcDir(voskDir)
tasks.named("preBuild") { dependsOn(fetchVosk) }
