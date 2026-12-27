import type { PairedComparisonResult } from '../types/index';

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadJsonFile(filename: string, data: unknown): void {
  downloadTextFile(filename, JSON.stringify(data, null, 2), 'application/json;charset=utf-8');
}

function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function experimentToCsv(exp: PairedComparisonResult): string {
  const headers = [
    'Experiment',
    'Scenario',
    'Seed',
    'Duration (s)',
    'Fixed Avg Wait (s)',
    'AI Avg Wait (s)',
    'Improvement (%)',
    'Fixed Passed',
    'AI Passed',
    'Fixed Remaining',
    'AI Remaining',
    'Fixed Avg Queue',
    'AI Avg Queue',
    'Fixed Max Queue',
    'AI Max Queue',
    'Fixed Max Wait (s)',
    'AI Max Wait (s)',
    'Fixed Throughput (veh/min)',
    'AI Throughput (veh/min)',
    'Fixed Switches',
    'AI Switches',
    'Fixed Reward',
    'AI Reward',
  ];

  const rows = exp.episodes.map((ep) => [
    exp.name,
    exp.scenario.name,
    ep.seed,
    exp.duration,
    ep.fixed.avgWaitingTime.toFixed(3),
    ep.ai.avgWaitingTime.toFixed(3),
    ep.improvementPct !== null ? ep.improvementPct.toFixed(2) : 'N/A',
    ep.fixed.vehiclesPassed,
    ep.ai.vehiclesPassed,
    ep.fixed.vehiclesRemaining,
    ep.ai.vehiclesRemaining,
    ep.fixed.avgQueueLength.toFixed(3),
    ep.ai.avgQueueLength.toFixed(3),
    ep.fixed.maxQueueLength,
    ep.ai.maxQueueLength,
    ep.fixed.maxWaitingTime.toFixed(2),
    ep.ai.maxWaitingTime.toFixed(2),
    ep.fixed.throughputPerMin.toFixed(2),
    ep.ai.throughputPerMin.toFixed(2),
    ep.fixed.signalSwitches,
    ep.ai.signalSwitches,
    ep.fixed.cumulativeReward.toFixed(1),
    ep.ai.cumulativeReward.toFixed(1),
  ]);

  return [
    headers.map(csvCell).join(','),
    ...rows.map((r) => r.map(csvCell).join(',')),
  ].join('\n');
}
