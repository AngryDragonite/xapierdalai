package com.xapierdalai.screentime

/**
 * Pure-Kotlin aggregation of OS usage events into per-app daily stats (spec §10, §19.3).
 * No Android dependencies → unit-testable on the JVM.
 *
 * Only usage *events* (package, activity class, timestamp, type) are processed – never content.
 */
object UsageAggregator {

  /** Event kinds we care about, mapped from UsageEvents.Event types by the module. */
  enum class Kind { START, STOP, CLOSE_ALL }

  data class Event(val timestamp: Long, val packageName: String, val className: String?, val kind: Kind)

  /**
   * Local-time boundaries of the day being aggregated. Computed by the caller with Calendar so DST
   * days (23/25 h) are handled correctly.
   */
  data class DayWindow(
      val dayStart: Long,
      /** exclusive; min(next midnight, now) */
      val dayEnd: Long,
      /** 25 values: start of each local hour 0..23 + next midnight */
      val hourBoundaries: LongArray,
      /** [start, end) intervals counted as "night" (23:00–05:00 parts belonging to this day) */
      val nightWindows: List<Pair<Long, Long>>,
  )

  data class AppStats(
      val packageName: String,
      var foregroundMs: Long = 0,
      var launches: Int = 0,
      var longestSessionMs: Long = 0,
      var nightMs: Long = 0,
      val hourlyMs: LongArray = LongArray(24),
  )

  /**
   * @param events events sorted by timestamp, may start before dayStart (look-back) so that an app
   *   already in foreground at midnight is accounted for.
   * @param sessionGapMs two foreground intervals separated by less than this are one session/launch.
   */
  fun aggregate(
      events: List<Event>,
      window: DayWindow,
      packages: Set<String>,
      sessionGapMs: Long,
  ): Map<String, AppStats> {
    // 1) raw foreground intervals per package (union over activities of that package)
    val openActivities = HashMap<String, MutableSet<String>>()
    val fgSince = HashMap<String, Long>()
    val intervals = HashMap<String, MutableList<LongArray>>()

    fun close(pkg: String, ts: Long) {
      val since = fgSince.remove(pkg) ?: return
      if (ts > since) intervals.getOrPut(pkg) { mutableListOf() }.add(longArrayOf(since, ts))
    }

    for (e in events) {
      if (e.timestamp > window.dayEnd) break
      when (e.kind) {
        Kind.CLOSE_ALL -> {
          for (pkg in fgSince.keys.toList()) close(pkg, e.timestamp)
          openActivities.clear()
        }
        Kind.START -> {
          if (e.packageName !in packages) continue
          val set = openActivities.getOrPut(e.packageName) { HashSet() }
          if (set.isEmpty()) fgSince[e.packageName] = e.timestamp
          set.add(e.className ?: "")
        }
        Kind.STOP -> {
          if (e.packageName !in packages) continue
          val set = openActivities[e.packageName] ?: continue
          // Unknown activity STOP (start happened before look-back): close the whole package.
          if (!set.remove(e.className ?: "")) set.clear()
          if (set.isEmpty()) close(e.packageName, e.timestamp)
        }
      }
    }
    // still in foreground at end of window (today: "now")
    for (pkg in fgSince.keys.toList()) close(pkg, window.dayEnd)

    // 2) clip to the day, merge into sessions, compute stats
    val result = HashMap<String, AppStats>()
    for (pkg in packages) result[pkg] = AppStats(pkg)

    for ((pkg, list) in intervals) {
      val stats = result[pkg] ?: continue
      val clipped =
          list
              .mapNotNull { iv ->
                val s = maxOf(iv[0], window.dayStart)
                val en = minOf(iv[1], window.dayEnd)
                if (en > s) longArrayOf(s, en) else null
              }
              .sortedBy { it[0] }
      if (clipped.isEmpty()) continue

      // merge intervals separated by < sessionGapMs into sessions
      val sessions = mutableListOf<LongArray>()
      var curStart = clipped[0][0]
      var curEnd = clipped[0][1]
      var curActive = clipped[0][1] - clipped[0][0]
      for (i in 1 until clipped.size) {
        val iv = clipped[i]
        if (iv[0] - curEnd < sessionGapMs) {
          // per-package intervals never overlap (activities are unioned above)
          curActive += iv[1] - iv[0]
          curEnd = maxOf(curEnd, iv[1])
        } else {
          sessions.add(longArrayOf(curStart, curEnd, curActive))
          curStart = iv[0]
          curEnd = iv[1]
          curActive = iv[1] - iv[0]
        }
      }
      sessions.add(longArrayOf(curStart, curEnd, curActive))

      stats.launches = sessions.size
      stats.longestSessionMs = sessions.maxOf { it[2] }

      for (iv in clipped) {
        stats.foregroundMs += iv[1] - iv[0]
        for (h in 0 until 24) {
          stats.hourlyMs[h] += overlap(iv[0], iv[1], window.hourBoundaries[h], window.hourBoundaries[h + 1])
        }
        for ((ns, ne) in window.nightWindows) stats.nightMs += overlap(iv[0], iv[1], ns, ne)
      }
    }
    return result
  }

  private fun overlap(a0: Long, a1: Long, b0: Long, b1: Long): Long = maxOf(0L, minOf(a1, b1) - maxOf(a0, b0))
}
