export type UserRole = 'Admin' | 'SystemAdmin' | 'Manager' | 'Supervisor' | 'Inspector' | 'Technician' | 'MaintenanceTechnician' | 'Analyst';
export interface AuthUser { readonly id: string; readonly email: string; readonly fullName: string; readonly role: UserRole; readonly mustChangePassword: boolean }
export interface AuthTokens { readonly accessToken: string; readonly refreshToken: string }
export interface AuthSession { readonly user: AuthUser; readonly tokens: AuthTokens }
export type LogoutReason = 'manual' | 'expired' | 'account_status';
/** Thời hạn OTP và thiết bị tin cậy do BE trả về; thiếu field nào thì để `undefined`, FE không tự bịa. */
export interface OtpTiming { readonly otpExpiresInSeconds?: number; readonly resendCooldownSeconds?: number; readonly deviceTrustDays?: number }
export type LoginResult = ({ readonly otpRequired: true; readonly email: string } & OtpTiming) | { readonly otpRequired: false; readonly session: AuthSession };
export interface OtpResult { readonly verificationToken?: string; readonly authenticated: boolean }
