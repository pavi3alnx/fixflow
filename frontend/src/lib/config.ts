const cooldown = Number(import.meta.env.VITE_OTP_RESEND_COOLDOWN_SECONDS ?? 60);
export const config = {
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8081',
  universityDomains: String(import.meta.env.VITE_UNIVERSITY_EMAIL_DOMAINS ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean),
  resendCooldown:
    Number.isFinite(cooldown) && cooldown > 0 && cooldown <= 1800
      ? cooldown
      : 60,
};
