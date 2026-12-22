import { z } from 'zod';

export const createMonitorSchema = z.object({
  name: z.string().trim().min(1, 'Monitor name is required').max(80, 'Monitor name must be at most 80 characters'),
  url: z
    .string()
    .trim()
    .url('Enter a valid URL')
    .refine((value) => value.startsWith('http://') || value.startsWith('https://'), {
      message: 'URL must start with http:// or https://',
    }),
});

export const generateTasksSchema = z.object({
  prompt: z.string().trim().min(3, 'Prompt must be at least 3 characters').max(500, 'Prompt must be at most 500 characters'),
});
