export type Role = 'REPORTER' | 'TECHNICIAN' | 'ADMIN';
export interface AuthUser {
  id: number;
  fullName: string;
  email: string;
  department: string;
  role: Role;
}
export interface LoginInput {
  email: string;
  password: string;
}
export interface RegistrationInput extends LoginInput {
  fullName: string;
  studentStaffId: string;
  department: string;
}
export interface VerificationInput {
  email: string;
  otp: string;
}
export interface Message {
  message: string;
}
export interface TokenResponse {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  user: AuthUser;
}
