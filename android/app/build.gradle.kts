plugins {
    id("com.android.application") version "8.9.2"
    id("org.jetbrains.kotlin.android") version "2.1.20"
    id("org.jetbrains.kotlin.plugin.compose") version "2.1.20"
}

val plannerUrl = providers.gradleProperty("VOISEVA_PLANNER_URL")
    .orElse(providers.environmentVariable("VOISEVA_PLANNER_URL")).orElse("").get().trim().trimEnd('/')
require(plannerUrl.isEmpty() || plannerUrl.matches(Regex("https://[A-Za-z0-9.-]+(:[0-9]+)?|http://127[.]0[.]0[.]1:[0-9]+"))) {
    "VOISEVA_PLANNER_URL must be an HTTPS origin or a loopback development URL"
}

android {
    namespace = "org.voiseva.prototype"
    compileSdk = 35

    defaultConfig {
        applicationId = "org.voiseva.prototype"
        minSdk = 26
        targetSdk = 35
        versionCode = 13
        versionName = "0.6.6"
        buildConfigField("String", "PLANNER_URL", "\"$plannerUrl\"")
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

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
    replica.set(rootProject.layout.projectDirectory.dir("../ors-replica/site"))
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
