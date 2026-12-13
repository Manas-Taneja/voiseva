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
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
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
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.webkit.WebViewAssetLoader
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONObject
import org.json.JSONTokener

private const val assetBase = "https://appassets.androidplatform.net/assets/"
private const val orsReplica = assetBase + "ors/index.html"
private const val sampleForm = assetBase + "sample-form.html"
private const val commandHelp = "Try “Read this page” or “Search for … then open the first result.”"
private data class PendingGoal(val request: String, val question: String, val page: String, val station: StationChoice?)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(colorScheme = lightColorScheme(primary = Color(0xFFA43708),
                surface = Color(0xFFF5EDE2), onSurface = Color(0xFF2C2123))) {
                Surface(Modifier.fillMaxSize()) { PrototypeBrowser(lifecycle) }
            }
        }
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
        )
    }
    val cloudEndpoint = remember { plannerEndpoint(BuildConfig.PLANNER_URL) }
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
    var pendingGoal by remember { mutableStateOf<PendingGoal?>(null) }
    var home by remember { mutableStateOf(true) }
    var homeMessage by remember { mutableStateOf("") }
    var journey by remember { mutableStateOf<Journey?>(null) }
    var queuedDetails by remember { mutableStateOf<Map<String, String>?>(null) }
    var queuedGoal by remember { mutableStateOf<String?>(null) }
    var homeContext by remember { mutableStateOf("") }
    var autoRun by remember { mutableStateOf(false) }
    var listenAgain by remember { mutableStateOf(false) }

    fun cancelVoice() {
        listenAgain = false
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
        if (home) homeMessage = ""
        status = "Task stopped."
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

    fun rejectRequest() {
        val reply = if (language == VoiceLanguage.HINDI) "मैं इसमें मदद नहीं कर सकता।" else "I can’t help with that."
        homeContext = ""
        pendingGoal = null
        queuedGoal = null
        queuedDetails = null
        homeMessage = reply
        status = reply
        readAloud(reply)
    }

    fun navigate(raw: String) {
        val url = Uri.parse(raw)
        if (!allowedPage(raw)) {
            rejectRequest()
            return
        }
        stopAgent()
        cancelVoice()
        ready = false
        focus.clearFocus()
        address = url.toString()
        webView?.loadUrl(address)
    }

    fun returnHome() {
        stopAgent()
        cancelVoice()
        queuedGoal = null
        queuedDetails = null
        autoRun = false
        pendingGoal = null
        command = ""
        voiceDraftPage = null
        homeMessage = ""
        homeContext = ""
        journey = null
        home = true
        webView?.stopLoading()
    }

    fun launchService(destination: Journey) {
        homeContext = ""
        homeMessage = ""
        journey = destination
        queuedGoal = destination.goal.takeIf { it.isNotBlank() }
        navigate(destination.url)
    }

    fun submitHome(input: String, spoken: Boolean = false) {
        if (agentJob != null || input.isBlank()) return
        val endpoint = cloudEndpoint
        val fullGoal = if (homeContext.isBlank()) input else "$homeContext\nUser: $input"
        val hindi = language == VoiceLanguage.HINDI
        if (endpoint == null || fullGoal.length > 4000) {
            homeMessage = if (endpoint == null) "Online assistance is unavailable in this build."
                else "Please start again with a shorter request."
            homeContext = ""
            readAloud(homeMessage)
            return
        }
        homeMessage = if (hindi) "समझ रहा हूँ…" else "Understanding your request…"
        val job = scope.launch(start = CoroutineStart.LAZY) {
            try {
                val plan = modelAgent.interpret(endpoint, fullGoal)
                agentJob = null
                val question = plan["question"].orEmpty()
                when {
                    plan["intent"] == "urgent" -> {
                        homeContext = ""
                        homeMessage = if (hindi) "तुरंत चिकित्सा सहायता लें। आपात स्थिति में 112 पर कॉल करें।"
                            else "Please seek urgent medical care now. In an emergency in India, call 112."
                        readAloud(homeMessage)
                    }
                    plan["intent"] == "unsupported" -> rejectRequest()
                    question.isNotBlank() -> {
                        homeContext = "$fullGoal\nAssistant: $question"
                        homeMessage = question
                        speech.speak(question, onDone = { listenAgain = spoken }) { homeMessage = it }
                    }
                    else -> {
                        val destination = interpretedJourney(fullGoal, plan)
                        if (destination == null) rejectRequest() else {
                            queuedDetails = plan + ("service" to plan.getValue("intent"))
                            launchService(destination)
                        }
                    }
                }
            } catch (failure: ModelBrowserAgent.PlannerFailure) {
                homeMessage = failure.message ?: "Online assistance is unavailable."
                readAloud(homeMessage)
            } finally {
                if (agentJob == coroutineContext[Job]) agentJob = null
            }
        }
        agentJob = job
        job.start()
    }

    fun startVoice(page: String) {
        val fromHome = page == "home"
        if (fromHome != home || running || listening || agentJob != null || journey != null) return
        if (!fromHome && (!ready || page != webView?.url)) return
        focus.clearFocus()
        speech.stop()
        speechError = null
        listening = true
        status = if (language == VoiceLanguage.HINDI) "सुन रहा है…" else "Listening…"
        val version = pageVersion
        voice.listen(language, onResult = { matches ->
            listening = false
            if (fromHome && home) {
                submitHome(matches.first(), spoken = true)
            } else if (version != pageVersion || page != webView?.url) {
                status = "The page changed. Try the voice command again."
            } else {
                val recognized = if (cloudEndpoint != null || pendingGoal != null) matches.first()
                    else matches.firstOrNull { parseBrowserGoal(it) != null || parseCommand(it, spoken = true) != null }
                command = recognized?.let { parseCommand(it, spoken = true)?.asText() ?: it } ?: matches.first()
                voiceDraftPage = page
                autoRun = recognized != null
                status = if (recognized == null) "Edit the transcript into a search, click, read, highlight, or fill command."
                    else "Review the command, then tap Run."
            }
        }, onError = { message ->
            listening = false
            status = message
            if (fromHome) homeMessage = message
        })
    }

    val microphonePermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        val page = permissionPage
        permissionPage = null
        if (granted && page != null) startVoice(page)
        else if (!granted) {
            status = "Microphone access is off. You can still type commands."
            if (home) homeMessage = status
        }
    }

    fun speakCommand() {
        if (listening) {
            cancelVoice()
            status = "Voice input stopped."
            return
        }
        val page = if (home) "home" else webView?.url ?: return
        if (context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            startVoice(page)
        } else {
            permissionPage = page
            microphonePermission.launch(Manifest.permission.RECORD_AUDIO)
        }
    }

    fun runCommand(details: Map<String, String>? = null) {
        if (agentJob != null) {
            stopAgent()
            return
        }
        val view = webView ?: return
        val page = view.url ?: return
        if (!ready || running || listening || !allowedPage(page)) return
        speechError = null
        val voicePage = voiceDraftPage
        if (voicePage != null && voicePage != page) {
            status = "The page changed. Record a new command."
            command = ""
            voiceDraftPage = null
            return
        }
        val pending = pendingGoal?.takeIf { it.page == page }
        val local = details
        val code = pending?.let { stationAnswer(it.question, command) }
        val endpoint = when {
            cloudEndpoint != null -> cloudEndpoint
            local != null || (pending?.station != null && code != null) -> localEndpoint
            else -> null
        }
        val directFormCommand = command.trimStart().let {
            it.startsWith("highlight ", ignoreCase = true) || it.startsWith("fill ", ignoreCase = true)
        }
        val parsed = if (details == null && pending == null && (endpoint == null || directFormCommand)) parseCommand(command) else null
        if (parsed == null) {
            val goal = if (details == null) parseBrowserGoal(command) else null
            val useModel = endpoint != null && (pending != null || goal?.singleOrNull()?.action != "read")
            if (!useModel && (goal == null || command.trimStart().startsWith("find ", ignoreCase = true))) {
                status = "Online assistance is unavailable. Continue on the page."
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
                        modelAgent.run(view, request, endpoint,
                            local = local, station = pending?.station, stationCode = code,
                            ready = { view === webView && ready }, report = { status = it })
                    } else {
                        AgentOutcome(agent.run(view, requireNotNull(goal),
                            ready = { view === webView && ready }, report = { status = it }))
                    }
                    status = outcome.message
                    if (outcome.needsReply) {
                        pendingGoal = view.url?.let { PendingGoal(request, outcome.message, it, outcome.station) }
                        command = ""
                        voiceDraftPage = null
                    }
                    if (voicePage != null && outcome.needsReply) {
                        speech.speak(outcome.message, onDone = { listenAgain = true }) { speechError = it }
                    } else if (voicePage != null || goal?.lastOrNull()?.action == "read") readAloud(outcome.message)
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

    LaunchedEffect(home, ready, queuedGoal, failedPage) {
        val request = queuedGoal ?: return@LaunchedEffect
        if (home || !ready || failedPage != null) return@LaunchedEffect
        delay(550)
        command = request
        voiceDraftPage = webView?.url
        queuedGoal = null
        val details = queuedDetails
        queuedDetails = null
        runCommand(details)
    }
    LaunchedEffect(autoRun) {
        if (autoRun) {
            autoRun = false
            if (!home && ready) runCommand()
        }
    }
    LaunchedEffect(listenAgain) {
        if (listenAgain && !listening && (pendingGoal != null || homeContext.isNotBlank())) {
            listenAgain = false
            speakCommand()
        }
    }
    BackHandler(enabled = agentJob != null || !home || journey != null || listening || homeContext.isNotBlank()) {
        when {
            listening -> cancelVoice()
            agentJob != null -> stopAgent()
            !home && canGoBack -> webView?.goBack()
            else -> returnHome()
        }
    }
    Box(Modifier.fillMaxSize()) {
    Column(
        modifier = Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing).imePadding(),
    ) {
        Surface(tonalElevation = 2.dp) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically) {
                TextButton(onClick = { if (canGoBack) { stopAgent(); webView?.goBack() } else returnHome() },
                    modifier = Modifier.semantics { contentDescription = "Back" }) {
                    Text("‹", style = MaterialTheme.typography.headlineSmall)
                }
                Text(Uri.parse(address).host ?: address, modifier = Modifier.weight(1f), maxLines = 1)
                TextButton(onClick = { returnHome() }) { Text("Home") }
                Box {
                    TextButton(onClick = { menuOpen = true }, modifier = Modifier.semantics {
                        contentDescription = "Browser menu"
                    }) { Text("⋮", style = MaterialTheme.typography.headlineSmall) }
                    DropdownMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
                        DropdownMenuItem(text = { Text("Forward") }, enabled = canGoForward,
                            onClick = { menuOpen = false; stopAgent(); webView?.goForward() })
                        DropdownMenuItem(text = { Text("ORS demo") }, onClick = { menuOpen = false; navigate(orsReplica) })
                        DropdownMenuItem(text = { Text("Sample form") }, onClick = { menuOpen = false; navigate(sampleForm) })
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
                            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): android.webkit.WebResourceResponse? {
                                if (request.isForMainFrame && !allowedPage(request.url.toString())) {
                                    return android.webkit.WebResourceResponse(
                                        "text/plain", "UTF-8", 403, "Forbidden", emptyMap(),
                                        "I can’t help with that.".byteInputStream()
                                    )
                                }
                                return assetLoader.shouldInterceptRequest(request.url)
                            }

                            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                                if (!request.isForMainFrame || allowedPage(request.url.toString())) return false
                                stopAgent()
                                rejectRequest()
                                return true
                            }

                            override fun onPageStarted(view: WebView, url: String?, favicon: android.graphics.Bitmap?) {
                                if (url == null || !allowedPage(url)) {
                                    view.stopLoading()
                                    returnHome()
                                    rejectRequest()
                                    return
                                }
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
                                    orsReplica -> "ORS demo"
                                    sampleForm -> "Sample form"
                                    else -> url ?: address
                                }
                                canGoBack = view.canGoBack()
                                canGoForward = view.canGoForward()
                            }

                            override fun onPageFinished(view: WebView, url: String?) {
                                if (url == view.url && url != failedPage) {
                                    ready = url?.let { allowedPage(it) } == true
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
                key(status) {
                    Text(status, Modifier.padding(top = 6.dp).heightIn(max = 76.dp).verticalScroll(rememberScrollState()),
                        style = MaterialTheme.typography.bodySmall)
                }
                speechError?.let {
                    Text(it, Modifier.padding(top = 4.dp), color = MaterialTheme.colorScheme.error,
                        style = MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
    if (home) {
        VoiceHome(journey, listening, language == VoiceLanguage.HINDI, homeMessage, busy = agentJob != null,
            onSpeak = { speakCommand() },
            onLanguage = {
                language = if (language == VoiceLanguage.ENGLISH) VoiceLanguage.HINDI else VoiceLanguage.ENGLISH
                homeMessage = ""
            },
            onSubmit = { submitHome(it) },
            onFinish = { journey = null; home = false },
        )
    }
    }
}
