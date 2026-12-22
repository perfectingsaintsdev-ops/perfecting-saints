import { Component, computed, inject, signal } from '@angular/core';
import { RouterOutlet, NavigationEnd, Router } from '@angular/router';

/** Member page container. The site header and bottom nav come from PublicLayout. */
@Component({
  selector: 'app-member-shell',
  standalone: true,
  imports: [RouterOutlet],
  template: `
    <div class="m-shell">
      <div class="phone">
        <div class="ph-body" [class.plain]="isBible()">
          <router-outlet/>
        </div>
      </div>
    </div>`,
  styles: [':host{display:block}'],
})
export class MemberShell {
  private router = inject(Router);
  private url = signal(this.router.url);
  readonly isBible = computed(() => { const u = this.url().split('?')[0]; return u === '/app/bible-reader' || u === '/app/bible'; });
  constructor() {
    this.router.events.subscribe((e) => { if (e instanceof NavigationEnd) this.url.set(e.urlAfterRedirects); });
  }
}
