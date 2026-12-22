import { z } from 'zod';

export const TASK_STATUSES = ['backlog', 'in_progress', 'in_review', 'done'] as const;
export const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;

export const createProjectSchema = z.object({
  name: z.string().trim().min(1, 'Project name is required').max(80),
  description: z.string().trim().max(300).optional().default(''),
});

export const taskQuerySchema = z.object({
  status: z.enum(TASK_STATUSES).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
});

export const createTaskSchema = z.object({
  title: z.string().trim().min(1, 'Task title is required').max(160),
  status: z.enum(TASK_STATUSES).optional().default('backlog'),
  priority: z.enum(TASK_PRIORITIES).optional().default('medium'),
});

export const updateTaskSchema = z
  .object({
    title: z.string().trim().min(1, 'Task title cannot be empty').max(160).optional(),
    status: z.enum(TASK_STATUSES).optional(),
    priority: z.enum(TASK_PRIORITIES).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field (title, status, priority) must be provided',
  });
