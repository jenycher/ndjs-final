import { User } from './schemas/user.schema';

export interface UserResponse {
  id: string;
  email: string;
  name: string;
  contactPhone?: string;
  role?: string;
}

// Убираем passwordHash и приводим _id к строке: пароль никогда не покидает сервер
export function toUserResponse(
  user: User,
  withRole = false,
): UserResponse {
  return {
    id: String(user._id),
    email: user.email,
    name: user.name,
    contactPhone: user.contactPhone,
    ...(withRole ? { role: user.role } : {}),
  };
}
