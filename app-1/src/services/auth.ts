import { http } from '@/services/http-client';

export interface AuthUser {
  id: number;
  username: string;
  email: string | null;
  name: string;
  role: string | null;
  employee_id: number | null;
}

interface LoginResponse {
  token: string;
  user: AuthUser;
}

interface MeResponse {
  user: AuthUser;
}

const TOKEN_KEY = 'auth_token';
const USER_KEY = 'auth_user';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearAuth(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem('app_role');
}

export async function login(username: string, password: string): Promise<{ token: string; user: AuthUser }> {
  const res = await http.post<LoginResponse>('/auth/login', { username, password });
  localStorage.setItem(TOKEN_KEY, res.token);
  localStorage.setItem(USER_KEY, JSON.stringify(res.user));
  if (res.user.role) {
    localStorage.setItem('app_role', res.user.role);
  }
  return res;
}

export async function fetchMe(): Promise<AuthUser> {
  const res = await http.get<MeResponse>('/auth/me');
  localStorage.setItem(USER_KEY, JSON.stringify(res.user));
  if (res.user.role) {
    localStorage.setItem('app_role', res.user.role);
  }
  return res.user;
}

export async function changePassword(oldPassword: string, newPassword: string): Promise<void> {
  await http.post('/auth/change-password', { old_password: oldPassword, new_password: newPassword });
}

// ── Users CRUD (admin) ──

export interface SystemUser {
  id: number;
  username: string;
  email: string | null;
  name: string;
  role: string | null;
  employee_id: number | null;
  phone: string | null;
  created_at: number;
}

export async function getUsers(): Promise<SystemUser[]> {
  return http.get<SystemUser[]>('/user');
}

export async function createUser(data: {
  username: string;
  password: string;
  email?: string;
  name: string;
  role: string;
  phone?: string | null;
}): Promise<SystemUser> {
  return http.post<SystemUser>('/user', data);
}

export async function updateUser(id: number, data: Partial<{
  username: string;
  password: string;
  email: string;
  name: string;
  role: string;
  phone: string | null;
}>): Promise<SystemUser> {
  return http.put<SystemUser>(`/user/${id}`, data);
}

export async function deleteUser(id: number): Promise<void> {
  await http.delete(`/user/${id}`);
}
