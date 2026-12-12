type PerformanceMetricValue = string | number | boolean

export function performanceMetricsEnabled(): boolean {
  return typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).has('calicoPerf')
}

export function logPerformanceMetric(
  name: string,
  values: Record<string, PerformanceMetricValue>
): void {
  if (!performanceMetricsEnabled()) return

  console.info(`[CalicoChess performance] ${name}`, values)
}
