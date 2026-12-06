import { z } from 'zod';
import { api, publicApi } from '../../../services/api-client';
import type {
  LoginInput,
  RegistrationInput,
  VerificationInput,
  Message,
  TokenResponse,
} from '../types';
const userSchema = z.object({
  id: z.number().int().positive(),
  fullName: z.string(),
  email: z.string(),
  department: z.string(),
  role: z.enum(['REPORTER', 'TECHNICIAN', 'ADMIN']),
});
const tokenSchema = z.object({
  accessToken: z.string().min(1),
  tokenType: z.literal('Bearer'),
  expiresIn: z.number().positive().max(3600),
  user: userSchema,
});
export const authApi = {
  async login(input: LoginInput): Promise<TokenResponse> {
    return tokenSchema.parse(
      (await publicApi.post('/api/auth/login', input)).data,
    );
  },
  async register(input: RegistrationInput): Promise<Message> {
    return (await publicApi.post<Message>('/api/auth/register', input)).data;
  },
  async verify(input: VerificationInput): Promise<Message> {
    return (await publicApi.post<Message>('/api/auth/verify-email', input))
      .data;
  },
  async resend(email: string): Promise<Message> {
    return (await publicApi.post<Message>('/api/auth/resend-otp', { email }))
      .data;
  },
  async me(signal?: AbortSignal) {
    return userSchema.parse((await api.get('/api/auth/me', { signal })).data);
  },
};
