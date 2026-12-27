import { useMemo } from "react";
import {
  buildWeeklyData, buildPeakHours, buildHeatmapData,
  generateInsights, calcHealthScore, generateWeeklySummary,
} from "../utils/analytics.js";
import { toDateStr, todayStr } from "../utils/helpers.js";

export function useAnalytics({ sessionLog, subjects, streak, distractionLog = [] }) {
  const weeklyData = useMemo(() => buildWeeklyData(sessionLog), [sessionLog]);
  const peakHours  = useMemo(() => buildPeakHours(sessionLog),  [sessionLog]);
  const heatmap    = useMemo(() => buildHeatmapData(sessionLog), [sessionLog]);

  const totalSecs     = useMemo(() => sessionLog.reduce((a, e) => a + e.secs, 0), [sessionLog]);
  const totalSessions = useMemo(() => sessionLog.length, [sessionLog]);

  const todayStudiedHrs = useMemo(() => {
    const today = todayStr();
    return sessionLog.filter((e) => e.date === today).reduce((a, e) => a + e.secs, 0) / 3600;
  }, [sessionLog]);

  const weeklyStudiedHrs = useMemo(() => weeklyData.reduce((a, d) => a + d.hours, 0), [weeklyData]);

  const insights = useMemo(
    () => generateInsights({ peakHours, weeklyData, sessionLog, streak, distractionLog }),
    [peakHours, weeklyData, sessionLog, streak, distractionLog]
  );

  const weeklySummary = useMemo(
    () => generateWeeklySummary({ weeklyData, sessionLog, subjects, streak, distractionLog }),
    [weeklyData, sessionLog, subjects, streak, distractionLog]
  );

  const todayDistractions = useMemo(() => {
    const today = todayStr();
    return distractionLog.filter((d) => {
      const ds = toDateStr(new Date(d.ts));
      return ds === today;
    });
  }, [distractionLog]);

  // Measured by the camera tracker during a round; the last two weeks count
  const [avgPosture, avgFocus] = useMemo(() => ["avgPosture", "avgFocus"].map((k) => {
    const got = sessionLog.filter((e) => Number.isFinite(e[k]) && Date.now() - e.ts < 14 * 864e5);
    return got.length ? Math.round(got.reduce((a, e) => a + e[k], 0) / got.length) : null;
  }), [sessionLog]);

  const healthScore = useMemo(() => calcHealthScore({
    avgPosture,
    avgFocus,
    streak,
    distractionsToday: todayDistractions.length,
  }), [avgPosture, avgFocus, streak, todayDistractions]);

  return {
    weeklyData, peakHours, heatmap,
    totalSecs, totalSessions,
    todayStudiedHrs, weeklyStudiedHrs,
    insights, weeklySummary,
    todayDistractions, healthScore, avgPosture,
  };
}
