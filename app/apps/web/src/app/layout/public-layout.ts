import { Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { IconComponent, MarkComponent } from '../core/icons';
import { AuthService } from '../core/auth.service';
import { ToastService } from '../core/toast.service';
import { ApiService } from '../core/api.service';
import { TranslatePipe } from '../core/i18n.service';

const TABS = [
  ['/app/member-home', 'home', 'Home'],
  ['/app/my-events', 'cal', 'Events'],
  ['/app/plan', 'book', 'Word'],
  ['/app/community', 'users', 'Community'],
  ['/app/profile', 'user', 'Me'],
];

const NAV = [
  ['/about', 'About'], ['/ministries', 'Ministries'], ['/events', 'Events'], ['/sermons', 'Sermons'],
  ['/groups', 'Groups'], ['/prayer', 'Prayer'], ['/contact', 'Contact'],
];

@Component({
  selector: 'app-public-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MarkComponent, IconComponent, TranslatePipe],
  template: `
    <div class="page" [class.bible]="isBible()" [class.has-tabs]="auth.isLoggedIn()">
      @if (!api.online()) { <div class="offline-bar" role="status">You are offline. Some pages may not load.</div> }
      <header class="hdr">
        <div class="hdr-in">
          <a class="brand" routerLink="/"><app-mark [size]="30"></app-mark>Perfecting Centre Church</a>
          <nav class="nav" aria-label="Main">
            @for (n of nav; track n[0]) { <a [routerLink]="n[0]" routerLinkActive="on">{{ n[1] | t }}</a> }
            @for (n of myNav(); track n[0]) { <a [routerLink]="n[0]" routerLinkActive="on">{{ n[1] }}</a> }
          </nav>
          <div class="row-s">
            @if (auth.isLoggedIn()) {
              <button class="btn btn-ghost-w btn-sm" type="button" (click)="auth.logout()">Log out</button>
            } @else {
              <a class="btn btn-ghost-w btn-sm" routerLink="/app/member-login">{{ 'nav.login' | t }}</a>
            }
            <a class="btn btn-flame btn-sm" routerLink="/new-here">{{ 'nav.imNew' | t }}</a>
          </div>
        </div>
      </header>
      <main id="main"><router-outlet/></main>
      <footer class="ftr">
        <div class="wrap col" style="gap:32px">
          <div class="g4">
            <div class="col-s">
              <a class="brand" routerLink="/"><app-mark [size]="26"></app-mark>Perfecting Centre Church</a>
              <p class="sm" style="margin-top:8px">A family of believers in Johannesburg, growing in the love of God and serving our city.</p>
            </div>
            <div class="col-s">
              <h4>Visit</h4>
              <a routerLink="/about">About us</a><a routerLink="/leadership">Leadership</a><a routerLink="/ministries">Ministries</a><a routerLink="/new-here">I'm new</a>
            </div>
            <div class="col-s">
              <h4>Grow</h4>
              <a routerLink="/sermons">Sermons</a><a routerLink="/groups">Groups</a><a routerLink="/bible">Bible</a><a routerLink="/devotional">Devotional</a><a routerLink="/kids">Kids church</a>
            </div>
            <div class="col-s">
              <h4>Connect</h4>
              <a routerLink="/events">Events</a><a routerLink="/prayer">Prayer</a><a routerLink="/testimonies">Testimonies</a><a routerLink="/volunteer">Serve with us</a><a routerLink="/contact">Contact</a>
            </div>
          </div>
          <hr class="hr" style="opacity:.2">
          <div class="row sm" style="justify-content:space-between">
            <span>&copy; {{ year }} Perfecting Centre Church</span>
            <span class="row-s">
              <a routerLink="/privacy">Privacy and POPIA</a><a routerLink="/terms">Terms and accessibility</a><a routerLink="/gallery">Gallery</a><a routerLink="/requests">Life events</a><a routerLink="/counselling">Counselling</a><a routerLink="/give">Give</a><a routerLink="/news">Announcements</a><a routerLink="/live">Live</a><a routerLink="/search">Search</a>
            </span>
          </div>
        </div>
      </footer>
      @if (auth.isLoggedIn()) {
        <nav class="tabs app-tabs" aria-label="App">
          @for (t of tabs; track t[0]) {
            <a class="tab" [routerLink]="t[0]" routerLinkActive="on"><app-icon [name]="t[1]" [size]="24"></app-icon><span>{{ t[2] }}</span></a>
          }
        </nav>
      }
    </div>`,
})
export class PublicLayout {
  readonly auth = inject(AuthService);
  readonly api = inject(ApiService);
  readonly nav = NAV;
  readonly tabs = TABS;
  /** Restricted pages the signed-in user can open. The route guards and API still enforce access. */
  readonly myNav = computed(() => {
    const user = this.auth.user();
    if (!user) return [];
    const links = [['/app/member-home', 'Members area'], ['/app/prayer-wall', 'Prayer wall'], ['/app/profile', 'My profile']];
    if (this.auth.isStaff()) links.push(['/admin/admin-dash', 'Dashboard'], ['/admin/members', 'Manage members']);
    if (['pastor', 'admin', 'treasurer'].includes(user.role)) links.push(['/admin/finance', 'Finance']);
    return links;
  });
  readonly year = new Date().getFullYear();
  private router = inject(Router);
  private url = signal(this.router.url);
  /** /bible fills the viewport (no footer) so the reader gets 100% of the space below the nav. */
  readonly isBible = computed(() => ['/bible', '/app/bible', '/app/bible-reader'].includes(this.url().split('?')[0]));
  constructor() {
    this.router.events.subscribe((e) => { if (e instanceof NavigationEnd) this.url.set(e.urlAfterRedirects); });
  }
}
