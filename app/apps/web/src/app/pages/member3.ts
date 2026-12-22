import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { IconComponent } from '../core/icons';
import { ToastService } from '../core/toast.service';
import { LoadingComponent, EmptyComponent, AvatarComponent } from '../ui/shared';
import { BibleEmbedComponent } from '../ui/bible-embed';

/* =================== Bible reader (embedded) =================== */
@Component({
selector: 'app-bible-reader',
standalone: true,
imports: [BibleEmbedComponent, RouterLink],
template: `<app-bible-embed title="Bible reader"></app-bible-embed>`,
})
export class BibleReaderPage {}

/* =================== Member settings =================== */
@Component({
selector: 'app-member-settings',
standalone: true,
imports: [RouterLink, FormsModule, IconComponent],
template: `
    <div class="ph-top"><a routerLink="/app/profile" aria-label="Back" style="color:var(--text);display:flex;min-height:44px;align-items:center"><app-icon name="back" [size]="24"></app-icon></a><h1 class="sp">Settings</h1></div>
    <div class="card card-s col-s">
      <span class="b">Notifications</span>
      @for (p of prefKeys; track p[0]) {
        <label class="li" [attr.for]="'np-' + p[0]" style="min-height:52px;border:0;padding:6px 0"><span class="sp"><span class="b" style="display:block">{{ p[1] }}</span><span class="sm muted">{{ p[2] }}</span></span><input class="sw" type="checkbox" role="switch" [id]="'np-' + p[0]" [checked]="prefs()[p[0]] !== false" (change)="setPref(p[0], $any($event.target).checked)"></label>
      }
      <a class="btn btn-ghost btn-sm" routerLink="/app/push-prompt"><app-icon name="bell" [size]="16"></app-icon>Enable phone notifications</a>
    </div>
    <div class="card card-s col-s">
      <span class="b">Privacy (POPIA)</span>
      <label class="li" for="pp-dir" style="min-height:52px;border:0;padding:6px 0"><span class="sp"><span class="b" style="display:block">Show me in the member directory</span><span class="sm muted">Other members can find your name</span></span><input class="sw" type="checkbox" role="switch" id="pp-dir" [checked]="consent().directory === true" (change)="setConsent('directory', $any($event.target).checked)"></label>
      <label class="li" for="pp-photo" style="min-height:52px;border:0;padding:6px 0"><span class="sp"><span class="b" style="display:block">Photos at church events</span><span class="sm muted">Allow photos to be used on the gallery</span></span><input class="sw" type="checkbox" role="switch" id="pp-photo" [checked]="consent().photos === true" (change)="setConsent('photos', $any($event.target).checked)"></label>
      <p class="sm muted">Bible notes and highlights stay on your device in the Bible Reader. Church journal entries are saved to your account. They are separate.</p>
      <div class="row-s"><button class="btn btn-ghost btn-sm" type="button" (click)="dataRequest('export')">Download my data</button><button class="btn btn-ghost btn-sm" type="button" (click)="dataRequest('delete')">Delete my account</button></div>
    </div>
    <div class="card card-s col-s">
      <span class="b">Look and language</span>
      <label class="li" for="st-dark" style="min-height:52px;border:0;padding:6px 0"><span class="sp"><span class="b" style="display:block">Dark mode</span><span class="sm muted">Easier on the eyes at night</span></span><input class="sw" type="checkbox" role="switch" id="st-dark" [checked]="auth.user()?.theme === 'dark'" (change)="setTheme($any($event.target).checked)"></label>
      <div class="field"><label class="lbl" for="st-lang">Language</label>
        <select class="sel" id="st-lang" [ngModel]="auth.user()?.language || 'en'" (ngModelChange)="setLang($event)"><option value="en">English</option><option value="zu">isiZulu</option><option value="ss">siSwati</option><option value="xh">isiXhosa</option><option value="st">Sesotho</option><option value="af">Afrikaans</option></select>
      </div>
    </div>
    <div class="card card-s col-s"><span class="b">Security</span><p class="sm muted">Two-step sign in: {{ auth.user()?.twoFA?.enabled ? 'On' : 'Off' }}. Contact the office if you need help.</p></div>
    <button class="btn btn-ghost btn-block" type="button" (click)="auth.logout()">Sign out</button>`,
})
export class MemberSettingsPage {
readonly auth = inject(AuthService);
private api = inject(ApiService);
private toast = inject(ToastService);
readonly prefKeys = [['events', 'Event reminders', 'The day before'], ['announcements', 'Announcements', 'Church news and notices'], ['devotional', 'Daily devotional', 'A short reading each day'], ['birthdays', 'Birthdays', 'Celebrate with the family'], ['care', 'Care updates', 'When the care team responds'], ['prayer', 'Prayer', 'Updates on the prayer wall']] as const;
readonly prefs = () => (this.auth.user()?.notifyPrefs ?? {}) as Record<string, boolean>;
readonly consent = () => (this.auth.user()?.consent ?? {}) as { directory?: boolean; photos?: boolean };
async setPref(k: string, v: boolean) { try { await this.auth.patchMe({ notifyPrefs: { [k]: v } }); } catch { this.toast.bad('Could not save'); } }
async setConsent(k: string, v: boolean) { try { await this.auth.patchMe({ consent: { [k]: v } }); } catch { this.toast.bad('Could not save'); } }
async setTheme(dark: boolean) { try { await this.auth.patchMe({ theme: dark ? 'dark' : 'light' }); } catch { this.toast.bad('Could not save'); } }
async setLang(v: string) { try { await this.auth.patchMe({ language: v }); this.toast.ok('Language saved'); } catch { this.toast.bad('Could not save'); } }
async dataRequest(type: 'export' | 'delete') {
if (type === 'delete' && !confirm('Ask the church office to delete your account and personal data? They will contact you to confirm.')) return;
try {
const r = await this.api.post<{ message: string }>('/me/data-request', { type });
this.toast.ok(r.message);
} catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Could not send request'); }
}
}

/* =================== Kids check-in (member) =================== */
@Component({
selector: 'app-kids-checkin',
standalone: true,
imports: [RouterLink, FormsModule, IconComponent, LoadingComponent],
template: `
    <div class="ph-top"><a routerLink="/app/member-home" aria-label="Back" style="color:var(--text);display:flex;min-height:44px;align-items:center"><app-icon name="back" [size]="24"></app-icon></a><h1 class="sp">Kids check-in</h1></div>
    @if (code()) {
      <div class="card-dark col" style="align-items:center;text-align:center">
        <span class="eyebrow">Pickup code</span>
        <div class="h1" style="font-size:56px;letter-spacing:.12em;color:#F29A2E">{{ code() }}</div>
        <p class="sm">{{ codeChildName() }} · {{ className() }}</p>
        <p class="sm muted" style="color:#D5D7F2">Keep this code safe. You will need it at pickup.</p>
        <button class="btn btn-flame btn-sm" type="button" (click)="reset()">Check in another child</button>
      </div>
    } @else {
      <div class="card card-s col-s">
        <div class="field"><label class="lbl" for="kc-name">Child's name</label><input class="in" id="kc-name" [(ngModel)]="childName" name="childName" autocomplete="off"></div>
        <div class="field"><label class="lbl" for="kc-class">Class</label>
          <select class="sel" id="kc-class" [(ngModel)]="classId" name="classId"><option value="">Choose a class</option>@for (c of classes(); track c._id) { <option [value]="c._id">{{ c.name }} ({{ c.ages }})</option> }</select>
        </div>
        <div class="field"><label class="lbl" for="kc-all">Allergies (optional)</label><input class="in" id="kc-all" [(ngModel)]="allergies" name="allergies"></div>
        <button class="btn btn-flame btn-block" type="button" (click)="checkin()" [disabled]="busy() || childName.trim().length < 2">{{ busy() ? 'Checking in...' : 'Check in' }}</button>
      </div>
      <p class="sm muted">The code is printed on the label with any allergy notes. A volunteer will confirm at the door.</p>
    }`,
})
export class KidsCheckinPage implements OnInit {
private api = inject(ApiService);
private toast = inject(ToastService);
readonly classes = signal<{ _id: string; name: string; ages?: string }[]>([]);
childName = ''; classId = ''; allergies = '';
readonly code = signal(''); readonly className = signal('');
readonly codeChildName = signal('');
readonly busy = signal(false);
ngOnInit() { void this.api.get<{ _id: string; name: string; ages?: string }[]>('/kids/classes').then((c) => this.classes.set(c)).catch(() => undefined); }
async checkin() {
this.busy.set(true);
try {
const r = await this.api.post<{ code: string; className: string; childName: string }>('/kids/checkin', { childName: this.childName, classId: this.classId || undefined, allergies: this.allergies || undefined });
this.code.set(r.code); this.className.set(r.className); this.codeChildName.set(r.childName);
this.childName = ''; this.allergies = '';
this.toast.ok('Checked in');
} catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Could not check in'); } finally { this.busy.set(false); }
}
reset() { this.code.set(''); }
}

/* =================== Kids add (member) =================== */
@Component({
selector: 'app-kids-add',
standalone: true,
imports: [RouterLink, FormsModule, IconComponent],
template: `
    <div class="ph-top"><a routerLink="/app/profile" aria-label="Back" style="color:var(--text);display:flex;min-height:44px;align-items:center"><app-icon name="back" [size]="24"></app-icon></a><h1 class="sp">Add a child</h1></div>
    <div class="col" style="gap:12px">
      <div class="field"><label class="lbl" for="ka-name">First name</label><input class="in" id="ka-name" [(ngModel)]="form.name" name="name"></div>
      <div class="field"><label class="lbl" for="ka-sur">Surname</label><input class="in" id="ka-sur" [(ngModel)]="form.surname" name="surname"></div>
      <div class="field"><label class="lbl" for="ka-dob">Date of birth</label><input class="in" id="ka-dob" type="date" [(ngModel)]="form.dob" name="dob"></div>
      <div class="field"><label class="lbl" for="ka-all">Allergies or medical notes</label><textarea class="ta" id="ka-all" style="min-height:80px" [(ngModel)]="form.allergies" name="allergies"></textarea></div>
      <div class="field"><label class="lbl" for="ka-pick">Authorised pickup (one per line)</label><textarea class="ta" id="ka-pick" style="min-height:80px" [(ngModel)]="pickup" name="pickup"></textarea></div>
      <label class="chk" for="ka-photo"><input type="checkbox" id="ka-photo" [(ngModel)]="form.photoOk" name="photoOk"><span>Photos of my child may be used on the church gallery</span></label>
    </div>
    <button class="btn btn-ink btn-block" type="button" (click)="save()" [disabled]="busy()">{{ busy() ? 'Saving...' : 'Save child' }}</button>`,
})
export class KidsAddPage {
private api = inject(ApiService);
private router = inject(Router);
private toast = inject(ToastService);
form = { name: '', surname: '', dob: '', allergies: '', photoOk: false };
pickup = '';
busy = signal(false);
async save() {
this.busy.set(true);
try {
await this.api.post('/me/children', { ...this.form, authorisedPickup: this.pickup.split('\n').map((s) => s.trim()).filter(Boolean) });
this.toast.ok('Child added');
await this.router.navigateByUrl('/app/profile');
} catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Could not save'); } finally { this.busy.set(false); }
}
}

/* =================== My serving =================== */
@Component({
selector: 'app-my-serving',
standalone: true,
imports: [RouterLink, LoadingComponent, EmptyComponent, IconComponent, DatePipe],
template: `
    <div class="ph-top"><a routerLink="/app/profile" aria-label="Back" style="color:var(--text);display:flex;min-height:44px;align-items:center"><app-icon name="back" [size]="24"></app-icon></a><h1 class="sp">My serving</h1></div>
    <h3 class="h4">My rosters</h3>
    @if (loading()) { <app-loading></app-loading> } @else if (rosters().length === 0) { <p class="sm muted">You are not on a roster yet.</p> } @else {
      @for (r of rosters(); track r.id) { <div class="card card-s row"><span class="datebox" style="width:56px"><b style="font-size:22px">{{ r.date | date:'d' }}</b><span>{{ r.date | date:'MMM' }}</span></span><div class="sp"><div class="b">{{ r.team }}</div><div class="sm muted">{{ r.status }}</div></div></div> }
    }
    <h3 class="h4">Volunteer applications</h3>
    @if (apps().length === 0) { <p class="sm muted">No applications yet.</p> } @else { @for (a of apps(); track a.id) { <div class="card card-s"><div class="b">{{ a.teams?.join(', ') }}</div><div class="sm muted">{{ a.status }}</div></div> } }
    <a class="btn btn-flame btn-block" routerLink="/volunteer">I want to serve</a>`,
})
export class MyServingPage implements OnInit {
private api = inject(ApiService);
readonly rosters = signal<{ id: string; team: string; date: string; status: string }[]>([]);
readonly apps = signal<{ id: string; teams?: string[]; status: string }[]>([]);
readonly loading = signal(true);
async ngOnInit() { try { const r = await this.api.get<{ rosters: { id: string; team: string; date: string; status: string }[]; applications: { id: string; teams?: string[]; status: string }[] }>('/me/serving'); this.rosters.set(r.rosters); this.apps.set(r.applications); } finally { this.loading.set(false); } }
}

/* =================== Message thread =================== */
@Component({
selector: 'app-message-thread',
standalone: true,
imports: [RouterLink, FormsModule, IconComponent, LoadingComponent],
template: `
    <div class="ph-top"><a routerLink="/app/community" aria-label="Back" style="color:var(--text);display:flex;min-height:44px;align-items:center"><app-icon name="back" [size]="24"></app-icon></a><h1 class="sp">Message</h1></div>
    @if (loading()) { <app-loading></app-loading> }
    @else {
      <div class="col" style="gap:8px">
        @for (m of messages(); track $index) {
          <div class="card card-s" style="max-width:85%" [style.align-self]="m.mine ? 'flex-end' : 'flex-start'" [style.background]="m.mine ? 'var(--ink)' : 'var(--card)'" [style.color]="m.mine ? '#fff' : 'var(--text)'"><p class="sm" style="margin:0;white-space:pre-wrap">{{ m.body }}</p></div>
        }
        @if (!messages().length) { <p class="sm muted">No messages yet. Say hello.</p> }
      </div>
      <div class="row-s" style="margin-top:auto">
        <input class="in" [(ngModel)]="text" name="text" placeholder="Write a message" aria-label="Message" (keyup.enter)="send()">
        <button class="btn btn-flame" type="button" (click)="send()" [disabled]="!text.trim()">Send</button>
      </div>
    }`,
})
export class MessageThreadPage implements OnInit {
private api = inject(ApiService);
private route = inject(ActivatedRoute);
private auth = inject(AuthService);
private toast = inject(ToastService);
readonly messages = signal<{ mine: boolean; body: string }[]>([]);
readonly loading = signal(true);
text = '';
private threadId = '';
async ngOnInit() {
const to = this.route.snapshot.queryParamMap.get('to');
const id = this.route.snapshot.queryParamMap.get('id');
try {
if (id) { this.threadId = id; }
else if (to) {
const t = await this.api.post<{ id: string }>('/threads', { to, body: 'Hi! 👋', subject: 'Hello' });
this.threadId = t.id;
}
if (this.threadId) {
const t = await this.api.get<{ messages: { from: string; body: string }[] }>(`/threads/${this.threadId}`);
this.messages.set(t.messages.map((m) => ({ mine: m.from === this.auth.user()?.id, body: m.body })));
}
} catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Could not open conversation'); } finally { this.loading.set(false); }
}
async send() {
if (!this.threadId || !this.text.trim()) return;
await this.api.post(`/threads/${this.threadId}/messages`, { body: this.text.trim() });
this.messages.set([...this.messages(), { mine: true, body: this.text.trim() }]);
this.text = '';
}
}

/* =================== Member search =================== */
@Component({
selector: 'app-member-search',
standalone: true,
imports: [RouterLink, FormsModule, AvatarComponent, IconComponent, LoadingComponent, EmptyComponent],
template: `
    <div class="ph-top"><a routerLink="/app/profile" aria-label="Back" style="color:var(--text);display:flex;min-height:44px;align-items:center"><app-icon name="back" [size]="24"></app-icon></a><h1 class="sp">Find people</h1></div>
    <div class="row-s"><input class="in" type="search" [(ngModel)]="q" name="q" placeholder="Search by name" (keyup.enter)="run()" aria-label="Search members"><button class="btn btn-ink" type="button" (click)="run()"><app-icon name="search" [size]="18"></app-icon></button></div>
    @if (loading()) { <app-loading></app-loading> } @else if (items().length === 0) { <app-empty icon="search" title="No members found" text="Try another name."></app-empty> } @else {
      <div class="card card-s" style="padding:4px 14px">
        @for (m of items(); track m.id) { <div class="li" style="padding:10px 0"><app-avatar [name]="m.name"></app-avatar><div class="sp"><div class="b">{{ m.name }}</div><div class="sm muted">{{ m.ministries?.join(', ') || m.suburb }}</div></div><a class="btn btn-ghost btn-sm" routerLink="/app/message-thread" [queryParams]="{ to: m.id }" [attr.aria-label]="'Message ' + m.name"><app-icon name="mail" [size]="16"></app-icon></a></div> }
      </div>
    }`,
})
export class MemberSearchPage implements OnInit {
private api = inject(ApiService);
readonly items = signal<{ id: string; name: string; ministries?: string[]; suburb?: string }[]>([]);
readonly loading = signal(false);
q = '';
ngOnInit() { void this.run(); }
async run() { this.loading.set(true); try { this.items.set(await this.api.get('/me/directory?q=' + encodeURIComponent(this.q.trim()))); } finally { this.loading.set(false); } }
}

/* =================== Live in app =================== */
@Component({
selector: 'app-live-in-app',
standalone: true,
imports: [RouterLink, IconComponent],
template: `<div class="ph-top"><a routerLink="/app/member-home" aria-label="Back" style="color:var(--text);display:flex;min-height:44px;align-items:center"><app-icon name="back" [size]="24"></app-icon></a><h1 class="sp">Live service</h1></div>

  <div class="card card-s col"><h2 class="h3">Not live right now</h2><p class="sm muted">The next service starts Sunday at 09:00. You can watch the latest sermon in the meantime.</p><a class="btn btn-flame btn-sm" routerLink="/app/sermon-player">Watch the latest</a></div>`,
})
export class LiveInAppPage {}

/* =================== Sermon player (member) =================== */
@Component({
selector: 'app-sermon-player',
standalone: true,
imports: [RouterLink, LoadingComponent, IconComponent],
template: `
    <div class="ph-top"><a routerLink="/app/member-home" aria-label="Back" style="color:var(--text);display:flex;min-height:44px;align-items:center"><app-icon name="back" [size]="24"></app-icon></a><h1 class="sp">Sermon</h1></div>
    @if (loading()) { <app-loading></app-loading> } @else if (s(); as x) {
      <div class="card-dark col" style="gap:8px"><span class="eyebrow">{{ x.series || 'Sermon' }}</span><h2 class="h3">{{ x.title }}</h2><p class="sm">{{ x.preacher }}</p>
        <div class="row-s">@for (sc of x.scriptures || []; track sc) { <a class="btn btn-flame btn-sm" routerLink="/app/bible-reader" [queryParams]="{ ref: sc }"><app-icon name="book" [size]="16"></app-icon>{{ sc }}</a> }</div>
      </div>
      <p class="sm">{{ x.summary }}</p>
      <a class="btn btn-ink btn-block" routerLink="/app/sermon-notes" [queryParams]="{ id: x.id }">Open sermon notes</a>
      @if (x.videoUrl) { <a class="btn btn-ghost btn-block" [href]="x.videoUrl" target="_blank" rel="noopener">Open video</a> }
    }`,
})
export class SermonPlayerPage implements OnInit {
private api = inject(ApiService);
private route = inject(ActivatedRoute);
readonly s = signal<{ id: string; title: string; preacher?: string; series?: string; summary?: string; videoUrl?: string; scriptures?: string[] } | null>(null);
readonly loading = signal(true);
async ngOnInit() {
try {
const all = await this.api.get<{ id: string; title: string; preacher?: string; series?: string; summary?: string; videoUrl?: string; scriptures?: string[] }[]>('/public/sermons');
const id = this.route.snapshot.queryParamMap.get('id');
this.s.set(all.find((x) => x.id === id) ?? all[0] ?? null);
} finally { this.loading.set(false); }
}
}

@Component({
selector: 'app-sermon-notes',
standalone: true,
imports: [RouterLink, FormsModule, IconComponent],
template: `
    <div class="ph-top"><a routerLink="/app/sermon-player" aria-label="Back" style="color:var(--text);display:flex;min-height:44px;align-items:center"><app-icon name="back" [size]="24"></app-icon></a><h1 class="sp">Sermon notes</h1></div>
    <div class="field"><label class="lbl" for="sn-text">What stood out to you?</label><textarea class="ta" id="sn-text" style="min-height:140px" [(ngModel)]="text" name="text" placeholder="Write your notes..."></textarea></div>
    <button class="btn btn-ink btn-block" type="button" (click)="save()" [disabled]="!text.trim() || busy()">Save to my journal</button>
    <p class="sm muted">Notes are saved privately in your journal.</p>`,
})
export class SermonNotesPage {
private api = inject(ApiService);
private route = inject(ActivatedRoute);
private router = inject(Router);
private toast = inject(ToastService);
text = ''; busy = signal(false);
async save() {
this.busy.set(true);
try {
const id = this.route.snapshot.queryParamMap.get('id');
await this.api.post('/me/journal', { body: this.text, title: 'Sermon notes', tags: ['sermon'], refs: id ? [] : [] });
this.toast.ok('Saved to your journal');
await this.router.navigateByUrl('/app/journal');
} catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Could not save'); } finally { this.busy.set(false); }
}
}

/* =================== Install / push prompt =================== */
@Component({
selector: 'app-install',
standalone: true,
imports: [RouterLink, IconComponent],
template: `
    <div class="ph-top"><a routerLink="/app/member-home" aria-label="Back" style="color:var(--text);display:flex;min-height:44px;align-items:center"><app-icon name="back" [size]="24"></app-icon></a><h1 class="sp">Install the app</h1></div>
    <div class="card card-s col-s"><h2 class="h3">Add Perfecting Centre Church to your home screen</h2><p class="sm muted">Works offline, opens like an app and keeps your reading streak.</p>
      <ol class="sm" style="padding-left:20px;margin:0"><li>On Android: tap the menu (⋮) and choose "Install app" or "Add to Home screen".</li><li>On iPhone: tap Share, then "Add to Home Screen".</li><li>On a computer: look for the install icon in the address bar.</li></ol>
      @if (canInstall()) { <button class="btn btn-flame btn-block" type="button" (click)="install()">Install now</button> }
    </div>`,
})
export class InstallPage {
readonly canInstall = signal(false);
private evt: { prompt?: () => Promise<void> } | null = null;
constructor() {
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); this.evt = e as never; this.canInstall.set(true); });
}
async install() { if (this.evt?.prompt) { await this.evt.prompt(); this.canInstall.set(false); } }
}

@Component({
selector: 'app-push-prompt',
standalone: true,
imports: [RouterLink, IconComponent],
template: `
    <div class="ph-top"><a routerLink="/app/member-settings" aria-label="Back" style="color:var(--text);display:flex;min-height:44px;align-items:center"><app-icon name="back" [size]="24"></app-icon></a><h1 class="sp">Notifications</h1></div>
    <div class="card card-s col-s"><h2 class="h3">Get reminders on your phone</h2><p class="sm muted">Service reminders, announcements and prayer updates. You can turn each one off in settings.</p>
      <button class="btn btn-flame btn-block" type="button" (click)="enable()" [disabled]="busy()">{{ enabled() ? 'Notifications are on' : busy() ? 'Enabling...' : 'Enable notifications' }}</button>
      <p class="sm muted">{{ message() }}</p>
    </div>`,
})
export class PushPromptPage {
private api = inject(ApiService);
readonly enabled = signal(false);
readonly busy = signal(false);
readonly message = signal('');
async enable() {
if (!('Notification' in window) || !('serviceWorker' in navigator)) { this.message.set('This browser does not support notifications.'); return; }
this.busy.set(true);
try {
const perm = await Notification.requestPermission();
if (perm !== 'granted') { this.message.set('Notifications were not allowed. You can change this in your browser settings.'); return; }
const reg = await navigator.serviceWorker.ready;
const keyRes = await this.api.get<{ publicKey?: string }>('/public/settings');
const publicKey = keyRes.publicKey;
if (!publicKey) { this.message.set('Push is not configured on the server yet. In-app notifications still work.'); return; }
const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: this.urlBase64ToUint8Array(publicKey) });
await this.api.post('/push/subscribe', sub.toJSON());
this.enabled.set(true);
this.message.set('Done. You will get notifications on this device.');
} catch (e) { this.message.set(e instanceof Error ? e.message : 'Could not enable notifications'); } finally { this.busy.set(false); }
}
private urlBase64ToUint8Array(base64: string) {
const padding = '='.repeat((4 - (base64.length % 4)) % 4);
const b64 = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
const raw = atob(b64);
return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}
}
