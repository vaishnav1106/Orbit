package com.orbit.controlcenter.mobile

import android.app.Activity
import android.content.Intent
import android.os.Build
import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.*
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.journeyapps.barcodescanner.ScanOptions
import com.google.zxing.client.android.Intents
import java.util.UUID
import javax.net.ssl.SSLException
import okhttp3.*
import okio.ByteString
import org.json.JSONObject

private const val MODULE_NAME = "OrbitNative"

class OrbitPackage : BaseReactPackage() {
    override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
        if (name == MODULE_NAME) OrbitModule(reactContext) else null

    override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
        mapOf(MODULE_NAME to ReactModuleInfo(
            MODULE_NAME, OrbitModule::class.java.name, canOverrideExistingModule = false,
            needsEagerInit = false, isCxxModule = false, isTurboModule = false
        ))
    }
}

class OrbitModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {
    override fun getName() = MODULE_NAME
    private val vault = Vault(ctx)
    private var scanner: Promise? = null
    private val links = java.util.concurrent.ConcurrentHashMap<String,Socket>()
    private val results = object: BaseActivityEventListener() {
        override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
            if (requestCode != 5140) return
            val result = if (resultCode == Activity.RESULT_OK) data?.getStringExtra(Intents.Scan.RESULT) else null
            scanner?.resolve(result?.takeIf { it.length <= 3500 })
            scanner = null
        }
    }
    private val connectivity = requireNotNull(ctx.getSystemService(android.net.ConnectivityManager::class.java))
    private val changes = object: android.net.ConnectivityManager.NetworkCallback() {
        private var previous: android.net.Network? = null
        override fun onAvailable(network: android.net.Network) {
            if (previous!=null && previous!=network && ctx.hasActiveReactInstance()) ctx.emitDeviceEvent("orbitNetwork",true)
            previous = network
        }
        override fun onLost(network: android.net.Network) {
            if (previous==network && ctx.hasActiveReactInstance()) ctx.emitDeviceEvent("orbitNetwork",false)
        }
    }
    init {
        ctx.addActivityEventListener(results)
        connectivity.registerDefaultNetworkCallback(changes)
    }
    private var lastNotice = 0L
    @ReactMethod fun notify(event: String) {
        if (Build.VERSION.SDK_INT >= 33 && ctx.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) !=
            android.content.pm.PackageManager.PERMISSION_GRANTED) return
        if (event !in listOf("Pairing approved","Pairing rejected","Access revoked","Connection lost","Connection failed","Monitoring alert","Monitoring recovered")) return
        val now = android.os.SystemClock.elapsedRealtime()
        if (event.startsWith("Connection") && now - lastNotice < 30000) return
        lastNotice = now
        val manager = ctx.getSystemService(android.app.NotificationManager::class.java) ?: return
        val channel = "orbit-connections"
        manager.createNotificationChannel(android.app.NotificationChannel(channel,"Device connections",android.app.NotificationManager.IMPORTANCE_DEFAULT))
        val intent = android.app.PendingIntent.getActivity(ctx,0,Intent(ctx,MainActivity::class.java),android.app.PendingIntent.FLAG_IMMUTABLE)
        val notice = android.app.Notification.Builder(ctx,channel).setSmallIcon(R.drawable.notification)
            .setContentTitle("ORBIT Mobile").setContentText(event).setVisibility(android.app.Notification.VISIBILITY_PRIVATE)
            .setContentIntent(intent).setAutoCancel(true).build()
        try { manager.notify(610,notice) } catch (_: SecurityException) { /* permission changed */ }
    }
    private fun deliver(p: Promise, action: () -> Any?) {
        try { p.resolve(action()) } catch (_: Exception) { p.reject("unavailable","Operation unavailable") }
    }
    @ReactMethod(isBlockingSynchronousMethod = true) fun uuid(): String = UUID.randomUUID().toString()
    @ReactMethod(isBlockingSynchronousMethod = true) fun nonce(): String = encode(ByteArray(32).also { random.nextBytes(it) })
    @ReactMethod fun identity(p: Promise) = deliver(p) { vault.publicIdentity() }
    @ReactMethod fun sign(value: String,p: Promise) = deliver(p) { vault.sign(value) }
    @ReactMethod fun verify(key: String,value: String,sig: String,p: Promise) = deliver(p) { Proof.verify(key,value,sig) }
    @ReactMethod fun load(p: Promise) = deliver(p) { vault.loadProfile() }
    @ReactMethod fun store(profile: String,p: Promise) = deliver(p) { vault.storeProfile(profile);true }
    @ReactMethod fun reset(p: Promise) = deliver(p) { links.values.toList().forEach { it.stop() };vault.reset();true }

    @ReactMethod fun panel(on: Boolean, awake: Boolean, dim: Boolean) {
        val activity = ctx.currentActivity ?: return
        activity.runOnUiThread {
            val window = activity.window
            val controller = androidx.core.view.WindowCompat.getInsetsController(window,window.decorView)
            val bars = androidx.core.view.WindowInsetsCompat.Type.systemBars()
            if (on) {
                controller.systemBarsBehavior = androidx.core.view.WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                controller.hide(bars)
            } else controller.show(bars)
            val wake = android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
            if (on && awake) window.addFlags(wake) else window.clearFlags(wake)
            window.attributes = window.attributes.apply { screenBrightness = if (on && dim) 0.08f else -1f }
            activity.requestedOrientation = if (on) android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                else android.content.pm.ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
        }
    }
    @ReactMethod fun phone(p: Promise) = deliver(p) {
        val battery = requireNotNull(ctx.getSystemService(android.os.BatteryManager::class.java))
        val level = battery.getIntProperty(android.os.BatteryManager.BATTERY_PROPERTY_CAPACITY)
        val memory = android.app.ActivityManager.MemoryInfo()
        requireNotNull(ctx.getSystemService(android.app.ActivityManager::class.java)).getMemoryInfo(memory)
        val cm = connectivity
        val link = cm.getNetworkCapabilities(cm.activeNetwork)
        val network = when {
            link == null -> "Offline"
            link.hasTransport(android.net.NetworkCapabilities.TRANSPORT_VPN) -> "VPN"
            link.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI) -> "Wi-Fi"
            link.hasTransport(android.net.NetworkCapabilities.TRANSPORT_CELLULAR) -> "Cellular"
            else -> "Other"
        }
        Arguments.createMap().apply {
            putString("model",Build.MODEL)
            putString("version",Build.VERSION.RELEASE)
            putString("app",BuildConfig.VERSION_NAME)
            if (level in 0..100) putInt("battery",level)
            putBoolean("charging",battery.isCharging)
            putDouble("memory",memory.availMem.toDouble())
            putDouble("storage",ctx.filesDir.usableSpace.toDouble())
            putDouble("uptime",android.os.SystemClock.elapsedRealtime()/1000.0)
            putString("network",network)
            val intent = ctx.registerReceiver(null, android.content.IntentFilter(android.content.Intent.ACTION_BATTERY_CHANGED))
            val temp = intent?.getIntExtra(android.os.BatteryManager.EXTRA_TEMPERATURE,Int.MIN_VALUE)
            if (temp != null && temp in -600..1800) putDouble("temperature",temp/10.0)
            if (Build.VERSION.SDK_INT >= 29) {
                val state = ctx.getSystemService(android.os.PowerManager::class.java)?.currentThermalStatus
                val levels = listOf("None","Light","Moderate","Severe","Critical","Emergency","Shutdown")
                if (state != null && state in levels.indices) putString("thermal",levels[state])
            }
            android.net.TrafficStats.getTotalRxBytes().takeIf { it >= 0 }?.let { putDouble("received",it.toDouble()) }
            android.net.TrafficStats.getTotalTxBytes().takeIf { it >= 0 }?.let { putDouble("sent",it.toDouble()) }
        }
    }
    @ReactMethod fun scan(p: Promise) {
        val activity = ctx.currentActivity
        if (activity == null || scanner != null || ctx.checkSelfPermission(android.Manifest.permission.CAMERA) !=
            android.content.pm.PackageManager.PERMISSION_GRANTED) {
            p.reject("camera","Camera unavailable")
            return
        }
        scanner = p
        activity.runOnUiThread {
            try {
                val options = ScanOptions().setDesiredBarcodeFormats(ScanOptions.QR_CODE)
                    .setOrientationLocked(false).setBeepEnabled(false).setBarcodeImageEnabled(false)
                    .setPrompt("Scan the temporary ORBIT desktop code")
                activity.startActivityForResult(options.createScanIntent(activity),5140)
            } catch (_: Exception) { scanner=null;p.reject("camera","Camera unavailable") }
        }
    }
    private inner class Socket(val id: String,val origin: Origin,val ready: Promise): WebSocketListener() {
        var ws: WebSocket? = null
        private var opened = false
        private var ended = false
        private fun event(kind: String, raw: String = "") {
            if (ctx.hasActiveReactInstance()) ctx.emitDeviceEvent("orbitSocket", Arguments.createMap().apply {
                putString("id",id);putString("kind",kind);putString("raw",raw)
            })
        }
        @Synchronized override fun onOpen(webSocket: WebSocket, response: Response) {
            if (ended) return webSocket.cancel()
            opened = true
            ready.resolve(true)
        }
        @Synchronized override fun onMessage(webSocket: WebSocket, text: String) {
            if (ended) return
            if (text.length > 16384 || text.toByteArray().size > 16384) stop() else event("message",text)
        }
        override fun onMessage(webSocket: WebSocket, bytes: ByteString) = stop()
        override fun onClosed(webSocket: WebSocket,code: Int,reason: String) = stop()
        override fun onClosing(webSocket: WebSocket,code: Int,reason: String) = stop()
        override fun onFailure(webSocket: WebSocket,t: Throwable,response: Response?) = stop(t is SSLException)
        @Synchronized fun stop(certificate: Boolean=false) {
            if (ended) return
            ended = true
            links.remove(id,this)
            if (opened) event("close") else ready.reject(if(certificate)"certificate" else "offline","Connection failed")
            ws?.cancel()
            origin.client.connectionPool.evictAll()
            origin.client.dispatcher.executorService.shutdown()
        }
        @Synchronized fun write(line: String) {
            val socket = ws ?: return
            if (ended || !opened || line.toByteArray().size > 16384 || socket.queueSize() > 65536 || !socket.send(line)) stop()
        }
    }
    @ReactMethod fun open(id: String, input: String, p: Promise) {
        try {
            require(input.length <= 3500)
            val info = JSONObject(input)
            val origin = Origin(info.getString("host"),info.getInt("port"),info.getString("certificate"),info.getString("fingerprint"))
            require(links.size < 4 && !links.containsKey(id))
            val listener = Socket(id,origin,p)
            links[id] = listener
            listener.ws = origin.client.newWebSocket(origin.request,listener)
        } catch (_: Exception) { p.reject("certificate","Peer verification failed") }
    }
    @ReactMethod fun send(id: String,raw: String) { links[id]?.write(raw) }
    @ReactMethod fun close(id: String) { links[id]?.stop() }
    override fun invalidate() {
        links.values.toList().forEach { it.stop() }
        connectivity.unregisterNetworkCallback(changes)
        ctx.removeActivityEventListener(results)
        scanner?.resolve(null)
        scanner = null
        super.invalidate()
    }
}
