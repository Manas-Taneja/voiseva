package org.voiseva.prototype

import android.Manifest
import android.annotation.SuppressLint
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.view.MotionEvent
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.webkit.WebViewAssetLoader
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import org.json.JSONObject
import org.json.JSONTokener

private const val assetBase = "https://appassets.androidplatform.net/assets/"
private const val orsReplica = assetBase + "ors/index.html"
private const val sampleForm = assetBase + "sample-form.html"
private const val googleHome = "https://www.google.com/"
private const val commandHelp = "Try “Read this page” or “Search for … then open the first result.”"
private const val localPlanner = "http://127.0.0.1:8093"
private data class PendingGoal(val request: String, val question: String, val page: String)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(colorScheme = lightColorScheme(primary = Color(0xFF216A51))) {
                Surface(Modifier.fillMaxSize()) { PrototypeBrowser(lifecycle) }
            }
        }
    }
}

private fun isWebUrl(url: Uri): Boolean =
    url.scheme == "https" && !url.host.isNullOrBlank() && url.userInfo == null

private fun browserTarget(raw: String): Uri {
    val input = raw.trim()
    val host = Uri.parse("https://$input").host.orEmpty()
    return when {
        input.isEmpty() -> Uri.parse(googleHome)
        input.equals("ORS demo", ignoreCase = true) -> Uri.parse(orsReplica)
        input.equals("Sample form", ignoreCase = true) -> Uri.parse(sampleForm)
        "://" in input && input.none(Char::isWhitespace) -> Uri.parse(input)
        '.' in host && input.none(Char::isWhitespace) -> Uri.parse("https://$input")
        else -> Uri.parse(googleHome).buildUpon().appendPath("search").appendQueryParameter("q", input).build()
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun PrototypeBrowser(lifecycle: Lifecycle) {
    val context = LocalContext.current
    val focus = LocalFocusManager.current
    val voice = remember(context) { BrowserVoice(context.applicationContext) }
    val speech = remember(context) { BrowserSpeech(context.applicationContext) }
    val scope = rememberCoroutineScope()
    val assetLoader = remember(context) {
        WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(context))
            .build()
    }
    val assistant = remember(context) {
        context.assets.open("form-assistant.js").bufferedReader().use { it.readText() }
    }
    val agent = remember(context) {
        BrowserAgent(context.assets.open("browser-agent.js").bufferedReader().use { it.readText() })
    }
    val modelAgent = remember(context) {
        ModelBrowserAgent(
            context.assets.open("model-browser.js").bufferedReader().use { it.readText() },
            context.assets.open("groq-request.json").bufferedReader().use { it.readText() },
        )
    }
    var webView by remember { mutableStateOf<WebView?>(null) }
    var address by remember { mutableStateOf("") }
    var command by remember { mutableStateOf("") }
    var status by remember { mutableStateOf(commandHelp) }
    var speechError by remember { mutableStateOf<String?>(null) }
    var ready by remember { mutableStateOf(false) }
    var running by remember { mutableStateOf(false) }
    var agentJob by remember { mutableStateOf<Job?>(null) }
    var pageVersion by remember { mutableStateOf(0L) }
    var canGoBack by remember { mutableStateOf(false) }
    var canGoForward by remember { mutableStateOf(false) }
    var menuOpen by remember { mutableStateOf(false) }
    var listening by remember { mutableStateOf(false) }
    var language by remember { mutableStateOf(VoiceLanguage.ENGLISH) }
    var permissionPage by remember { mutableStateOf<String?>(null) }
    var voiceDraftPage by remember { mutableStateOf<String?>(null) }
    var failedPage by remember { mutableStateOf<String?>(null) }
    val plannerPrefs = remember(context) { context.getSharedPreferences("planner", android.content.Context.MODE_PRIVATE) }
    var plannerAddress by remember { mutableStateOf(plannerPrefs.getString("address", "").orEmpty()) }
    var plannerToken by remember { mutableStateOf("") }
    var plannerDialog by remember { mutableStateOf(false) }
    var draftAddress by remember { mutableStateOf("") }
    var draftToken by remember { mutableStateOf("") }
    var directMode by remember { mutableStateOf(false) }
    var draftDirect by remember { mutableStateOf(true) }
    var pendingGoal by remember { mutableStateOf<PendingGoal?>(null) }

    fun cancelVoice() {
        if (listening) voice.stop()
        listening = false
        speech.stop()
        speechError = null
    }

    fun readAloud(text: String) {
        speechError = null
        speech.speak(text) { speechError = it }
    }

    fun stopAgent() {
        val job = agentJob ?: return
        agentJob = null
        job.cancel()
        status = "Task stopped."
    }

    fun configurePlanner() {
        draftDirect = directMode || plannerAddress.isBlank()
        draftAddress = plannerAddress.ifBlank { localPlanner }
        draftToken = plannerToken
        plannerDialog = true
    }

    DisposableEffect(lifecycle, voice, speech) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_STOP) {
                if (listening) status = "Voice input stopped."
                cancelVoice()
                stopAgent()
            }
        }
        lifecycle.addObserver(observer)
        onDispose {
            lifecycle.removeObserver(observer)
            voice.stop()
            speech.close()
        }
    }

    fun navigate(raw: String) {
        val url = browserTarget(raw)
        if (!isWebUrl(url)) {
            status = "Enter a valid HTTPS address."
            return
        }
        stopAgent()
        cancelVoice()
        ready = false
        focus.clearFocus()
        address = url.toString()
        webView?.loadUrl(address)
    }

    fun startVoice(page: String) {
        if (!ready || running || listening || agentJob != null || page != webView?.url) return
        focus.clearFocus()
        speech.stop()
        speechError = null
        listening = true
        status = if (language == VoiceLanguage.HINDI) "सुन रहा है…" else "Listening…"
        val version = pageVersion
        voice.listen(language, onResult = { matches ->
            listening = false
            if (version != pageVersion || page != webView?.url) {
                status = "The page changed. Try the voice command again."
            } else {
                val recognized = if (directMode || plannerAddress.isNotBlank() || pendingGoal != null) matches.first()
                    else matches.firstOrNull { parseBrowserGoal(it) != null || parseCommand(it, spoken = true) != null }
                command = recognized?.let { parseCommand(it, spoken = true)?.asText() ?: it } ?: matches.first()
                voiceDraftPage = page
                status = if (recognized == null) "Edit the transcript into a search, click, read, highlight, or fill command."
                    else "Review the command, then tap Run."
            }
        }, onError = { message ->
            listening = false
            status = message
        })
    }

    val microphonePermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        val page = permissionPage
        permissionPage = null
        if (granted && page != null) startVoice(page)
        else if (!granted) status = "Microphone access is off. You can still type commands."
    }

    fun speakCommand() {
        if (listening) {
            cancelVoice()
            status = "Voice input stopped."
            return
        }
        val page = webView?.url ?: return
        if (context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            startVoice(page)
        } else {
            permissionPage = page
            microphonePermission.launch(Manifest.permission.RECORD_AUDIO)
        }
    }

    fun runCommand() {
        if (agentJob != null) {
            stopAgent()
            return
        }
        val view = webView ?: return
        val page = view.url ?: return
        if (!ready || running || listening || !isWebUrl(Uri.parse(page))) return
        speechError = null
        val voicePage = voiceDraftPage
        if (voicePage != null && voicePage != page) {
            status = "The page changed. Record a new command."
            command = ""
            voiceDraftPage = null
            return
        }
        val pending = pendingGoal?.takeIf { it.page == page }
        val endpoint = if (directMode) groqEndpoint else plannerEndpoint(plannerAddress)
        val directFormCommand = command.trimStart().let {
            it.startsWith("highlight ", ignoreCase = true) || it.startsWith("fill ", ignoreCase = true)
        }
        val parsed = if (pending == null && (endpoint == null || directFormCommand)) parseCommand(command) else null
        if (parsed == null) {
            val goal = parseBrowserGoal(command)
            val useModel = endpoint != null && (pending != null || goal?.singleOrNull()?.action != "read")
            if (!useModel && (goal == null || command.trimStart().startsWith("find ", ignoreCase = true))) {
                status = "Connect the AI planner for open-ended goals."
                configurePlanner()
                return
            }
            focus.clearFocus()
            val request = pending?.let {
                "${it.request}\nAgent asked: ${it.question}\nUser answered: $command"
            } ?: command
            if (request.length > 4000) {
                status = "This goal is too long. Start with a shorter request."
                pendingGoal = null
                return
            }
            pendingGoal = null
            val job = scope.launch(start = CoroutineStart.LAZY) {
                try {
                    val outcome = if (useModel) {
                        modelAgent.run(view, request, endpoint, plannerToken,
                            ready = { view === webView && ready }, report = { status = it })
                    } else {
                        AgentOutcome(agent.run(view, requireNotNull(goal),
                            ready = { view === webView && ready }, report = { status = it }))
                    }
                    status = outcome.message
                    if (outcome.needsReply) {
                        pendingGoal = view.url?.let { PendingGoal(request, outcome.message, it) }
                        command = ""
                        voiceDraftPage = null
                    }
                    if (voicePage != null || goal?.lastOrNull()?.action == "read") readAloud(outcome.message)
                } finally {
                    if (agentJob == coroutineContext[Job]) agentJob = null
                }
            }
            agentJob = job
            job.start()
            return
        }
        val request = JSONObject().put("action", parsed.action).put("label", parsed.label)
            .put("value", parsed.value).put("page", page)
        focus.clearFocus()
        running = true
        val version = pageVersion
        view.evaluateJavascript("$assistant($request)") { result ->
            if (view !== webView || version != pageVersion) return@evaluateJavascript
            running = false
            status = if (page == view.url) {
                runCatching { JSONTokener(result).nextValue() as? String }.getOrNull()
                    ?: "The page could not apply that command."
            } else {
                "The page changed. Run the command again."
            }
            if (voicePage != null && page == view.url) readAloud(status)
        }
    }

    BackHandler(enabled = canGoBack || agentJob != null) {
        if (agentJob != null) stopAgent() else webView?.goBack()
    }
    if (plannerDialog) {
        AlertDialog(
            onDismissRequest = { draftToken = ""; plannerDialog = false },
            title = { Text("AI planner") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(if (draftDirect) "Groq receives your goal and a limited view of the page. Your key stays in app memory for this session."
                        else "The relay receives your goal and a limited view of the page.")
                    if (!draftDirect) {
                        OutlinedTextField(draftAddress, { draftAddress = it }, label = { Text("Relay address") }, singleLine = true)
                    }
                    OutlinedTextField(draftToken, { draftToken = it.trim() },
                        label = { Text(if (draftDirect) "Groq API key" else "Relay token (optional)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                        singleLine = true, visualTransformation = PasswordVisualTransformation())
                    TextButton(onClick = {
                        draftDirect = !draftDirect
                        draftToken = ""
                    }) { Text(if (draftDirect) "Use a relay instead" else "Use Groq directly") }
                }
            },
            confirmButton = {
                val valid = if (draftDirect) draftToken.matches(Regex("gsk_[A-Za-z0-9_-]+"))
                    else plannerEndpoint(draftAddress) != null && draftToken.all { it.code in 33..126 }
                TextButton(enabled = valid, onClick = {
                    directMode = draftDirect
                    plannerAddress = if (directMode) "" else draftAddress.trim()
                    plannerToken = draftToken.trim()
                    draftToken = ""
                    plannerPrefs.edit().putString("address", plannerAddress).apply()
                    plannerDialog = false
                    status = "Planner configured. Open a page and run a goal."
                }) { Text("Connect") }
            },
            dismissButton = {
                TextButton(onClick = {
                    directMode = false
                    draftToken = ""
                    plannerAddress = ""
                    plannerToken = ""
                    plannerPrefs.edit().remove("address").apply()
                    plannerDialog = false
                    status = commandHelp
                }) { Text("Use local commands") }
            },
        )
    }
    Column(
        modifier = Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing).imePadding(),
    ) {
        Surface(tonalElevation = 2.dp) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically) {
                TextButton(onClick = { stopAgent(); webView?.goBack() }, enabled = canGoBack,
                    modifier = Modifier.semantics { contentDescription = "Back" }) {
                    Text("‹", style = MaterialTheme.typography.headlineSmall)
                }
                OutlinedTextField(
                    value = address,
                    onValueChange = { address = it },
                    modifier = Modifier.weight(1f),
                    label = { Text("Search or enter URL") },
                    shape = RoundedCornerShape(24.dp),
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri, imeAction = ImeAction.Go),
                    keyboardActions = KeyboardActions(onGo = { navigate(address) }),
                )
                TextButton(onClick = { navigate(address) }, enabled = webView != null) { Text("Go") }
                Box {
                    TextButton(onClick = { menuOpen = true }, modifier = Modifier.semantics {
                        contentDescription = "Browser menu"
                    }) { Text("⋮", style = MaterialTheme.typography.headlineSmall) }
                    DropdownMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
                        DropdownMenuItem(text = { Text("Google home") }, onClick = { menuOpen = false; navigate(googleHome) })
                        DropdownMenuItem(text = { Text("Forward") }, enabled = canGoForward,
                            onClick = { menuOpen = false; stopAgent(); webView?.goForward() })
                        DropdownMenuItem(text = { Text("ORS demo") }, onClick = { menuOpen = false; navigate(orsReplica) })
                        DropdownMenuItem(text = { Text("Sample form") }, onClick = { menuOpen = false; navigate(sampleForm) })
                        DropdownMenuItem(text = { Text("AI planner") }, enabled = agentJob == null, onClick = {
                            menuOpen = false
                            configurePlanner()
                        })
                        DropdownMenuItem(text = { Text("Test speaker") }, enabled = !listening, onClick = {
                            menuOpen = false
                            readAloud("VoiSeva can read this page aloud.")
                        })
                        DropdownMenuItem(text = { Text("Voice language · ${language.title}") }, onClick = {
                            menuOpen = false
                            cancelVoice()
                            language = if (language == VoiceLanguage.ENGLISH) VoiceLanguage.HINDI else VoiceLanguage.ENGLISH
                            status = "Voice language set to ${language.title}."
                        })
                    }
                }
            }
        }
        Box(Modifier.weight(1f).fillMaxWidth()) {
            AndroidView(
                modifier = Modifier.fillMaxSize(),
                factory = { viewContext ->
                    WebView(viewContext).apply {
                        settings.javaScriptEnabled = true
                        settings.domStorageEnabled = true
                        settings.allowFileAccess = false
                        settings.allowContentAccess = false
                        setOnTouchListener { _, event ->
                            if (event.actionMasked == MotionEvent.ACTION_DOWN) stopAgent()
                            false
                        }
                        webViewClient = object : WebViewClient() {
                            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest) =
                                assetLoader.shouldInterceptRequest(request.url)

                            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                                request.isForMainFrame && !isWebUrl(request.url)

                            override fun onPageStarted(view: WebView, url: String?, favicon: android.graphics.Bitmap?) {
                                cancelVoice()
                                if (agentJob == null) pendingGoal = null
                                if (voiceDraftPage != null && agentJob == null) {
                                    voiceDraftPage = null
                                    command = ""
                                }
                                pageVersion++
                                failedPage = null
                                ready = false
                                running = false
                                if (agentJob == null) status = "Loading page…"
                            }

                            override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) {
                                address = when (url) {
                                    googleHome -> ""
                                    orsReplica -> "ORS demo"
                                    sampleForm -> "Sample form"
                                    else -> url ?: address
                                }
                                canGoBack = view.canGoBack()
                                canGoForward = view.canGoForward()
                            }

                            override fun onPageFinished(view: WebView, url: String?) {
                                if (url == view.url && url != failedPage) {
                                    ready = url?.let { isWebUrl(Uri.parse(it)) } == true
                                    if (agentJob == null) {
                                        status = if (url == orsReplica) {
                                            "Open Register/Login, then try “highlight Mobile Number”."
                                        } else {
                                            commandHelp
                                        }
                                    }
                                }
                            }

                            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                                if (request.isForMainFrame) {
                                    stopAgent()
                                    failedPage = request.url.toString()
                                    ready = false
                                    status = "The page couldn’t load. Check your connection or open a demo from the menu."
                                }
                            }
                        }
                        webView = this
                        loadUrl(googleHome)
                    }
                },
                onRelease = { view ->
                    stopAgent()
                    webView = null
                    view.stopLoading()
                    view.destroy()
                },
            )
        }
        Surface(tonalElevation = 2.dp) {
            Column(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = command,
                        onValueChange = { command = it },
                        modifier = Modifier.weight(1f),
                        label = { Text(if (pendingGoal == null) "Goal or command" else "Your answer") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                        keyboardActions = KeyboardActions(onDone = { runCommand() }),
                        enabled = agentJob == null,
                    )
                    TextButton(onClick = { speakCommand() }, enabled = ready && !running && agentJob == null && permissionPage == null) {
                        Text(if (listening) "Stop" else "Speak")
                    }
                    Button(onClick = { runCommand() },
                        enabled = agentJob != null || (ready && !running && !listening && command.isNotBlank())) {
                        Text(if (agentJob != null) "Stop" else "Run")
                    }
                }
                Text(status, Modifier.padding(top = 6.dp), style = MaterialTheme.typography.bodySmall)
                speechError?.let {
                    Text(it, Modifier.padding(top = 4.dp), color = MaterialTheme.colorScheme.error,
                        style = MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
}
