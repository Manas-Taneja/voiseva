plugins {
    id("com.android.application") version "8.9.2"
    id("org.jetbrains.kotlin.android") version "2.1.20"
    id("org.jetbrains.kotlin.plugin.compose") version "2.1.20"
}

android {
    namespace = "org.voiseva.prototype"
    compileSdk = 35

    defaultConfig {
        applicationId = "org.voiseva.prototype"
        minSdk = 26
        targetSdk = 35
        versionCode = 6
        versionName = "0.5.0"
    }

    buildFeatures { compose = true }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

kotlin {
    compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) }
}

abstract class PackageOrsReplica : DefaultTask() {
    @get:InputDirectory
    abstract val replica: DirectoryProperty

    @get:OutputDirectory
    abstract val assets: DirectoryProperty

    @get:javax.inject.Inject
    abstract val fileSystem: FileSystemOperations

    @TaskAction
    fun copyReplica() {
        fileSystem.sync {
            from(replica) { into("ors") }
            into(assets)
        }
    }
}

val packageOrsReplica by tasks.registering(PackageOrsReplica::class) {
    replica.set(rootProject.layout.projectDirectory.dir("../site"))
    assets.set(layout.buildDirectory.dir("generated/orsAssets"))
}

androidComponents.onVariants { variant ->
    variant.sources.assets?.addGeneratedSourceDirectory(packageOrsReplica, PackageOrsReplica::assets)
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2025.04.01"))
    implementation("androidx.activity:activity-compose:1.10.1")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.webkit:webkit:1.13.0")
    testImplementation("junit:junit:4.13.2")
}
