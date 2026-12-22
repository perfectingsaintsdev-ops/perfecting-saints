import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet, NavigationEnd, Router } from '@angular/router';
import { IconComponent, MarkComponent } from '../core/icons';
import { AuthService } from '../core/auth.service';
import { ApiService } from '../core/api.service';

export const ADMIN_NAV: { group: string; items: [string, string, string][] }[] = [
  { group: '', items: [['grid', 'Dashboard', '/admin/admin-dash']] },
  { group: 'People', items: [
    ['users', 'Members', '/admin/members'], ['user', 'Visitors', '/admin/visitors'], ['heart', 'Prayer requests', '/admin/prayer-mod'],
    ['users', 'Groups', '/admin/admin-groups'], ['heart', 'Care requests', '/admin/care-requests'], ['star', 'Volunteers', '/admin/volunteers'], ['star', 'Birthdays', '/admin/birthdays'],
  ]},
  { group: 'Services', items: [
    ['qr', 'Attendance', '/admin/attendance'], ['users', 'Kids check-in', '/admin/kids-station'], ['list', 'Rosters', '/admin/rosters'],
  ]},
  { group: 'Content', items: [
    ['cal', 'Events', '/admin/admin-events'], ['play', 'Sermons', '/admin/admin-sermons'], ['mega', 'Announcements', '/admin/announce'],
    ['mail', 'Messages', '/admin/compose'], ['mail', 'Inbox', '/admin/inbox'], ['star', 'Testimonies', '/admin/testimony-mod'],
    ['image', 'Media library', '/admin/media'], ['edit', 'Pages', '/admin/content'],
  ]},
  { group: 'Church', items: [
    ['cash', 'Finance records', '/admin/finance'], ['chart', 'Reports', '/admin/reports'], ['shield', 'Users and roles', '/admin/roles'],
    ['lock', 'Data requests', '/admin/data-requests'], ['list', 'Audit log', '/admin/audit-log'], ['file', 'Backups', '/admin/backups'], ['sliders', 'Settings', '/admin/settings'],
  ]},
];

@Component({
  selector: 'app-admin-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconComponent, MarkComponent],
  template: `
    <div class="adm">
      <aside class="adm-side" aria-label="Admin menu">
        <a class="brand" routerLink="/" style="padding:4px 12px 16px;font-size:18px"><app-mark [size]="26"></app-mark>Perfecting Centre Church</a>
        @for (g of nav; track g.group) {
          @if (g.group) { <div class="sgrp">{{ g.group }}</div> }
          @for (i of g.items; track i[2]) {
            <a class="si" [routerLink]="i[2]" routerLinkActive="on"><app-icon [name]="i[0]" [size]="18"></app-icon>{{ i[1] }}</a>
          }
        }
        <div class="sp"></div>
        <div class="row-s" style="padding:12px;gap:10px;border-top:1px solid rgba(255,255,255,.15)">
          <div class="av" style="background:#2C3190;color:#fff">{{ initials() }}</div>
          <div class="sp" style="min-width:0">
            <div style="color:#fff;font-weight:700;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{{ auth.user()?.name }}</div>
            <div class="xs" style="color:#C9CBE8">{{ auth.user()?.role }}</div>
            <div class="row-s" style="margin-top:6px">
              <a class="xs" routerLink="/admin/my-account" style="color:#C9CBE8">My account</a>
              <a class="xs" href="#" (click)="$event.preventDefault(); auth.logout()" style="color:#C9CBE8">Sign out</a>
            </div>
          </div>
        </div>
      </aside>
      <main class="adm-main">
        @if (!api.online()) { <div class="offline-bar" role="status">You are offline. Actions may fail until you reconnect.</div> }
        <router-outlet/>
      </main>
    </div>`,
})
export class AdminShell {
  readonly auth = inject(AuthService);
  readonly api = inject(ApiService);
  readonly nav = ADMIN_NAV;
  private router = inject(Router);
  readonly url = signal(this.router.url);
  initials = () => (this.auth.user()?.name ?? '?').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  constructor() {
    this.router.events.subscribe((e) => { if (e instanceof NavigationEnd) this.url.set(e.urlAfterRedirects); });
  }
}
