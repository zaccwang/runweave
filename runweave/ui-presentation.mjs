// UI-only presentation helpers. Do not rank, filter or mutate routes here.
const km = m => (m / 1000).toFixed(2) + ' km';
const metres = m => Math.round(m) + ' m';
export function describeMode(mode, workCount) {
  const scope = workCount ? 'work-phase' : 'whole-route';
  if (mode === 'easy') return 'Easy ranking balances estimated ascent per km, mapped signals, distance error and repeated edges; fewer focus signals break ties.';
  if (mode === 'hill') return 'Hill ranking favors ' + scope + ' ascent per km while penalizing mapped signals, distance error and repeated edges; fewer total mapped signals break ties.';
  const gap = workCount > 1 ? 'the sum of longest work-phase gaps' : 'longer gaps between mapped signals';
  return 'Tempo ranking prioritizes fewer ' + scope + ' mapped signals, then ' + gap + ' (100 m bands), total mapped signals, and distance/repeat/terrain trade-offs. Gaps are based on mapped signals, not guaranteed uninterrupted running.';
}
export function routePresentation(route, mode, headwind = null) {
  const workCount = route.phases.filter(p => p.kind === 'work').length;
  const gap = workCount > 1 ? 'Work gaps (sum)' : workCount ? 'Longest work gap' : 'Longest route gap';
  const focusLabel = workCount ? 'Work-phase signals' : 'Mapped signals';
  const primary = mode === 'hill'
    ? {value: metres(route.focusGain), label: workCount ? 'Work-phase ascent' : 'Estimated ascent'}
    : mode === 'easy'
      ? {value: String(route.signals), label:'Mapped signals'}
      : {value: String(route.focusSignals), label:focusLabel};
  const metrics = [
    ['Distance', km(route.length)],
    ['Moving time', route.estimatedMinutes.toFixed(1) + ' min'],
    ...(mode === 'hill' && !workCount ? [] : [['Estimated ascent', metres(route.gain)]]),
    ...(mode === 'hill' ? [[focusLabel, String(route.focusSignals)]] : []),
    ...(mode !== 'easy' && workCount ? [['All mapped signals', String(route.signals)]] : []),
    [gap, km(route.focusLongest)],
    ['Repeated edges', (route.repeat * 100).toFixed(1) + '%']
  ];
  if (Number.isFinite(headwind)) metrics.push([workCount ? 'Work headwind estimate' : 'Route headwind estimate', headwind.toFixed(1) + ' km/h']);
  return {primary, metrics, workCount};
}
