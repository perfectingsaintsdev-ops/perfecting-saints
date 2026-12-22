import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ApiService } from './api.service';
import { I18nService } from './i18n.service';

export interface User {
  id: string; name: string; cell: string; email?: string; role: string; status: string; mustChangePassword?: boolean;
  suburb?: string; ministries?: string[]; language?: string; theme?: string;
  consent?: { directory?: boolean; photos?: boolean };
  notifyPrefs?: Record<string, boolean>;
  twoFA?: { enabled: boolean };
  lastLoginAt?: string;
  dob?: string;
  memberSince?: string;
}

export const STAFF_ROLES = ['pastor', 'admin', 'secretary', 'treasurer', 'leader', 'media'];
const ROLE_HOME: Record<string, string> = {
  pastor: '/admin/admin-dash', admin: '/admin/admin-dash', secretary: '/admin/admin-dash', treasurer: '/admin/admin-dash',
  leader: '/admin/admin-dash', media: '/admin/admin-dash', member: '/app/member-home', visitor: '/app/member-home',
};

@Injectable({ providedIn: 'root' })
export class AuthService {
  private api = inject(ApiService);
  private router = inject(Router);
  private i18n = inject(I18nService);
  readonly user = signal<User | null>(null);
  readonly ready = signal(false);
  readonly isLoggedIn = computed(() => !!this.user());
  readonly isStaff = computed(() => STAFF_ROLES.includes(this.user()?.role ?? ''));

  constructor() {
    void this.loadSession();
  }

  async loadSession() {
    if (!this.api.getToken()) {
      const ok = await this.api.refresh();
      if (!ok) { this.ready.set(true); return; }
    }
    try {
      const { user } = await this.api.get<{ user: User }>('/me');
      this.user.set(user);
      this.applyTheme(user.theme);
      void this.i18n.set(user.language);
    } catch {
      this.api.setToken(null);
      this.user.set(null);
    } finally {
      this.ready.set(true);
    }
  }

  async login(login: string, password: string): Promise<User> {
    const res = await this.api.post<{ user: User; accessToken: string }>('/auth/login', { login, password });
    this.api.setToken(res.accessToken);
    this.user.set(res.user);
    this.applyTheme(res.user.theme);
    void this.i18n.set(res.user.language);
    return res.user;
  }

  async register(d: { name: string; cell: string; email?: string; suburb?: string; password: string; consent: boolean }): Promise<User> {
    const res = await this.api.post<{ user: User; accessToken: string }>('/auth/register', d);
    this.api.setToken(res.accessToken);
    this.user.set(res.user);
    void this.i18n.set(res.user.language);
    return res.user;
  }

  async changePassword(current: string, next: string) {
    const res = await this.api.post<{ user: User; accessToken: string }>('/me/password', { current, next });
    this.api.setToken(res.accessToken);
    this.user.set(res.user);
  }

  async logout() {
    try { await this.api.post('/auth/logout'); } catch { /* ignore */ }
    this.api.setToken(null);
    this.user.set(null);
    void this.router.navigateByUrl('/');
  }

  async patchMe(patch: Record<string, unknown>) {
    const { user } = await this.api.patch<{ user: User }>('/me', patch);
    this.user.set(user);
    if (typeof patch['theme'] === 'string') this.applyTheme(user.theme);
    return user;
  }

  applyTheme(theme?: string | null) {
    if (typeof document === 'undefined') return;
    const dark = theme === 'dark';
    document.documentElement.classList.toggle('dark', dark);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0B0C22' : '#14163A');
  }

  homeFor(user: User | null = this.user()): string {
    if (!user) return '/';
    return ROLE_HOME[user.role] ?? (STAFF_ROLES.includes(user.role) ? '/admin/admin-dash' : '/app/member-home');
  }
}
