export type AnalystActionType =
  | 'explain-decision'
  | 'analyze-congestion'
  | 'compare-controllers'
  | 'generate-report'
  | 'ask';

export interface AnalystHealthStatus {
  status: string;
  geminiConfigured: boolean;
  model: string;
}

export interface AnalystResponse {
  analysis: string;
  model: string;
  actionType: AnalystActionType;
  generatedAt: string;
}

export async function fetchAnalystHealth(): Promise<AnalystHealthStatus> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch('/api/health', { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Health check failed (${res.status})`);
    }
    return (await res.json()) as AnalystHealthStatus;
  } finally {
    clearTimeout(timeout);
  }
}

export async function requestTrafficAnalysis(payload: {
  actionType: AnalystActionType;
  context: Record<string, unknown>;
  question?: string;
}): Promise<AnalystResponse> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60000);
  try {
    const res = await fetch('/api/analyze-traffic', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const data = (await res.json().catch(() => ({}))) as {
      analysis?: string;
      model?: string;
      actionType?: AnalystActionType;
      generatedAt?: string;
      error?: string;
    };

    if (!res.ok) {
      throw new Error(
        data.error ||
          `AI analysis request failed (${res.status}). Core simulation features remain available.`
      );
    }

    if (!data.analysis) {
      throw new Error('The AI service returned an empty analysis.');
    }

    return {
      analysis: data.analysis,
      model: data.model ?? 'gemini',
      actionType: data.actionType ?? payload.actionType,
      generatedAt: data.generatedAt ?? new Date().toISOString(),
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('AI analysis request timed out. Please try again.');
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}
