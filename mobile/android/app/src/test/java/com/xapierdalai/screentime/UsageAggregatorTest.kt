package com.xapierdalai.screentime

import com.xapierdalai.screentime.UsageAggregator.Event
import com.xapierdalai.screentime.UsageAggregator.Kind
import org.junit.Assert.assertEquals
import org.junit.Test

class UsageAggregatorTest {
  private val H = 3_600_000L
  private val M = 60_000L
  private val day0 = 1_000_000_000_000L // arbitrary "midnight"
  private val hours = LongArray(25) { day0 + it * H }
  private val window =
      UsageAggregator.DayWindow(day0, day0 + 24 * H, hours, listOf(day0 to day0 + 5 * H, day0 + 23 * H to day0 + 24 * H))
  private val ig = "com.instagram.android"
  private val gap = 30_000L

  private fun ev(t: Long, kind: Kind, pkg: String = ig, cls: String = "Main") = Event(t, pkg, cls, kind)

  @Test
  fun sumsForegroundAndCountsLaunches() {
    val events =
        listOf(
            ev(day0 + 10 * H, Kind.START),
            ev(day0 + 10 * H + 10 * M, Kind.STOP),
            ev(day0 + 12 * H, Kind.START),
            ev(day0 + 12 * H + 5 * M, Kind.STOP),
        )
    val s = UsageAggregator.aggregate(events, window, setOf(ig), gap)[ig]!!
    assertEquals(15 * M, s.foregroundMs)
    assertEquals(2, s.launches)
    assertEquals(10 * M, s.longestSessionMs)
    assertEquals(10 * M, s.hourlyMs[10])
    assertEquals(5 * M, s.hourlyMs[12])
    assertEquals(0L, s.nightMs)
  }

  @Test
  fun activitySwitchInsideAppIsOneLaunch() {
    val events =
        listOf(
            ev(day0 + 10 * H, Kind.START, cls = "A"),
            ev(day0 + 10 * H + M, Kind.STOP, cls = "A"),
            ev(day0 + 10 * H + M + 500, Kind.START, cls = "B"), // < gap
            ev(day0 + 10 * H + 3 * M, Kind.STOP, cls = "B"),
        )
    val s = UsageAggregator.aggregate(events, window, setOf(ig), gap)[ig]!!
    assertEquals(1, s.launches)
    assertEquals(3 * M - 500, s.foregroundMs)
  }

  @Test
  fun clipsSessionCrossingMidnightAndCountsNight() {
    val events = listOf(ev(day0 - 30 * M, Kind.START), ev(day0 + 20 * M, Kind.STOP))
    val s = UsageAggregator.aggregate(events, window, setOf(ig), gap)[ig]!!
    assertEquals(20 * M, s.foregroundMs)
    assertEquals(20 * M, s.nightMs)
    assertEquals(20 * M, s.hourlyMs[0])
  }

  @Test
  fun stillOpenAtWindowEndIsCountedUntilEnd_andShutdownClosesAll() {
    val w = window.copy(dayEnd = day0 + 15 * H)
    val open = UsageAggregator.aggregate(listOf(ev(day0 + 14 * H, Kind.START)), w, setOf(ig), gap)[ig]!!
    assertEquals(H, open.foregroundMs)
    val shut =
        UsageAggregator.aggregate(
            listOf(ev(day0 + 14 * H, Kind.START), Event(day0 + 14 * H + M, "android", null, Kind.CLOSE_ALL)), w, setOf(ig), gap)[ig]!!
    assertEquals(M, shut.foregroundMs)
  }

  @Test
  fun ignoresUnmonitoredPackagesButReportsMonitoredWithZero() {
    val r = UsageAggregator.aggregate(listOf(ev(day0 + H, Kind.START, pkg = "x"), ev(day0 + 2 * H, Kind.STOP, pkg = "x")), window, setOf(ig), gap)
    assertEquals(setOf(ig), r.keys)
    assertEquals(0L, r[ig]!!.foregroundMs)
    assertEquals(0, r[ig]!!.launches)
  }
}
