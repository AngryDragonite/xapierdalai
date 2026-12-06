package com.xapierdalai.screentime

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Log
import androidx.work.Worker
import androidx.work.WorkerParameters
import com.facebook.react.ReactApplication
import com.facebook.react.ReactInstanceEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import com.facebook.react.jstasks.HeadlessJsTaskContext
import com.facebook.react.jstasks.HeadlessJsTaskEventListener
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * Periodic background screen-time sync (TODO item "Automatyczna synchronizacja", spec §10).
 *
 * Runs the JS headless task "ScreenTimeBackgroundSync" (registered in index.js → runBackgroundSync in
 * src/native/screenTime.ts), i.e. exactly the same collection + upload + token refresh code as the app.
 * Starts the React host in the background when the app is not running (same steps as RN's
 * HeadlessJsTaskService, without a Service, so it is allowed from a WorkManager job on Android 8+).
 * When the app is in the foreground the task is skipped – the in-app auto-sync handles it.
 */
class ScreenTimeSyncWorker(appContext: Context, params: WorkerParameters) : Worker(appContext, params) {

  companion object {
    const val TASK = "ScreenTimeBackgroundSync"
    const val UNIQUE_NAME = "xap-screen-time-sync"
    private const val TASK_TIMEOUT_MS = 60_000L
    private const val TAG = "ScreenTimeSyncWorker"
  }

  override fun doWork(): Result {
    val app = applicationContext as? ReactApplication ?: return Result.failure()
    val done = CountDownLatch(1)
    var failed = false
    val main = Handler(Looper.getMainLooper())

    fun runTask(ctx: ReactContext) {
      try {
        val tasks = HeadlessJsTaskContext.getInstance(ctx)
        val config = HeadlessJsTaskConfig(TASK, Arguments.createMap(), TASK_TIMEOUT_MS, false)
        var taskId = -1
        tasks.addTaskEventListener(
            object : HeadlessJsTaskEventListener {
              override fun onHeadlessJsTaskStart(id: Int) = Unit

              override fun onHeadlessJsTaskFinish(id: Int) {
                if (id == taskId) {
                  tasks.removeTaskEventListener(this)
                  done.countDown()
                }
              }
            },
        )
        taskId = tasks.startTask(config)
      } catch (e: IllegalStateException) {
        // app is in the foreground → in-app auto-sync covers it
        Log.i(TAG, "skipped: ${e.message}")
        done.countDown()
      } catch (e: Exception) {
        Log.w(TAG, "headless task failed", e)
        failed = true
        done.countDown()
      }
    }

    main.post {
      try {
        val host = app.reactHost ?: throw IllegalStateException("no ReactHost")
        val current = host.currentReactContext
        if (current != null) {
          runTask(current)
        } else {
          host.addReactInstanceEventListener(
              object : ReactInstanceEventListener {
                override fun onReactContextInitialized(context: ReactContext) {
                  host.removeReactInstanceEventListener(this)
                  main.post { runTask(context) }
                }
              },
          )
          host.start()
        }
      } catch (e: Exception) {
        Log.w(TAG, "could not start React host", e)
        failed = true
        done.countDown()
      }
    }

    val finished = done.await(TASK_TIMEOUT_MS + 30_000, TimeUnit.MILLISECONDS)
    return if (!finished || failed) Result.retry() else Result.success()
  }
}
