import { z } from 'zod';
import { priorities } from '../types';
export const requestSchema = z.object({
  title: z.string().trim().min(1, 'Enter an issue title.').max(200),
  description: z.string().trim().min(1, 'Describe the issue.').max(10000),
  buildingId: z.number().int().positive('Select a building.'),
  roomId: z.number().int().positive().nullable(),
  categoryId: z.number().int().positive('Select a category.'),
  suggestedPriority: z.enum(priorities),
});
