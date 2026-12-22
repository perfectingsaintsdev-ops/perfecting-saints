import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../core/auth.service';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'app-change-password',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="page" style="display:grid;place-items:center;padding:24px">
      <div class="card col" style="width:min(100%,420px);gap:14px">
        <h1 class="h3">Set your own password</h1>
        <p class="sm muted">At least 8 characters with a letter and a number.</p>
        <div class="field"><label class="lbl" for="cp-current">Temporary or current password</label><input class="in" id="cp-current" type="password" [(ngModel)]="current" name="current" autocomplete="current-password"></div>
        <div class="field"><label class="lbl" for="cp-next">New password</label><input class="in" id="cp-next" type="password" [(ngModel)]="next" name="next" autocomplete="new-password"></div>
        <div class="field"><label class="lbl" for="cp-again">New password again</label><input class="in" id="cp-again" type="password" [(ngModel)]="again" name="again" autocomplete="new-password" (keyup.enter)="submit()"></div>
        <button class="btn btn-ink btn-block" type="button" (click)="submit()" [disabled]="busy()">{{ busy() ? 'Saving...' : 'Save password' }}</button>
        <button class="btn btn-ghost btn-block" type="button" (click)="auth.logout()">Log out</button>
      </div>
    </div>`,
})
export class ChangePasswordPage {
  readonly auth = inject(AuthService);
  private router = inject(Router);
  private toast = inject(ToastService);
  current = '';
  next = '';
  again = '';
  readonly busy = signal(false);
  async submit() {
    if (this.next !== this.again) { this.toast.bad('The new passwords do not match'); return; }
    this.busy.set(true);
    try {
      await this.auth.changePassword(this.current, this.next);
      this.toast.ok('Password saved');
      await this.router.navigateByUrl('/');
    } catch (err) {
      const e = err as Error & { fields?: Record<string, string> };
      this.toast.bad(e.fields ? Object.values(e.fields)[0] : e.message || 'Could not save');
    } finally { this.busy.set(false); }
  }
}
