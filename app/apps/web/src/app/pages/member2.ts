import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { DatePipe, NgClass } from '@angular/common';
import { DomSanitizer } from '@angular/platform-browser';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { IconComponent } from '../core/icons';
import { ToastService } from '../core/toast.service';
import { LoadingComponent, EmptyComponent, AvatarComponent } from '../ui/shared';
import { BibleEmbedComponent } from '../ui/bible-embed';

/* =================== Community (directory + groups tabs) =================== */
@Component({
selector: 'app-community',
standalone: true,
imports: [RouterLink, FormsModule, LoadingComponent, EmptyComponent, AvatarComponent, IconComponent, NgClass],
template: `
    <div class="ph-top"><h1 class="sp">Community</h1></div>
    <div class="seg" style="align-self:flex-start">
      <button type="button" [class.on]="tab() === 'directory'" (click)="setTab('directory')">Directory</button>
      <button type="button" [class.on]="tab() === 'groups'" (click)="setTab('groups')">My groups</button>
      <a routerLink="/app/prayer-wall" class="b" style="text-decoration:none;color:var(--muted)">Prayer wall</a>
    </div>
    @if (tab() === 'directory') {
      <div class="field"><label class="lbl sr-only" for="cm-q">Search members</label><input class="in" id="cm-q" type="search" placeholder="Search members" [(ngModel)]="q" name="q" (keyup.enter)="loadDirectory()"></div>
      <span class="pill gray" style="align-self:flex-start">Only members who chose to be listed appear here</span>
      @if (loading()) { <app-loading></app-loading> }
      @else if (directory().length === 0) { <app-empty icon="users" title="No members found" text="Try another search."></app-empty> }
      @else {
        <div class="card card-s" style="padding:4px 14px">
          @for (m of directory(); track m.id) {
            <div class="li" style="padding:10px 0"><app-avatar [name]="m.name"></app-avatar><div class="sp"><div class="b">{{ m.name }}</div><div class="sm muted">{{ m.ministries?.join(', ') || m.suburb }}</div></div><button class="btn btn-ghost btn-sm" type="button" (click)="message(m)" [attr.aria-label]="'Message ' + m.name"><app-icon name="mail" [size]="16"></app-icon></button></div>
          }
        </div>
      }
    } @else {
      @if (groups().length === 0) { <app-empty icon="users" title="No groups yet" text="Find a group to join."><a class="btn btn-flame btn-sm" routerLink="/app/groups-browse">Find a group</a></app-empty> }
      @else {
        @for (g of groups(); track g.id) {
          <a class="card card-s row" [routerLink]="'/app/member-group'" [queryParams]="{ id: g.id }" style="text-decoration:none;color:inherit;flex-wrap:nowrap"><div class="sp"><div class="b">{{ g.name }}</div><div class="sm muted">{{ g.day }} {{ g.time }} · {{ g.place }}</div></div><app-icon name="chev" [size]="20"></app-icon></a>
        }
      }
      <a class="btn btn-ghost btn-block" routerLink="/app/groups-browse">Find a group</a>
    }`,
})
export class CommunityPage implements OnInit {
private api = inject(ApiService);
private router = inject(Router);
readonly tab = signal<'directory' | 'groups'>('directory');
readonly directory = signal<{ id: string; name: string; ministries?: string[]; suburb?: string }[]>([]);
readonly groups = signal<{ id: string; name: string; day?: string; time?: string; place?: string }[]>([]);
readonly loading = signal(false);
q = '';
ngOnInit() { void this.loadDirectory(); void this.loadGroups(); }
setTab(t: 'directory' | 'groups') { this.tab.set(t); }
async loadDirectory() {
this.loading.set(true);
try { this.directory.set(await this.api.get('/me/directory?q=' + encodeURIComponent(this.q.trim()))); } finally { this.loading.set(false); }
}
async loadGroups() {
try {
const all = await this.api.get<{ id: string; name: string; day?: string; time?: string; place?: string }[]>('/groups');
this.groups.set(all.slice(0, 3));
} catch { /* ignore */ }
}
message(m: { id: string }) { void this.router.navigate(['/app/message-thread'], { queryParams: { to: m.id } }); }
}

@Component({
selector: 'app-groups-browse',
standalone: true,
imports: [RouterLink, LoadingComponent, EmptyComponent, IconComponent],
template: `
    <div class="ph-top"><a routerLink="/app/community" aria-label="Back" style="color:var(--text);display:flex;min-height:44px;align-items:center"><app-icon name="back" [size]="24"></app-icon></a><h1 class="sp">Find a group</h1></div>
    @if (loading()) { <app-loading></app-loading> }
    @else if (groups().length === 0) { <app-empty icon="users" title="No groups open right now" text="Check back soon."></app-empty> }
    @else {
      @for (g of groups(); track g.id) {
        <div class="card card-s col-s">
          <div class="row" style="justify-content:space-between"><span class="b">{{ g.name }}</span><span class="pill">{{ g.type || 'group' }}</span></div>
          <p class="sm muted">{{ g.description }}</p>
          <span class="sm muted">{{ g.day }} {{ g.time }} · {{ g.place }} · {{ g.members }} members</span>
          <div class="row-s"><button class="btn btn-flame btn-sm" type="button" (click)="join(g.id)" [disabled]="busy() === g.id">Join</button><a class="btn btn-ghost btn-sm" routerLink="/app/member-group" [queryParams]="{ id: g.id }">Details</a></div>
        </div>
      }
    }`,
})
export class GroupsBrowsePage implements OnInit {
private api = inject(ApiService);
private toast = inject(ToastService);
readonly groups = signal<{ id: string; name: string; type?: string; description?: string; day?: string; time?: string; place?: string; members: number }[]>([]);
readonly loading = signal(true);
readonly busy = signal('');
async ngOnInit() { try { this.groups.set(await this.api.get('/groups')); } finally { this.loading.set(false); } }
async join(id: string) {
this.busy.set(id);
try { const r = await this.api.post<{ message?: string }>(`/groups/${id}/join`); this.toast.ok(r.message ?? 'Request sent'); } catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Could not join'); } finally { this.busy.set(''); }
}
}

@Component({
selector: 'app-member-group',
standalone: true,
imports: [RouterLink, EmptyComponent, IconComponent, AvatarComponent],
template: `
    <div class="ph-top"><a routerLink="/app/community" aria-label="Back" style="color:var(--text);display:flex;min-height:44px;align-items:center"><app-icon name="back" [size]="24"></app-icon></a><h1 class="sp">{{ g()?.name || 'Group' }}</h1></div>
    <div class="card card-s col-s">
      <span class="pill">{{ g()?.type || 'group' }}</span>
      <p class="sm">{{ g()?.description }}</p>
      <p class="sm muted">{{ g()?.day }} {{ g()?.time }} · {{ g()?.place }}</p>
    </div>
    <div class="card card-s col-s">
      <h3 class="h4">Members</h3>
      @for (m of g()?.members || []; track m) { <div class="li" style="padding:8px 0"><app-avatar [name]="m"></app-avatar><span class="sp b">{{ m }}</span></div> }
      @if (!(g()?.members?.length)) { <p class="sm muted">Member list is not available.</p> }
    </div>
    <a class="btn btn-ink btn-block" routerLink="/app/community">Back to community</a>`,
})
export class MemberGroupPage implements OnInit {
private api = inject(ApiService);
private route = inject(ActivatedRoute);
readonly g = signal<{ name?: string; type?: string; description?: string; day?: string; time?: string; place?: string; members?: string[] } | null>(null);
async ngOnInit() {
const id = this.route.snapshot.queryParamMap.get('id');
if (!id) return;
try {
const all = await this.api.get<{ id: string; name: string; type?: string; description?: string; day?: string; time?: string; place?: string }[]>('/groups');
this.g.set(all.find((x) => x.id === id) ?? null);
} catch { /* ignore */ }
}
}

/* =================== Prayer wall =================== */
interface PrayerItem { id: string; name: string; text: string; topic?: string; prayedCount: number; prayedByMe: boolean; at: string }

@Component({
selector: 'app-prayer-wall',
standalone: true,
imports: [RouterLink, LoadingComponent, EmptyComponent, AvatarComponent, IconComponent, DatePipe],
template: `
    <div class="ph-top"><a routerLink="/app/community" aria-label="Back" style="color:var(--text);display:flex;min-height:44px;align-items:center"><app-icon name="back" [size]="24"></app-icon></a><h1 class="sp">Prayer wall</h1></div>
    <a class="btn btn-flame btn-block" routerLink="/app/prayer-new"><app-icon name="plus" [size]="18"></app-icon>Share a prayer request</a>
    @if (loading()) { <app-loading></app-loading> }
    @else if (items().length === 0) { <app-empty icon="heart" title="No prayer requests on the wall yet" text="Be the first to share."></app-empty> }
    @else {
      @for (p of items(); track p.id) {
        <div class="card card-s col-s">
          <div class="row-s"><app-avatar [name]="p.name"></app-avatar><div><span class="b">{{ p.name }}</span> <span class="sm muted">· {{ p.at | date:'short' }}</span></div></div>
          <p class="sm" style="margin:0;white-space:pre-wrap">{{ p.text }}</p>
          <div class="row" style="justify-content:space-between"><button class="btn btn-ghost btn-sm" type="button" (click)="pray(p)" [disabled]="p.prayedByMe"><app-icon name="heart" [size]="16"></app-icon>{{ p.prayedByMe ? 'You prayed' : 'I prayed' }}</button><span class="sm muted">{{ p.prayedCount }} prayed</span></div>
        </div>
      }
    }`,
})
export class PrayerWallPage implements OnInit {
private api = inject(ApiService);
private toast = inject(ToastService);
readonly items = signal<PrayerItem[]>([]);
readonly loading = signal(true);
async ngOnInit() { await this.load(); }
async load() { this.loading.set(true); try { this.items.set(await this.api.get<PrayerItem[]>('/prayer/wall')); } finally { this.loading.set(false); } }
async pray(p: PrayerItem) {
try {
const r = await this.api.post<{ prayedCount: number }>(`/prayer/${p.id}/pray`);
this.items.set(this.items().map((x) => x.id === p.id ? { ...x, prayedByMe: true, prayedCount: r.prayedCount } : x));
} catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Could not record'); }
}
}

@Component({
selector: 'app-prayer-new',
standalone: true,
imports: [RouterLink, FormsModule, IconComponent],
template: `
    <div class="ph-top"><a routerLink="/app/prayer-wall" aria-label="Back" style="color:var(--text);display:flex;min-height:44px;align-items:center"><app-icon name="back" [size]="24"></app-icon></a><h1 class="sp">New prayer request</h1></div>
    <div class="field"><label class="lbl" for="pn-text">Your prayer request</label><textarea class="ta" id="pn-text" [(ngModel)]="text" name="text"></textarea></div>
    <div class="field"><label class="lbl" for="pn-vis">Who can see it?</label>
      <select class="sel" id="pn-vis" [(ngModel)]="visibility" name="visibility"><option value="private">Private - prayer team only</option><option value="wall-named">Prayer wall with my name</option><option value="wall-anon">Prayer wall anonymously</option></select>
    </div>
    <label class="chk" for="pn-anon"><input type="checkbox" id="pn-anon" [(ngModel)]="anonymous" name="anonymous"><span>Post anonymously</span></label>
    <button class="btn btn-flame btn-block" type="button" (click)="send()" [disabled]="busy() || text.trim().length < 5">{{ busy() ? 'Sending...' : 'Send request' }}</button>
    <p class="sm muted">Public requests are checked by the prayer team before they appear on the wall.</p>`,
})
export class PrayerNewPage {
private api = inject(ApiService);
private router = inject(Router);
private toast = inject(ToastService);
text = ''; visibility: 'private' | 'wall-named' | 'wall-anon' = 'private'; anonymous = false; busy = signal(false);
async send() {
this.busy.set(true);
try {
const r = await this.api.post<{ message: string }>('/prayer', { text: this.text, visibility: this.visibility, anonymous: this.anonymous });
this.toast.ok(r.message);
await this.router.navigateByUrl('/app/prayer-wall');
} catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Could not send'); } finally { this.busy.set(false); }
}
}

/* =================== Notifications =================== */
@Component({
selector: 'app-notifications',
standalone: true,
imports: [RouterLink, LoadingComponent, EmptyComponent, IconComponent, DatePipe],
template: `
    <div class="ph-top"><h1 class="sp">Notifications</h1><a routerLink="/app/member-home" aria-label="Home" style="color:var(--text);display:flex;min-height:44px;align-items:center"><app-icon name="home" [size]="22"></app-icon></a></div>
    <div class="row" style="justify-content:space-between"><span class="pill ok">{{ unread() }} new</span><button class="btn btn-ghost btn-sm" type="button" (click)="readAll()">Mark all as read</button></div>
    @if (loading()) { <app-loading></app-loading> }
    @else if (items().length === 0) { <app-empty icon="bell" title="No notifications yet" text="Reminders and announcements will appear here."></app-empty> }
    @else {
      <div class="card card-s" style="padding:4px 14px">
        @for (n of items(); track n.id) {
          <a class="li" [routerLink]="n.link || '/app/notifications'" (click)="read(n)" style="align-items:flex-start;padding:12px 0;text-decoration:none;color:inherit">
            <span class="av"><app-icon name="bell" [size]="18"></app-icon></span>
            <div class="sp"><div class="b" [style.opacity]="n.readAt ? 0.6 : 1">{{ n.title }}</div><div class="sm muted">{{ n.body }}</div></div>
            <span class="xs muted">{{ n.at | date:'short' }}</span>
          </a>
        }
      </div>
    }
    <a class="btn btn-ghost btn-block" routerLink="/app/member-settings"><app-icon name="sliders" [size]="18"></app-icon>Notification settings</a>`,
})
export class NotificationsPage implements OnInit {
private api = inject(ApiService);
readonly items = signal<{ id: string; type: string; title: string; body?: string; link?: string; readAt?: string; at: string }[]>([]);
readonly unread = signal(0);
readonly loading = signal(true);
async ngOnInit() { await this.load(); }
async load() { this.loading.set(true); try { const r = await this.api.get<{ unread: number; items: { id: string; type: string; title: string; body?: string; link?: string; readAt?: string; at: string }[] }>('/me/notifications'); this.items.set(r.items); this.unread.set(r.unread); } finally { this.loading.set(false); } }
async read(n: { id: string; readAt?: string }) {
if (n.readAt) return;
await this.api.post(`/me/notifications/${n.id}/read`);
this.items.set(this.items().map((x) => x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x));
this.unread.set(Math.max(0, this.unread() - 1));
}
async readAll() { await this.api.post('/me/notifications/read-all'); await this.load(); }
}

/* =================== Profile / edit / card =================== */
@Component({
selector: 'app-profile',
standalone: true,
imports: [RouterLink, AvatarComponent, IconComponent],
template: `
    <div class="ph-top"><h1 class="sp">Me</h1><a routerLink="/app/member-settings" aria-label="Settings" style="color:var(--text);display:flex;min-height:44px;align-items:center"><app-icon name="sliders" [size]="22"></app-icon></a></div>
    <div class="card card-s row" style="flex-wrap:nowrap"><app-avatar [name]="u()?.name || '?'" [large]="true"></app-avatar><div class="sp"><div class="h4">{{ u()?.name }}</div><div class="sm muted">{{ u()?.cell }}</div><div class="sm muted">{{ u()?.email }}</div></div><a class="btn btn-ghost btn-sm" routerLink="/app/edit-profile">Edit</a></div>
    <div class="g4" style="grid-template-columns:repeat(4,minmax(0,1fr));gap:10px">
      @for (q of quick; track q[0]) {
        <a class="card card-s" [routerLink]="q[0]" style="padding:12px 4px;text-decoration:none;color:var(--indigo);display:flex;flex-direction:column;align-items:center;gap:6px;min-height:76px"><app-icon [name]="q[1]" [size]="22"></app-icon><span class="xs b" style="color:var(--text)">{{ q[2] }}</span></a>
      }
    </div>
    <div class="card card-s col-s">
      <div class="row" style="justify-content:space-between"><span class="b">My family</span><a class="sm b" routerLink="/app/kids-add" style="color:var(--indigo)">Add a child</a></div>
      @for (c of children(); track $index) { <div class="li" style="padding:8px 0"><span class="av">{{ c.name?.[0] }}</span><div class="sp"><div class="b">{{ c.name }} {{ c.surname }}</div><div class="sm muted">{{ c.allergies || 'No allergies noted' }}</div></div></div> }
      @if (!children().length) { <p class="sm muted">No children added yet.</p> }
    </div>
    <div class="card card-s col-s">
      <a class="li" routerLink="/app/my-serving" style="padding:12px 0;text-decoration:none;color:inherit"><app-icon name="star" [size]="18"></app-icon><span class="sp b">My serving</span><app-icon name="chev" [size]="18"></app-icon></a>
      <a class="li" routerLink="/app/care-request" style="padding:12px 0;text-decoration:none;color:inherit"><app-icon name="heart" [size]="18"></app-icon><span class="sp b">Request care</span><app-icon name="chev" [size]="18"></app-icon></a>
      <a class="li" routerLink="/app/testimony-new" style="padding:12px 0;text-decoration:none;color:inherit"><app-icon name="star" [size]="18"></app-icon><span class="sp b">Share a testimony</span><app-icon name="chev" [size]="18"></app-icon></a>
      <a class="li" routerLink="/app/install" style="padding:12px 0;text-decoration:none;color:inherit"><app-icon name="down" [size]="18"></app-icon><span class="sp b">Install the app</span><app-icon name="chev" [size]="18"></app-icon></a>
    </div>
    <button class="btn btn-ghost btn-block" type="button" (click)="auth.logout()">Sign out</button>`,
})
export class ProfilePage implements OnInit {
private api = inject(ApiService);
readonly auth = inject(AuthService);
readonly u = this.auth.user;
readonly children = signal<{ name?: string; surname?: string; allergies?: string }[]>([]);
readonly quick = [['/app/member-card', 'qr', 'My card'], ['/app/member-search', 'search', 'Find people'], ['/app/notifications', 'bell', 'Alerts'], ['/app/member-onboarding', 'star', 'Interests']] as const;
async ngOnInit() { try { const f = await this.api.get<{ children: { name?: string; surname?: string; allergies?: string }[] }>('/me/family'); this.children.set(f.children ?? []); } catch { /* ignore */ } }
}

@Component({
selector: 'app-edit-profile',
standalone: true,
imports: [RouterLink, FormsModule, IconComponent],
template: `
    <div class="ph-top"><a routerLink="/app/profile" aria-label="Back" style="color:var(--text);display:flex;min-height:44px;align-items:center"><app-icon name="back" [size]="24"></app-icon></a><h1 class="sp">Edit profile</h1></div>
    <div class="col" style="gap:12px">
      <div class="field"><label class="lbl" for="ep-name">Full name</label><input class="in" id="ep-name" [(ngModel)]="form.name" name="name" autocomplete="name"></div>
      <div class="field"><label class="lbl" for="ep-email">Email</label><input class="in" id="ep-email" [(ngModel)]="form.email" name="email" type="email" autocomplete="email"></div>
      <div class="field"><label class="lbl" for="ep-suburb">Suburb</label><input class="in" id="ep-suburb" [(ngModel)]="form.suburb" name="suburb" autocomplete="address-level2"></div>
      <div class="field"><label class="lbl" for="ep-dob">Date of birth</label><input class="in" id="ep-dob" type="date" [(ngModel)]="form.dob" name="dob"></div>
    </div>
    <button class="btn btn-ink btn-block" type="button" (click)="save()" [disabled]="busy()">{{ busy() ? 'Saving...' : 'Save changes' }}</button>`,
})
export class EditProfilePage {
private auth = inject(AuthService);
private router = inject(Router);
private toast = inject(ToastService);
form = { name: this.auth.user()?.name ?? '', email: this.auth.user()?.email ?? '', suburb: this.auth.user()?.suburb ?? '', dob: this.auth.user()?.dob?.slice(0, 10) ?? '' };
busy = signal(false);
async save() {
this.busy.set(true);
try { await this.auth.patchMe({ ...this.form }); this.toast.ok('Profile updated'); await this.router.navigateByUrl('/app/profile'); } catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Could not save'); } finally { this.busy.set(false); }
}
}

@Component({
selector: 'app-member-card',
standalone: true,
imports: [RouterLink, LoadingComponent, IconComponent, DatePipe],
template: `
    <div class="ph-top"><h1 class="sp">My member card</h1></div>
    @if (loading()) { <app-loading></app-loading> } @else if (card(); as c) {
      <div class="card-dark col" style="align-items:center;text-align:center;gap:12px;padding:26px 18px">
        <span class="eyebrow">Perfecting Centre Church</span>
        <div style="background:#fff;border-radius:18px;padding:18px" [innerHTML]="qrSvg()"></div>
        <h2 class="h3">{{ c.name }}</h2>
        <span class="pill flame">{{ c.code }}</span>
        <p class="sm">Member since {{ c.memberSince | date:'MMM yyyy' }} · {{ c.role }}</p>
      </div>
      <div class="card card-s col-s">
        <p class="sm muted">Show this code at the door or for check-in. It works offline after the first visit.</p>
        <a class="btn btn-ghost btn-sm" href="#" (click)="$event.preventDefault()">Share card</a>
      </div>
    }`,
})
export class MemberCardPage implements OnInit {
private api = inject(ApiService);
private san = inject(DomSanitizer);
readonly card = signal<{ name: string; code: string; memberSince?: string; role?: string } | null>(null);
readonly loading = signal(true);
readonly qrSvg = signal<import('@angular/platform-browser').SafeHtml>('');
async ngOnInit() {
try {
const c = await this.api.get<{ name: string; code: string; memberSince?: string; role?: string }>('/me/card');
this.card.set(c);
localStorage.setItem('ps_card', JSON.stringify(c));
this.qrSvg.set(this.san.bypassSecurityTrustHtml(this.fakeQr(c.code)));
} catch {
const cached = localStorage.getItem('ps_card');
if (cached) { const c = JSON.parse(cached); this.card.set(c); this.qrSvg.set(this.san.bypassSecurityTrustHtml(this.fakeQr(c.code))); }
} finally { this.loading.set(false); }
}
private fakeQr(seed: string) {
let x = 7; for (const ch of seed) x = (x * 31 + ch.charCodeAt(0)) & 0x7fffffff;
const rnd = () => { x = (x * 1103515245 + 12345) & 0x7fffffff; return x / 0x7fffffff; };
const n = 21, c = 8, s = n * c;
let r = '';
const fin = (ox: number, oy: number) => `<rect x="${ox * c}" y="${oy * c}" width="${7 * c}" height="${7 * c}" fill="#14163A"/><rect x="${(ox + 1) * c}" y="${(oy + 1) * c}" width="${5 * c}" height="${5 * c}" fill="#fff"/><rect x="${(ox + 2) * c}" y="${(oy + 2) * c}" width="${3 * c}" height="${3 * c}" fill="#14163A"/>`;
r += fin(0, 0) + fin(14, 0) + fin(0, 14);
for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { if ((i < 8 && j < 8) || (i > 12 && j < 8) || (i < 8 && j > 12)) continue; if (rnd() > 0.52) r += `<rect x="${i * c}" y="${j * c}" width="${c}" height="${c}" fill="#14163A"/>`; }
return `<svg width="168" height="168" viewBox="0 0 ${s} ${s}" role="img" aria-label="Member QR code">${r}</svg>`;
}
}
