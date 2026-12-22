import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ApiService, isApiError } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { IconComponent, MarkComponent } from '../core/icons';
import { ToastService } from '../core/toast.service';
import { NgClass } from '@angular/common';

type FieldErrors = Record<string, string>;

@Component({
  selector: 'app-member-login',
  standalone: true,
  imports: [FormsModule, RouterLink, IconComponent, MarkComponent, NgClass],
  template: `
    <div class="ph-top"><h1 class="sp">Welcome back</h1></div>
    <div class="row-s" style="gap:10px"><app-mark [size]="34"></app-mark><span class="h3">Perfecting Centre Church</span></div>
    <div class="col" style="gap:14px">
      <div class="field"><label class="lbl" for="ml-id">Cell number or email</label><input class="in" id="ml-id" [(ngModel)]="login" name="login" placeholder="082 000 0000" autocomplete="username" [class.err]="fields()['login']"><div class="err-msg">{{ fields()['login'] }}</div></div>
      <div class="field"><label class="lbl" for="ml-pw">Password</label><input class="in" id="ml-pw" type="password" [(ngModel)]="password" name="password" placeholder="Your password" autocomplete="current-password" (keyup.enter)="submit()" [class.err]="fields()['password']"><div class="err-msg">{{ fields()['password'] }}</div></div>
      <a class="sm b" routerLink="/app/member-reset" style="color:var(--indigo)">Forgot your password?</a>
    </div>
    <button class="btn btn-ink btn-block" type="button" (click)="submit()" [disabled]="busy()">{{ busy() ? 'Signing in...' : 'Log in' }}</button>
    <hr class="hr"><p class="sm muted" style="text-align:center">New to the app?</p>
    <a class="btn btn-flame btn-block" routerLink="/app/member-register">Create an account</a>
    <a class="sm b" routerLink="/" style="color:var(--indigo);text-align:center;min-height:44px">Continue to the website</a>`,
})
export class MemberLoginPage {
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private toast = inject(ToastService);
  login = '';
  password = '';
  busy = signal(false);
  fields = signal<FieldErrors>({});
  async submit() {
    this.fields.set({});
    this.busy.set(true);
    try {
      const user = await this.auth.login(this.login, this.password);
      this.toast.ok(`Welcome back, ${user.name.split(' ')[0]}`);
      const next = this.route.snapshot.queryParamMap.get('next');
      await this.router.navigateByUrl(user.mustChangePassword ? '/app/change-password' : next || '/');
    } catch (err) {
      if (isApiError(err) && err.fields) this.fields.set(err.fields);
      this.toast.bad(err instanceof Error ? err.message : 'Could not sign in');
    } finally { this.busy.set(false); }
  }
}

@Component({
  selector: 'app-member-register',
  standalone: true,
  imports: [FormsModule, RouterLink, MarkComponent, IconComponent, NgClass],
  template: `
    <div class="ph-top"><a routerLink="/app/member-login" aria-label="Back" style="color:var(--text);display:flex;min-height:44px;align-items:center"><app-icon name="back" [size]="24"></app-icon></a><h1 class="sp">Create your account</h1></div>
    <div class="row-s"><span class="pill flame">Step 1 of 2</span><span class="sm muted">About you</span></div>
    <div class="col" style="gap:12px">
      <div class="field"><label class="lbl" for="mr-name">Full name</label><input class="in" id="mr-name" [(ngModel)]="form.name" name="name" placeholder="Name and surname" autocomplete="name" [class.err]="fields()['name']"><div class="err-msg">{{ fields()['name'] }}</div></div>
      <div class="field"><label class="lbl" for="mr-cell">Cell number</label><input class="in" id="mr-cell" [(ngModel)]="form.cell" name="cell" type="tel" placeholder="082 000 0000" autocomplete="tel" [class.err]="fields()['cell']"><div class="err-msg">{{ fields()['cell'] }}</div></div>
      <div class="field"><label class="lbl" for="mr-mail">Email (optional)</label><input class="in" id="mr-mail" [(ngModel)]="form.email" name="email" type="email" autocomplete="email" [class.err]="fields()['email']"><div class="err-msg">{{ fields()['email'] }}</div></div>
      <div class="field"><label class="lbl" for="mr-area">Suburb or area</label><input class="in" id="mr-area" [(ngModel)]="form.suburb" name="suburb" placeholder="So we can suggest a group" autocomplete="address-level2"></div>
      <div class="field"><label class="lbl" for="mr-pw">Password</label><input class="in" id="mr-pw" type="password" [(ngModel)]="form.password" name="password" placeholder="At least 8 characters" autocomplete="new-password" [class.err]="fields()['password']"><div class="err-msg">{{ fields()['password'] }}</div></div>
    </div>
    <label class="chk" for="mr-consent"><input type="checkbox" id="mr-consent" [(ngModel)]="form.consent" name="consent"><span>I agree that Perfecting Centre Church may store my details, as described in the <a routerLink="/privacy" style="color:var(--indigo)">privacy notice (POPIA)</a>.</span></label>
    <div class="err-msg">{{ fields()['consent'] }}</div>
    <button class="btn btn-ink btn-block" type="button" (click)="submit()" [disabled]="busy()">{{ busy() ? 'Creating...' : 'Continue' }}</button>
    <p class="sm muted" style="text-align:center">Already have an account? <a class="b" routerLink="/app/member-login" style="color:var(--indigo)">Log in</a></p>`,
})
export class MemberRegisterPage {
  private auth = inject(AuthService);
  private router = inject(Router);
  private toast = inject(ToastService);
  form = { name: '', cell: '', email: '', suburb: '', password: '', consent: false };
  busy = signal(false);
  fields = signal<FieldErrors>({});
  async submit() {
    this.fields.set({});
    this.busy.set(true);
    try {
      await this.auth.register({ ...this.form, email: this.form.email || undefined });
      this.toast.ok('Welcome to Perfecting Centre Church');
      await this.router.navigateByUrl('/app/member-home');
    } catch (err) {
      if (isApiError(err) && err.fields) this.fields.set(err.fields);
      this.toast.bad(err instanceof Error ? err.message : 'Could not create account');
    } finally { this.busy.set(false); }
  }
}

@Component({
  selector: 'app-member-reset',
  standalone: true,
  imports: [FormsModule, RouterLink, IconComponent],
  template: `
    <div class="ph-top"><a routerLink="/app/member-login" aria-label="Back" style="color:var(--text);display:flex;min-height:44px;align-items:center"><app-icon name="back" [size]="24"></app-icon></a><h1 class="sp">Forgot password</h1></div>
    <p class="sm muted">Enter your cell number or email and we will send you a 6-digit code.</p>
    <div class="field"><label class="lbl" for="mr-id">Cell number or email</label><input class="in" id="mr-id" [(ngModel)]="login" name="login" autocomplete="username"></div>
    <button class="btn btn-ink btn-block" type="button" (click)="submit()" [disabled]="busy()">{{ busy() ? 'Sending...' : 'Send code' }}</button>
    <a class="sm b" routerLink="/app/member-verify" style="color:var(--indigo);text-align:center">I have a code</a>`,
})
export class MemberResetPage {
  private api = inject(ApiService);
  private router = inject(Router);
  private toast = inject(ToastService);
  login = '';
  busy = signal(false);
  async submit() {
    this.busy.set(true);
    try {
      const res = await this.api.post<{ message: string }>('/auth/forgot', { login: this.login });
      this.toast.ok(res.message);
      await this.router.navigate(['/app/member-verify'], { queryParams: { login: this.login } });
    } catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Could not send code'); } finally { this.busy.set(false); }
  }
}

@Component({
  selector: 'app-member-verify',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="ph-top"><h1 class="sp">Enter code</h1></div>
    <p class="sm muted">Type the 6-digit code we sent you.</p>
    <div class="field"><label class="lbl" for="mv-login">Cell number or email</label><input class="in" id="mv-login" [(ngModel)]="login" name="login" autocomplete="username"></div>
    <div class="field"><label class="lbl" for="mv-code">6-digit code</label><input class="in" id="mv-code" [(ngModel)]="code" name="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code"></div>
    <button class="btn btn-ink btn-block" type="button" (click)="submit()" [disabled]="busy()">{{ busy() ? 'Checking...' : 'Continue' }}</button>
    <a class="sm b" routerLink="/app/member-reset" style="color:var(--indigo);text-align:center">Send a new code</a>`,
})
export class MemberVerifyPage {
  private api = inject(ApiService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private toast = inject(ToastService);
  login = '';
  code = '';
  busy = signal(false);
  ngOnInit() { this.login = this.route.snapshot.queryParamMap.get('login') ?? localStorage.getItem('ps_reset_login') ?? ''; }
  async submit() {
    this.busy.set(true);
    try {
      await this.api.post('/auth/verify-code', { login: this.login, code: this.code });
      localStorage.setItem('ps_reset_login', this.login);
      await this.router.navigate(['/app/member-new-password'], { queryParams: { login: this.login, code: this.code } });
    } catch (err) { this.toast.bad(err instanceof Error ? err.message : 'That code is not valid'); } finally { this.busy.set(false); }
  }
}

@Component({
  selector: 'app-member-new-password',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="ph-top"><h1 class="sp">New password</h1></div>
    <p class="sm muted">Choose a new password. At least 8 characters with a letter and a number.</p>
    <div class="field"><label class="lbl" for="mn-pw">New password</label><input class="in" id="mn-pw" type="password" [(ngModel)]="password" name="password" autocomplete="new-password"></div>
    <button class="btn btn-ink btn-block" type="button" (click)="submit()" [disabled]="busy()">{{ busy() ? 'Saving...' : 'Save password' }}</button>
    <a class="sm b" routerLink="/app/member-login" style="color:var(--indigo);text-align:center">Back to login</a>`,
})
export class MemberNewPasswordPage {
  private api = inject(ApiService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private toast = inject(ToastService);
  password = '';
  busy = signal(false);
  async submit() {
    this.busy.set(true);
    try {
      await this.api.post('/auth/reset', { login: this.route.snapshot.queryParamMap.get('login'), code: this.route.snapshot.queryParamMap.get('code'), password: this.password });
      this.toast.ok('Password saved. Please log in.');
      localStorage.removeItem('ps_reset_login');
      await this.router.navigateByUrl('/app/member-login');
    } catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Could not save password'); } finally { this.busy.set(false); }
  }
}

@Component({
  selector: 'app-member-onboarding',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="ph-top"><h1 class="sp">Welcome, {{ name }}</h1></div>
    <p class="sm muted">What are you interested in? We will suggest groups and ministries.</p>
    <div class="col" style="gap:8px">
      @for (i of interests; track i) { <label class="chk" [attr.for]="'on-' + i"><input type="checkbox" [id]="'on-' + i" [checked]="chosen.includes(i)" (change)="toggle(i, $any($event.target).checked)"><span>{{ i }}</span></label> }
    </div>
    <button class="btn btn-flame btn-block" type="button" (click)="save()" [disabled]="busy()">{{ busy() ? 'Saving...' : 'Finish' }}</button>
    <a class="sm muted" routerLink="/app/member-home" style="text-align:center">Skip for now</a>`,
})
export class MemberOnboardingPage {
  private auth = inject(AuthService);
  private router = inject(Router);
  private toast = inject(ToastService);
  readonly interests = ['Sunday services', 'Small group', 'Youth', "Women's ministry", 'Choir', 'Serving / volunteering', 'Kids church', 'Prayer team'];
  chosen: string[] = [];
  busy = signal(false);
  name = () => this.auth.user()?.name?.split(' ')[0] ?? 'friend';
  toggle(i: string, on: boolean) { this.chosen = on ? [...this.chosen, i] : this.chosen.filter((x) => x !== i); }
  async save() {
    this.busy.set(true);
    try { await this.auth.patchMe({ ministries: this.chosen }); this.toast.ok('Saved'); await this.router.navigateByUrl('/app/member-home'); } finally { this.busy.set(false); }
  }
}
