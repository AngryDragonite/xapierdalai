package com.xapierdalai.screentime

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.util.Base64
import android.util.LruCache
import android.net.Uri
import android.os.Build
import android.os.Process
import android.provider.Settings
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.module.annotations.ReactModule
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import java.io.ByteArrayOutputStream
import java.util.concurrent.TimeUnit
import java.io.File
import java.util.Calendar
import java.util.concurrent.Executors

/**
 * Screen time native module (spec §10, §19.3). JS name: "ScreenTime" – JS spec in
 * `src/native/NativeScreenTime.ts`.
 *
 * Runs through the new-architecture TurboModule *interop layer* (enabled by default in RN 0.88
 * stable builds, see ReactNativeNewArchitectureFeatureFlagsDefaults.useTurboModuleInterop), so no
 * `codegenConfig` in package.json is needed. Migration path to a codegen'd TurboModule is described
 * in docs/requests/mobile-features.md.
 *
 * Privacy: only reads usage EVENTS (package + timestamps). Never reads notifications, messages or any
 * app content.
 */
@ReactModule(name = ScreenTimeModule.NAME)
class ScreenTimeModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {

  companion object {
    const val NAME = "ScreenTime"
    /** look-back before midnight so apps already in foreground at 00:00 are counted */
    private const val LOOKBACK_MS = 3L * 60 * 60 * 1000
    /** window queried before the day to detect whether OS history reaches back that far */
    private const val RETENTION_PROBE_MS = 24L * 60 * 60 * 1000
    // UsageEvents.Event constants not available on minSdk 24 as named fields
    private const val ACTIVITY_STOPPED = 23
    private const val DEVICE_SHUTDOWN = 26
  }

  private val executor = Executors.newSingleThreadExecutor()
  /** icons are decoded off the usage executor so a long list never blocks a sync */
  private val iconExecutor = Executors.newFixedThreadPool(2)
  /** packageName@size@version → base64 PNG */
  private val iconCache = LruCache<String, String>(300)

  override fun getName(): String = NAME

  override fun invalidate() {
    executor.shutdown()
    iconExecutor.shutdown()
    super.invalidate()
  }

  // ───────────────────────── permission

  private fun hasUsageAccess(): Boolean {
    val appOps = ctx.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
    val mode =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
          @Suppress("DEPRECATION")
          appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName)
        } else {
          @Suppress("DEPRECATION")
          appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName)
        }
    return if (mode == AppOpsManager.MODE_DEFAULT) {
      ctx.checkCallingOrSelfPermission(android.Manifest.permission.PACKAGE_USAGE_STATS) ==
          PackageManager.PERMISSION_GRANTED
    } else {
      mode == AppOpsManager.MODE_ALLOWED
    }
  }

  @ReactMethod
  fun isUsageAccessGranted(promise: Promise) {
    try {
      promise.resolve(hasUsageAccess())
    } catch (e: Exception) {
      promise.reject("E_USAGE_ACCESS_CHECK", e.message, e)
    }
  }

  @ReactMethod
  fun openUsageAccessSettings(promise: Promise) {
    try {
      val intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)
      // Some OEMs (Android 10+) support deep-linking to our own entry.
      intent.data = Uri.fromParts("package", ctx.packageName, null)
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      try {
        ctx.startActivity(intent)
      } catch (_: Exception) {
        ctx.startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("E_OPEN_SETTINGS", e.message, e)
    }
  }

  // ───────────────────────── apps

  @ReactMethod
  fun listLaunchableApps(promise: Promise) {
    executor.execute {
      try {
        val pm = ctx.packageManager
        val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val infos =
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
              pm.queryIntentActivities(intent, PackageManager.ResolveInfoFlags.of(0L))
            } else {
              @Suppress("DEPRECATION") pm.queryIntentActivities(intent, 0)
            }
        val seen = HashSet<String>()
        val apps =
            infos
                .mapNotNull { ri ->
                  val pkg = ri.activityInfo?.packageName ?: return@mapNotNull null
                  if (pkg == ctx.packageName || !seen.add(pkg)) return@mapNotNull null
                  pkg to ri.loadLabel(pm).toString()
                }
                .sortedBy { it.second.lowercase() }
        val arr = Arguments.createArray()
        for ((pkg, label) in apps) {
          val m = Arguments.createMap()
          m.putString("packageName", pkg)
          m.putString("label", label)
          arr.pushMap(m)
        }
        promise.resolve(arr)
      } catch (e: Exception) {
        promise.reject("E_LIST_APPS", e.message, e)
      }
    }
  }

  /**
   * Launcher icon of an installed app as a base64 PNG (no "data:" prefix), or null when the package
   * is gone. Cached in memory and in cacheDir/app-icons, keyed by package + size + app version so an
   * app update refreshes its icon.
   */
  @ReactMethod
  fun getAppIcon(packageName: String, sizePx: Double, promise: Promise) {
    iconExecutor.execute {
      try {
        val size = sizePx.toInt().coerceIn(16, 256)
        val pm = ctx.packageManager
        val info =
            try {
              if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) pm.getPackageInfo(packageName, PackageManager.PackageInfoFlags.of(0L))
              else @Suppress("DEPRECATION") pm.getPackageInfo(packageName, 0)
            } catch (_: PackageManager.NameNotFoundException) {
              promise.resolve(null)
              return@execute
            }
        val version = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) info.longVersionCode else @Suppress("DEPRECATION") info.versionCode.toLong()
        val key = "$packageName@$size@$version"
        iconCache.get(key)?.let {
          promise.resolve(it)
          return@execute
        }
        val dir = File(ctx.cacheDir, "app-icons").apply { mkdirs() }
        val file = File(dir, key.replace(Regex("[^A-Za-z0-9._@-]"), "_") + ".b64")
        if (file.exists()) {
          val cached = file.readText()
          iconCache.put(key, cached)
          promise.resolve(cached)
          return@execute
        }
        val drawable = pm.getApplicationIcon(packageName)
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        drawable.setBounds(0, 0, size, size)
        drawable.draw(Canvas(bmp))
        val out = ByteArrayOutputStream()
        bmp.compress(Bitmap.CompressFormat.PNG, 100, out)
        bmp.recycle()
        val b64 = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
        iconCache.put(key, b64)
        try {
          file.writeText(b64)
        } catch (_: Exception) {
          /* disk cache is best-effort */
        }
        promise.resolve(b64)
      } catch (e: Exception) {
        promise.reject("E_APP_ICON", e.message, e)
      }
    }
  }

  // ───────────────────────── background sync

  /** Periodic WorkManager job (OS minimum 15 min, may be deferred by battery saving). */
  @ReactMethod
  fun scheduleBackgroundSync(intervalMinutes: Double, promise: Promise) {
    try {
      val minutes = intervalMinutes.toLong().coerceAtLeast(15)
      val request =
          PeriodicWorkRequestBuilder<ScreenTimeSyncWorker>(minutes, TimeUnit.MINUTES)
              .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
              .addTag("interval-$minutes")
              .build()
      // UPDATE keeps the schedule but applies a changed interval
      WorkManager.getInstance(ctx).enqueueUniquePeriodicWork(ScreenTimeSyncWorker.UNIQUE_NAME, ExistingPeriodicWorkPolicy.UPDATE, request)
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("E_SCHEDULE_SYNC", e.message, e)
    }
  }

  @ReactMethod
  fun cancelBackgroundSync(promise: Promise) {
    try {
      WorkManager.getInstance(ctx).cancelUniqueWork(ScreenTimeSyncWorker.UNIQUE_NAME)
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("E_CANCEL_SYNC", e.message, e)
    }
  }

  // ───────────────────────── usage

  /**
   * @param dateMillis any instant inside the local day to aggregate
   * @param packages packages to report (monitored apps)
   * @param sessionGapMs provisional gap (JS config) merging foreground intervals into one launch
   * @param retentionDays provisional max age (JS config) after which OS event data is assumed pruned
   */
  @ReactMethod
  fun getDailyUsage(dateMillis: Double, packages: ReadableArray, sessionGapMs: Double, retentionDays: Double, promise: Promise) {
    executor.execute {
      try {
        val pkgs = HashSet<String>()
        for (i in 0 until packages.size()) packages.getString(i)?.let { pkgs.add(it) }
        val now = System.currentTimeMillis()
        val window = buildWindow(dateMillis.toLong(), now)
        val out = Arguments.createMap()
        out.putDouble("dayStart", window.dayStart.toDouble())
        out.putDouble("dayEnd", window.dayEnd.toDouble())

        if (!hasUsageAccess()) {
          out.putBoolean("permissionGranted", false)
          out.putBoolean("complete", false)
          out.putArray("apps", Arguments.createArray())
          promise.resolve(out)
          return@execute
        }
        out.putBoolean("permissionGranted", true)

        val usm = ctx.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
        val events = ArrayList<UsageAggregator.Event>()
        var eventsInDay = 0
        val ue = usm.queryEvents(window.dayStart - LOOKBACK_MS, window.dayEnd)
        @Suppress("DEPRECATION") val fg = UsageEvents.Event.MOVE_TO_FOREGROUND // == ACTIVITY_RESUMED (API 29+)
        @Suppress("DEPRECATION") val bg = UsageEvents.Event.MOVE_TO_BACKGROUND // == ACTIVITY_PAUSED (API 29+)
        val ev = UsageEvents.Event()
        while (ue.hasNextEvent()) {
          ue.getNextEvent(ev)
          if (ev.timeStamp >= window.dayStart) eventsInDay++
          val kind =
              when (ev.eventType) {
                fg -> UsageAggregator.Kind.START
                bg, ACTIVITY_STOPPED -> UsageAggregator.Kind.STOP
                DEVICE_SHUTDOWN -> UsageAggregator.Kind.CLOSE_ALL
                else -> null
              } ?: continue
          events.add(UsageAggregator.Event(ev.timeStamp, ev.packageName, ev.className, kind))
        }

        // Completeness heuristics (spec §19.3: 0 min ≠ no data):
        //  - day older than provisional OS retention → events probably pruned
        //  - no events at all for the whole day (any app) → OS returned nothing
        //  - OS history does not reach before this day → retention boundary cuts into the day
        val ageDays = (startOfDay(now) - window.dayStart) / (24L * 60 * 60 * 1000)
        val tooOld = ageDays > retentionDays.toLong()
        val noEvents = eventsInDay == 0
        val historyStartsInsideDay = if (noEvents || tooOld) false else !hasAnyEvent(usm, window.dayStart - RETENTION_PROBE_MS, window.dayStart)
        val complete = !tooOld && !noEvents && !historyStartsInsideDay
        out.putBoolean("complete", complete)

        val stats = UsageAggregator.aggregate(events, window, pkgs, sessionGapMs.toLong())
        val arr = Arguments.createArray()
        for (s in stats.values) {
          val m = Arguments.createMap()
          m.putString("packageName", s.packageName)
          m.putDouble("foregroundMs", s.foregroundMs.toDouble())
          // launches unreliable when the event stream looks truncated
          if (complete) m.putInt("launches", s.launches) else m.putNull("launches")
          m.putDouble("longestSessionMs", s.longestSessionMs.toDouble())
          m.putDouble("nightMs", s.nightMs.toDouble())
          val hourly = Arguments.createArray()
          for (h in s.hourlyMs) hourly.pushDouble(h.toDouble())
          m.putArray("hourlyMs", hourly)
          arr.pushMap(m)
        }
        out.putArray("apps", arr)
        promise.resolve(out)
      } catch (e: Exception) {
        promise.reject("E_USAGE_QUERY", e.message, e)
      }
    }
  }

  private fun hasAnyEvent(usm: UsageStatsManager, from: Long, to: Long): Boolean {
    val ue = usm.queryEvents(from, to)
    return ue.hasNextEvent()
  }

  private fun startOfDay(millis: Long): Long {
    val c = Calendar.getInstance()
    c.timeInMillis = millis
    c.set(Calendar.HOUR_OF_DAY, 0)
    c.set(Calendar.MINUTE, 0)
    c.set(Calendar.SECOND, 0)
    c.set(Calendar.MILLISECOND, 0)
    return c.timeInMillis
  }

  private fun buildWindow(dateMillis: Long, now: Long): UsageAggregator.DayWindow {
    val start = startOfDay(dateMillis)
    val c = Calendar.getInstance()
    c.timeInMillis = start
    val hours = LongArray(25)
    for (h in 0 until 24) {
      c.timeInMillis = start
      c.set(Calendar.HOUR_OF_DAY, h)
      hours[h] = c.timeInMillis
    }
    c.timeInMillis = start
    c.add(Calendar.DAY_OF_YEAR, 1)
    val nextMidnight = c.timeInMillis
    hours[24] = nextMidnight
    // Night = 00:00–05:00 and 23:00–24:00 of this calendar day (spec §5.3/§18 "Nocny Scrollownik").
    val night = listOf(start to hours[5], hours[23] to nextMidnight)
    return UsageAggregator.DayWindow(start, minOf(nextMidnight, now), hours, night)
  }
}
