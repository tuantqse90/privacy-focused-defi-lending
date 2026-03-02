import { onCLS, onFCP, onLCP, onINP, onTTFB, type Metric } from 'web-vitals';

function reportMetric(metric: Metric): void {
  if (import.meta.env.DEV) {
    console.log(`[Web Vitals] ${metric.name}: ${metric.value.toFixed(1)} (${metric.rating})`);
  }

  // Send to analytics endpoint if configured
  const endpoint = import.meta.env.VITE_VITALS_ENDPOINT as string | undefined;
  if (endpoint) {
    const body = JSON.stringify({
      name: metric.name,
      value: metric.value,
      rating: metric.rating,
      delta: metric.delta,
      id: metric.id,
      navigationType: metric.navigationType,
    });
    // Use sendBeacon with Blob for correct Content-Type
    if (navigator.sendBeacon) {
      const blob = new Blob([body], { type: 'application/json' });
      navigator.sendBeacon(endpoint, blob);
    } else {
      fetch(endpoint, {
        body,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
      }).catch(() => {});
    }
  }
}

export function initWebVitals(): void {
  onCLS(reportMetric);
  onFCP(reportMetric);
  onLCP(reportMetric);
  onINP(reportMetric);
  onTTFB(reportMetric);
}
