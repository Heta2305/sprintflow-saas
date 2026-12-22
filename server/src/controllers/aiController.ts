import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import type { TaskPriority } from '../models/Task.js';
import { generateTasksSchema } from '../validators/phase3Schemas.js';

const generatedTasksSchema = z
  .array(
    z.object({
      title: z.string().trim().min(1).max(160),
      priority: z.enum(['low', 'medium', 'high', 'urgent']),
    })
  )
  .min(1)
  .max(5);

type GeneratedTask = z.infer<typeof generatedTasksSchema>[number];

const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent';

function buildFallbackTasks(prompt: string): GeneratedTask[] {
  const clean = prompt.replace(/\s+/g, ' ').trim();
  const shortTopic = clean.length > 90 ? `${clean.slice(0, 87)}...` : clean;
  const lower = clean.toLowerCase();
  const isBugOrOutage = /\b(bug|fix|error|crash|down|broken|fail|issue|timeout)\b/.test(lower);
  const primaryPriority: TaskPriority = isBugOrOutage ? 'urgent' : 'high';

  return isBugOrOutage
    ? [
      { title: `Reproduce and isolate root cause: ${shortTopic}`, priority: primaryPriority },
      { title: `Implement fix and guardrails for: ${shortTopic}`, priority: 'high' },
      { title: `Add regression tests and verify resolution: ${shortTopic}`, priority: 'medium' },
    ]
    : [
      { title: `Design API and data contract for: ${shortTopic}`, priority: primaryPriority },
      { title: `Implement core logic and UI for: ${shortTopic}`, priority: 'medium' },
      { title: `Write tests and edge-case validation for: ${shortTopic}`, priority: 'low' },
    ];
}

async function requestGeminiTasks(prompt: string, apiKey: string): Promise<GeneratedTask[] | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);

  try {
    const response = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: [
                  'Break the following software feature or bug description into 3 to 5 actionable engineering tasks.',
                  'Return ONLY a JSON array of objects with exact keys "title" (concise string under 120 chars) and "priority" ("low" | "medium" | "high" | "urgent").',
                  `Description: ${prompt}`,
                ].join('\n'),
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.3,
        },
      }),
    });

    if (!response.ok) {
      console.error('Gemini HTTP error:', response.status, await response.text());
      return null;
    }

    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return null;

    const jsonText = rawText.replace(/^```json\s*|\s*```$/g, '').trim();
    const parsed = generatedTasksSchema.safeParse(JSON.parse(jsonText));
    return parsed.success ? parsed.data : null;
  } catch (err) {
    console.error('Gemini request failed:', err);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function generateTasks(req: Request, res: Response, next: NextFunction): Promise<void> {
  // Explicitly scope request to validated tenant context
  void req.tenant!.tenantId;

  const parsed = generateTasksSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Validation failed', errors: parsed.error.flatten().fieldErrors });
    return;
  }

  try {

    if (env.GEMINI_API_KEY) {
      const geminiTasks = await requestGeminiTasks(parsed.data.prompt, env.GEMINI_API_KEY);
      if (geminiTasks) {
        res.json({ tasks: geminiTasks, source: 'gemini' });
        return;
      }
    }

    res.json({ tasks: buildFallbackTasks(parsed.data.prompt), source: 'fallback' });
  } catch (err) {
    next(err);
  }
}
