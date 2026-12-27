/**
 * Vercel Serverless API Route: GET /api/health
 *
 * Mirrors the Express /api/health endpoint so the AI Traffic Analyst page
 * can report Gemini availability cleanly on Vercel deployments.
 */

const DEFAULT_MODEL = process.env.GEMINI_MODEL?.trim() || 'gemini-helium';

interface VercelReq {
  method?: string;
}

interface VercelRes {
  status(code: number): VercelRes;
  json(data: unknown): void;
}

export default function handler(req: VercelReq, res: VercelRes): void {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const key = process.env.GEMINI_API_KEY?.trim();
  res.status(200).json({
    status: 'ok',
    geminiConfigured: Boolean(key && key !== 'MY_GEMINI_API_KEY'),
    model: DEFAULT_MODEL,
  });
}
