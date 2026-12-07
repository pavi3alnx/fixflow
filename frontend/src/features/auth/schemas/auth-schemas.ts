import { z } from 'zod';
import { config } from '../../../lib/config';
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(255)
  .email('Enter a valid email address.');
const password = z
  .string()
  .min(12, 'Use at least 12 characters.')
  .max(72, 'Use at most 72 characters.')
  .refine(
    (value) => new TextEncoder().encode(value).length <= 72,
    'Password must not exceed 72 UTF-8 bytes.',
  );
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password.').max(72),
});
export const registrationSchema = z
  .object({
    fullName: z.string().trim().min(1, 'Enter your full name.').max(150),
    email: emailSchema.refine(
      (email) =>
        !config.universityDomains.length ||
        config.universityDomains.includes(email.split('@')[1]),
      'Use an approved university email domain.',
    ),
    studentStaffId: z
      .string()
      .trim()
      .min(1, 'Enter your student or staff ID.')
      .max(50),
    department: z.string().trim().min(1, 'Enter your department.').max(100),
    password,
    confirmPassword: z.string().min(1, 'Confirm your password.'),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords must match.',
  });
export const verificationSchema = z.object({
  email: emailSchema,
  otp: z.string().regex(/^[0-9]{6}$/, 'Enter the six-digit verification code.'),
});
export type LoginValues = z.infer<typeof loginSchema>;
export type RegistrationValues = z.infer<typeof registrationSchema>;
export type VerificationValues = z.infer<typeof verificationSchema>;
