import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { DatePipe, DecimalPipe, NgClass } from '@angular/common';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { IconComponent } from '../core/icons';
import { ToastService } from '../core/toast.service';
import { LoadingComponent, EmptyComponent, AvatarComponent } from '../ui/shared';
import { AdminHeadComponent, AdminTableComponent, AdminFormComponent } from './admin-kit';

/* =================== Dashboard =================== */
@Component({
selector: 'app-admin-dash',
standalone: true,
imports: [RouterLink, LoadingComponent, IconComponent, AdminHeadComponent, DatePipe, DecimalPipe, NgClass],
template: `
    <app-adm-head title="Dashboard" [sample]="false"><a class="btn btn-ghost btn-sm" routerLink="/admin/reports"><app-icon name="chart" [size]="16"></app-icon>Reports</a><a class="btn btn-flame btn-sm" routerLink="/admin/add-member"><app-icon name="plus" [size]="16"></app-icon>Add member</a></app-adm-head>
    @if (loading()) { <app-loading></app-loading> } @else if (d(); as x) {
      <div class="g4">
        <div class="stat"><span class="lab">Members</span><span class="num">{{ x.counts.members }}</span></div>
        <div class="stat"><span class="lab">New visitors</span><span class="num">{{ x.counts.newVisitors }}</span></div>
        <div class="stat"><span class="lab">Upcoming events</span><span class="num">{{ x.counts.upcoming }}</span></div>
        <div class="stat"><span class="lab">Kids checked in today</span><span class="num">{{ x.counts.kidsToday }}</span></div>
        <div class="stat"><span class="lab">Prayer requests to review</span><span class="num">{{ x.counts.prayers }}</span></div>
        <div class="stat"><span class="lab">Open care requests</span><span class="num">{{ x.counts.care }}</span></div>
        <div class="stat"><span class="lab">New volunteer applications</span><span class="num">{{ x.counts.volunteers }}</span></div>
        <div class="stat"><span class="lab">Inbox waiting</span><span class="num">{{ x.counts.unreadInbox }}</span></div>
      </div>
      <div class="g2">
        <div class="card col-s"><h2 class="h3">Giving this month</h2><div class="row"><div class="stat" style="flex:1"><span class="lab">Income</span><span class="num">R {{ x.finance.income | number:'1.0-0' }}</span></div><div class="stat" style="flex:1"><span class="lab">Expenses</span><span class="num">R {{ x.finance.expense | number:'1.0-0' }}</span></div></div></div>
        <div class="card col-s"><h2 class="h3">Next event</h2>@if (x.nextEvent) { <p class="b">{{ x.nextEvent.title }}</p><p class="sm muted">{{ x.nextEvent.start | date:'EEE d MMM, HH:mm' }} · {{ x.nextEvent.place }}</p><a class="btn btn-ghost btn-sm" routerLink="/admin/admin-events">Manage events</a> } @else { <p class="sm muted">Nothing scheduled.</p> }</div>
        <div class="card col-s"><h2 class="h3">Upcoming birthdays</h2>@for (b of x.birthdays; track b.name) { <div class="li" style="padding:8px 0"><span class="sp">{{ b.name }}</span><span class="sm muted">{{ b.date | date:'d MMM' }}</span></div> } @if (!x.birthdays.length) { <p class="sm muted">No birthdays in the next 2 weeks.</p> }</div>
        <div class="card col-s"><h2 class="h3">Latest messages</h2>@for (m of x.latestInbox; track m.id) { <div class="li" style="padding:8px 0"><span class="sp"><strong>{{ m.name }}</strong> · {{ m.subject }}</span><span class="pill" [class.warn]="m.status === 'new'">{{ m.status }}</span></div> } @if (!x.latestInbox.length) { <p class="sm muted">No messages yet.</p> }<a class="btn btn-ghost btn-sm" routerLink="/admin/inbox">Open inbox</a></div>
      </div>
    }`,
})
export class AdminDashPage implements OnInit {
private api = inject(ApiService);
readonly d = signal<{ counts: { members: number; newVisitors: number; upcoming: number; kidsToday: number; prayers: number; care: number; volunteers: number; unreadInbox: number }; finance: { income: number; expense: number }; nextEvent: { id: string; title: string; start: string; place?: string } | null; birthdays: { name: string; date: string }[]; latestInbox: { id: string; name?: string; subject?: string; status: string }[] } | null>(null);
readonly loading = signal(true);
async ngOnInit() { try { this.d.set(await this.api.get('/admin/dashboard')); } finally { this.loading.set(false); } }
}

/* =================== Members =================== */
@Component({
selector: 'app-members',
standalone: true,
imports: [RouterLink, FormsModule, LoadingComponent, EmptyComponent, AvatarComponent, AdminHeadComponent, IconComponent, NgClass],
template: `
    <app-adm-head title="Members"><a class="btn btn-ghost btn-sm" href="/api/v1/admin/export/users.csv" target="_blank" rel="noopener"><app-icon name="down" [size]="16"></app-icon>Export CSV</a><a class="btn btn-flame btn-sm" routerLink="/admin/add-member"><app-icon name="plus" [size]="16"></app-icon>Add member</a></app-adm-head>
    <div class="card col" style="gap:14px;padding:18px">
      <div class="row-s">
        <input class="in" style="max-width:280px" type="search" [(ngModel)]="q" name="q" placeholder="Search name, email or cell" (keyup.enter)="load()" aria-label="Search members">
        <select class="sel" style="max-width:180px" [(ngModel)]="role" name="role" (change)="load()" aria-label="Filter role"><option value="">All roles</option><option value="pastor">Pastor</option><option value="admin">Admin</option><option value="secretary">Secretary</option><option value="treasurer">Treasurer</option><option value="leader">Leader</option><option value="media">Media</option><option value="member">Member</option><option value="visitor">Visitor</option></select>
        <button class="btn btn-ghost btn-sm" type="button" (click)="load()">Search</button>
      </div>
      @if (loading()) { <app-loading></app-loading> }
      @else if (items().length === 0) { <app-empty icon="users" title="No members found" text="Try another search."></app-empty> }
      @else {
        <div class="tblwrap"><table class="tbl"><thead><tr><th>Name</th><th>Cell</th><th>Email</th><th>Role</th><th>Status</th><th>Area</th></tr></thead>
          <tbody>@for (u of items(); track u.id) {
            <tr><td><a [routerLink]="['/admin/member-detail', u.id]" style="text-decoration:none;color:inherit;display:flex;align-items:center;gap:10px"><app-avatar [name]="u.name"></app-avatar><span class="b">{{ u.name }}</span></a></td><td>{{ u.cell }}</td><td>{{ u.email || '-' }}</td><td><span class="pill">{{ u.role }}</span></td><td><span class="pill" [class.ok]="u.status === 'member' || u.status === 'leader'" [class.warn]="u.status === 'new'">{{ u.status }}</span></td><td>{{ u.suburb || '-' }}</td></tr>
          }</tbody></table></div>
        <span class="sm muted">{{ total() }} members</span>
      }
    </div>`,
})
export class MembersPage implements OnInit {
private api = inject(ApiService);
readonly items = signal<{ id: string; name: string; cell: string; email?: string; role: string; status: string; suburb?: string }[]>([]);
readonly total = signal(0);
readonly loading = signal(true);
q = ''; role = '';
ngOnInit() { void this.load(); }
async load() {
this.loading.set(true);
try {
const r = await this.api.get<{ items: { id: string; name: string; cell: string; email?: string; role: string; status: string; suburb?: string }[]; total: number }>(`/admin/users?q=${encodeURIComponent(this.q.trim())}${this.role ? '&role=' + this.role : ''}`);
this.items.set(r.items); this.total.set(r.total);
} finally { this.loading.set(false); }
}
}

@Component({
selector: 'app-member-detail',
standalone: true,
imports: [RouterLink, FormsModule, LoadingComponent, AvatarComponent, AdminHeadComponent, DatePipe],
template: `
    <app-adm-head [title]="'Member profile'" [sample]="false"><a class="btn btn-ghost btn-sm" routerLink="/admin/members">Back to members</a></app-adm-head>
    @if (loading()) { <app-loading></app-loading> } @else if (u(); as x) {
      <div class="split">
        <div class="main card col">
          <div class="row"><app-avatar [name]="x.name" [large]="true"></app-avatar><div class="sp"><h2 class="h3">{{ x.name }}</h2><p class="sm muted">{{ x.cell }} · {{ x.email || 'no email' }}</p><p class="sm muted">Member since {{ x.memberSince | date:'MMM yyyy' }} · {{ x.suburb }}</p></div></div>
          <div class="fgrid">
            <div class="field"><label class="lbl" for="md-name">Name</label><input class="in" id="md-name" [(ngModel)]="form.name" name="name"></div>
            <div class="field"><label class="lbl" for="md-email">Email</label><input class="in" id="md-email" [(ngModel)]="form.email" name="email"></div>
            <div class="field"><label class="lbl" for="md-role">Role</label><select class="sel" id="md-role" [(ngModel)]="form.role" name="role"><option value="pastor">Pastor</option><option value="admin">Admin</option><option value="secretary">Secretary</option><option value="treasurer">Treasurer</option><option value="leader">Leader</option><option value="media">Media</option><option value="member">Member</option><option value="visitor">Visitor</option></select></div>
            <div class="field"><label class="lbl" for="md-status">Status</label><select class="sel" id="md-status" [(ngModel)]="form.status" name="status"><option value="visitor">Visitor</option><option value="new">New</option><option value="member">Member</option><option value="leader">Leader</option><option value="inactive">Inactive</option></select></div>
            <div class="field"><label class="lbl" for="md-sub">Suburb</label><input class="in" id="md-sub" [(ngModel)]="form.suburb" name="suburb"></div>
            <div class="field"><label class="lbl" for="md-addr">Address</label><input class="in" id="md-addr" [(ngModel)]="form.address" name="address"></div>
          </div>
          <div class="row-s"><button class="btn btn-flame" type="button" (click)="save()" [disabled]="busy()">{{ busy() ? 'Saving...' : 'Save changes' }}</button><button class="btn btn-ghost" type="button" (click)="resetPw()">Reset password</button></div>
        </div>
        <aside class="side card col-s">
          <h3 class="h4">Account</h3>
          <span class="pill">{{ x.role }}</span>
          <p class="sm muted">Cell: {{ x.cell }}</p>
          <p class="sm muted">Directory consent: {{ x.consent?.directory ? 'Yes' : 'No' }}</p>
          <p class="sm muted">Photos consent: {{ x.consent?.photos ? 'Yes' : 'No' }}</p>
          <p class="sm muted">Two-step: {{ x.twoFA?.enabled ? 'On' : 'Off' }}</p>
          <p class="sm muted">Last login: {{ x.lastLoginAt ? (x.lastLoginAt | date:'d MMM, HH:mm') : 'Never' }}</p>
          <button class="btn btn-ghost btn-sm" type="button" (click)="remove()">Delete member (POPIA)</button>
        </aside>
      </div>
    }`,
})
export class MemberDetailPage implements OnInit {
private api = inject(ApiService);
private route = inject(ActivatedRoute);
private router = inject(Router);
private toast = inject(ToastService);
readonly u = signal<{ id: string; name: string; cell: string; email?: string; role: string; status: string; suburb?: string; address?: string; memberSince?: string; consent?: { directory?: boolean; photos?: boolean }; twoFA?: { enabled: boolean }; lastLoginAt?: string } | null>(null);
readonly loading = signal(true);
readonly busy = signal(false);
form = { name: '', email: '', role: 'member', status: 'member', suburb: '', address: '' };
async ngOnInit() {
try {
const u = await this.api.get<{ id: string; name: string; cell: string; email?: string; role: string; status: string; suburb?: string; address?: string; memberSince?: string; consent?: { directory?: boolean; photos?: boolean }; twoFA?: { enabled: boolean }; lastLoginAt?: string }>('/admin/users/' + this.route.snapshot.paramMap.get('id'));
this.u.set(u);
this.form = { name: u.name, email: u.email ?? '', role: u.role, status: u.status, suburb: u.suburb ?? '', address: u.address ?? '' };
} catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Could not load member'); await this.router.navigateByUrl('/admin/members'); } finally { this.loading.set(false); }
}
async save() {
this.busy.set(true);
try { const u = await this.api.patch<{ id: string; name: string; cell: string; email?: string; role: string; status: string; suburb?: string; address?: string; memberSince?: string; consent?: { directory?: boolean; photos?: boolean }; twoFA?: { enabled: boolean }; lastLoginAt?: string }>('/admin/users/' + this.u()!.id, this.form); this.u.set(u); this.toast.ok('Saved'); } catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Could not save'); } finally { this.busy.set(false); }
}
async resetPw() { try { const r = await this.api.post<{ tempPassword: string }>(`/admin/users/${this.u()!.id}/reset-password`); prompt('Temporary password. Copy it now, it is shown only once:', r.tempPassword); } catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Could not reset'); } }
async remove() { if (!confirm('Delete this member and their personal data? Attendance counts are kept anonymously.')) return; try { await this.api.del('/admin/users/' + this.u()!.id); this.toast.ok('Member deleted'); await this.router.navigateByUrl('/admin/members'); } catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Could not delete'); } }
}

@Component({
selector: 'app-add-member',
standalone: true,
imports: [RouterLink, FormsModule, AdminHeadComponent, AdminFormComponent],
template: `
    <app-adm-head title="Add member" [sample]="false"><a class="btn btn-ghost btn-sm" routerLink="/admin/members">Back</a></app-adm-head>
    <app-adm-form submitLabel="Create member" endpoint="/admin/users" [payload]="payload" [afterSave]="done">
      <div class="fgrid">
        <div class="field"><label class="lbl" for="am-name">Full name</label><input class="in" id="am-name" [(ngModel)]="form.name" name="name" autocomplete="off"></div>
        <div class="field"><label class="lbl" for="am-cell">Cell number</label><input class="in" id="am-cell" [(ngModel)]="form.cell" name="cell" type="tel" autocomplete="off"></div>
        <div class="field"><label class="lbl" for="am-email">Email</label><input class="in" id="am-email" [(ngModel)]="form.email" name="email" type="email" autocomplete="off"></div>
        <div class="field"><label class="lbl" for="am-role">Role</label><select class="sel" id="am-role" [(ngModel)]="form.role" name="role"><option value="member">Member</option><option value="leader">Leader</option><option value="media">Media</option><option value="secretary">Secretary</option><option value="treasurer">Treasurer</option><option value="admin">Admin</option><option value="pastor">Pastor</option></select></div>
        <div class="field"><label class="lbl" for="am-status">Status</label><select class="sel" id="am-status" [(ngModel)]="form.status" name="status"><option value="member">Member</option><option value="new">New</option><option value="leader">Leader</option><option value="visitor">Visitor</option></select></div>
        <div class="field"><label class="lbl" for="am-sub">Suburb</label><input class="in" id="am-sub" [(ngModel)]="form.suburb" name="suburb"></div>
      </div>
      <p class="sm muted">A temporary password is created and shown once, so you can share it with the member.</p>
    </app-adm-form>`,
})
export class AddMemberPage {
private router = inject(Router);
form = { name: '', cell: '', email: '', role: 'member', status: 'member', suburb: '' };
payload = () => ({ ...this.form, email: this.form.email || undefined });
done = (result?: unknown) => {
  const temp = (result as { tempPassword?: string } | undefined)?.tempPassword;
  if (temp) prompt('Temporary password. Copy it now, it is shown only once:', temp);
  void this.router.navigateByUrl('/admin/members');
};
}

/* =================== Visitors =================== */
@Component({
selector: 'app-visitors',
standalone: true,
imports: [RouterLink, FormsModule, LoadingComponent, EmptyComponent, AdminHeadComponent, IconComponent, DatePipe, NgClass],
template: `
    <app-adm-head title="Visitors"><a class="btn btn-flame btn-sm" routerLink="/admin/visitor-detail"><app-icon name="plus" [size]="16"></app-icon>Add visitor</a></app-adm-head>
    <div class="card col" style="gap:14px;padding:18px">
      <div class="row-s">
        <select class="sel" style="max-width:200px" [(ngModel)]="stage" name="stage" (change)="load()" aria-label="Filter stage"><option value="">All stages</option><option value="new">New</option><option value="contacted">Contacted</option><option value="visited">Visited</option><option value="joined">Joined</option></select>
        <button class="btn btn-ghost btn-sm" type="button" (click)="load()">Refresh</button>
      </div>
      @if (loading()) { <app-loading></app-loading> } @else if (items().length === 0) { <app-empty icon="user" title="No visitors yet" text="Visitor requests from the website appear here."></app-empty> } @else {
        <div class="tblwrap"><table class="tbl"><thead><tr><th>Name</th><th>Cell</th><th>Area</th><th>Source</th><th>Stage</th><th>Next follow-up</th><th></th></tr></thead>
          <tbody>@for (v of items(); track v._id) {
            <tr><td class="b">{{ v.name }}</td><td>{{ v.cell }}</td><td>{{ v.area || '-' }}</td><td>{{ v.source || '-' }}</td><td><span class="pill" [class.warn]="v.stage === 'new'" [class.ok]="v.stage === 'joined'">{{ v.stage }}</span></td><td>{{ v.nextFollowUp ? (v.nextFollowUp | date:'d MMM') : '-' }}</td><td><a class="btn btn-ghost btn-sm" [routerLink]="['/admin/visitor-detail']" [queryParams]="{ id: v._id }">Open</a></td></tr>
          }</tbody></table></div>
      }
    </div>`,
})
export class VisitorsPage implements OnInit {
private api = inject(ApiService);
readonly items = signal<{ _id: string; name: string; cell: string; area?: string; source?: string; stage: string; nextFollowUp?: string }[]>([]);
readonly loading = signal(true);
stage = '';
ngOnInit() { void this.load(); }
async load() {
this.loading.set(true);
try { const r = await this.api.get<{ items: { _id: string; name: string; cell: string; area?: string; source?: string; stage: string; nextFollowUp?: string }[] }>(`/admin/visitors${this.stage ? '?stage=' + this.stage : ''}`); this.items.set(r.items); } finally { this.loading.set(false); }
}
}

@Component({
selector: 'app-visitor-detail',
standalone: true,
imports: [RouterLink, FormsModule, LoadingComponent, AdminHeadComponent, AdminFormComponent, DatePipe],
template: `
    <app-adm-head title="Visitor profile" [sample]="false"><a class="btn btn-ghost btn-sm" routerLink="/admin/visitors">Back to visitors</a></app-adm-head>
    <div class="split">
      <div class="main card col">
        <div class="fgrid">
          <div class="field"><label class="lbl" for="vd-name">Name</label><input class="in" id="vd-name" [(ngModel)]="form.name" name="name"></div>
          <div class="field"><label class="lbl" for="vd-cell">Cell</label><input class="in" id="vd-cell" [(ngModel)]="form.cell" name="cell" type="tel"></div>
          <div class="field"><label class="lbl" for="vd-email">Email</label><input class="in" id="vd-email" [(ngModel)]="form.email" name="email" type="email"></div>
          <div class="field"><label class="lbl" for="vd-area">Area</label><input class="in" id="vd-area" [(ngModel)]="form.area" name="area"></div>
          <div class="field"><label class="lbl" for="vd-stage">Stage</label><select class="sel" id="vd-stage" [(ngModel)]="form.stage" name="stage"><option value="new">New</option><option value="contacted">Contacted</option><option value="visited">Visited</option><option value="joined">Joined</option></select></div>
          <div class="field"><label class="lbl" for="vd-next">Next follow-up</label><input class="in" id="vd-next" type="date" [(ngModel)]="form.nextFollowUp" name="nextFollowUp"></div>
        </div>
        <div class="field"><label class="lbl" for="vd-notes">Notes</label><textarea class="ta" id="vd-notes" [(ngModel)]="form.notes" name="notes"></textarea></div>
        <div class="row-s">@if (id()) { <button class="btn btn-flame" type="button" (click)="save()" [disabled]="busy()">{{ busy() ? 'Saving...' : 'Save' }}</button> } @else { <button class="btn btn-flame" type="button" (click)="create()" [disabled]="busy()">Create visitor</button> }</div>
      </div>
      <aside class="side card col-s">
        <h3 class="h4">Follow-up log</h3>
        @if (id()) {
          <div class="field"><label class="lbl" for="vd-cnote">Add contact note</label><input class="in" id="vd-cnote" [(ngModel)]="contactNote" name="contactNote" placeholder="e.g. Called, coming Sunday"></div>
          <button class="btn btn-ink btn-sm" type="button" (click)="addContact()">Log contact</button>
          @for (c of contacts(); track $index) { <div class="li" style="padding:8px 0;align-items:flex-start"><span class="sp"><span class="b">{{ c.how }}</span> · {{ c.notes || c.outcome }}</span><span class="xs muted">{{ c.at | date:'d MMM' }}</span></div> }
          @if (!contacts().length) { <p class="sm muted">No contacts logged yet.</p> }
        } @else { <p class="sm muted">Save the visitor first to log contacts.</p> }
      </aside>
    </div>`,
})
export class VisitorDetailPage implements OnInit {
private api = inject(ApiService);
private route = inject(ActivatedRoute);
private router = inject(Router);
private toast = inject(ToastService);
readonly id = signal('');
readonly contacts = signal<{ at: string; how?: string; notes?: string; outcome?: string }[]>([]);
readonly busy = signal(false);
form = { name: '', cell: '', email: '', area: '', stage: 'new', nextFollowUp: '', notes: '' };
contactNote = '';
async ngOnInit() {
const id = this.route.snapshot.queryParamMap.get('id') ?? '';
this.id.set(id);
if (id) {
try {
const v = await this.api.get<{ name: string; cell: string; email?: string; area?: string; stage: string; nextFollowUp?: string; notes?: string; contacts?: { at: string; how?: string; notes?: string; outcome?: string }[] }>(`/admin/visitors/${id}`);
this.form = { name: v.name, cell: v.cell, email: v.email ?? '', area: v.area ?? '', stage: v.stage, nextFollowUp: v.nextFollowUp?.slice(0, 10) ?? '', notes: v.notes ?? '' };
this.contacts.set(v.contacts ?? []);
} catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Could not load visitor'); }
}
}
async save() {
this.busy.set(true);
try { await this.api.patch(`/admin/visitors/${this.id()}`, { ...this.form, email: this.form.email || undefined, nextFollowUp: this.form.nextFollowUp || undefined }); this.toast.ok('Saved'); } catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Could not save'); } finally { this.busy.set(false); }
}
async create() {
this.busy.set(true);
try {
const v = await this.api.post<{ _id: string }>('/admin/visitors', { name: this.form.name, cell: this.form.cell, email: this.form.email || undefined, area: this.form.area, notes: this.form.notes });
this.toast.ok('Visitor created');
await this.router.navigate(['/admin/visitor-detail'], { queryParams: { id: v._id } });
} catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Could not create'); } finally { this.busy.set(false); }
}
async addContact() {
if (!this.contactNote.trim()) return;
try { const v = await this.api.post<{ contacts?: { at: string; how?: string; notes?: string; outcome?: string }[] }>(`/admin/visitors/${this.id()}/contact`, { how: 'note', notes: this.contactNote }); this.contacts.set(v.contacts ?? []); this.contactNote = ''; this.toast.ok('Contact logged'); } catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Could not log'); }
}
}

/* =================== Attendance =================== */
@Component({
selector: 'app-attendance',
standalone: true,
imports: [FormsModule, LoadingComponent, EmptyComponent, AdminHeadComponent, AdminFormComponent, DatePipe],
template: `
    <app-adm-head title="Attendance"><button class="btn btn-flame btn-sm" type="button" (click)="showForm.set(!showForm())">Record attendance</button></app-adm-head>
    @if (showForm()) {
      <app-adm-form submitLabel="Save" endpoint="/admin/attendance" [payload]="payload" [afterSave]="afterAdd">
        <div class="fgrid">
          <div class="field"><label class="lbl" for="at-date">Date</label><input class="in" id="at-date" type="date" [(ngModel)]="form.date" name="date"></div>
          <div class="field"><label class="lbl" for="at-type">Type</label><select class="sel" id="at-type" [(ngModel)]="form.type" name="type"><option value="adult">Adults</option><option value="child">Children</option><option value="visitor">Visitors</option></select></div>
          <div class="field"><label class="lbl" for="at-count">How many?</label><input class="in" id="at-count" type="number" min="1" [(ngModel)]="form.count" name="count"></div>
          <div class="field"><label class="lbl" for="at-label">Service</label><input class="in" id="at-label" [(ngModel)]="form.label" name="label" placeholder="e.g. Sunday service"></div>
        </div>
      </app-adm-form>
    }
    @if (loading()) { <app-loading></app-loading> } @else if (rows().length === 0) { <app-empty icon="qr" title="No attendance recorded" text="Record your first service attendance."></app-empty> } @else {
      <div class="card" style="padding:18px"><div class="tblwrap"><table class="tbl"><thead><tr><th>Date</th><th>Adults</th><th>Children</th><th>Visitors</th><th>Total</th></tr></thead><tbody>
        @for (r of rows(); track r.date) { <tr><td class="b">{{ r.date | date:'EEE d MMM' }}</td><td>{{ r.adults }}</td><td>{{ r.children }}</td><td>{{ r.visitors }}</td><td><strong>{{ r.total }}</strong></td></tr> }
      </tbody></table></div></div>
    }`,
})
export class AttendancePage implements OnInit {
private api = inject(ApiService);
private toast = inject(ToastService);
readonly rows = signal<{ date: string; adults: number; children: number; visitors: number; total: number }[]>([]);
readonly loading = signal(true);
readonly showForm = signal(false);
form = { date: new Date().toISOString().slice(0, 10), type: 'adult', count: 50, label: 'Sunday service' };
payload = () => ({ ...this.form, count: Number(this.form.count) || 1 });
async ngOnInit() { await this.load(); }
async load() { this.loading.set(true); try { this.rows.set(await this.api.get('/admin/attendance')); } finally { this.loading.set(false); } }
afterAdd = () => { this.showForm.set(false); this.toast.ok('Attendance saved'); void this.load(); };
}

/* =================== Kids station + classes =================== */
@Component({
selector: 'app-kids-station',
standalone: true,
imports: [FormsModule, LoadingComponent, EmptyComponent, AdminHeadComponent],
template: `
    <app-adm-head title="Kids check-in station"><a class="btn btn-ghost btn-sm" href="/admin/kids-classes">Kids classes</a></app-adm-head>
    <div class="g2">
      <div class="card col-s">
        <h2 class="h3">Check in a child</h2>
        <div class="fgrid">
          <div class="field"><label class="lbl" for="ks-name">Child's name</label><input class="in" id="ks-name" [(ngModel)]="form.childName" name="childName" autocomplete="off"></div>
          <div class="field"><label class="lbl" for="ks-sur">Surname</label><input class="in" id="ks-sur" [(ngModel)]="form.surname" name="surname"></div>
          <div class="field"><label class="lbl" for="ks-class">Class</label><select class="sel" id="ks-class" [(ngModel)]="form.classId" name="classId"><option value="">Choose</option>@for (c of classes(); track c._id) { <option [value]="c._id">{{ c.name }} ({{ c.present }} / {{ c.ratio || '-' }})</option> }</select></div>
          <div class="field"><label class="lbl" for="ks-all">Allergies</label><input class="in" id="ks-all" [(ngModel)]="form.allergies" name="allergies"></div>
        </div>
        <div class="row-s"><button class="btn btn-flame" type="button" (click)="checkin()" [disabled]="busy()">Check in &amp; print label</button></div>
        @if (last(); as l) { <div class="card-s" style="background:var(--infobg);color:var(--indigo)"><strong>{{ l.childName }}</strong> · {{ l.className }} · code <strong style="font-size:20px;letter-spacing:.1em">{{ l.code }}</strong></div> }
      </div>
      <div class="card col-s">
        <h2 class="h3">Checked in today</h2>
        @if (loading()) { <app-loading></app-loading> } @else if (list().length === 0) { <app-empty icon="users" title="No children checked in" text="Checked-in children appear here."></app-empty> } @else {
          @for (k of list(); track k.id) { <div class="li" style="padding:8px 0"><span class="sp"><span class="b">{{ k.childName }} {{ k.surname }}</span> <span class="sm muted">· {{ k.className }}</span>@if (k.allergies) { <span class="pill bad" style="margin-left:6px">{{ k.allergies }}</span> }</span><span class="pill">{{ k.code }}</span></div> }
        }
        <div class="field" style="margin-top:8px"><label class="lbl" for="ks-out">Check out with code</label>
          <div class="row-s"><input class="in" id="ks-out" [(ngModel)]="outCode" name="outCode" placeholder="4-digit code"><button class="btn btn-ink btn-sm" type="button" (click)="checkout()">Check out</button></div>
        </div>
      </div>
    </div>`,
})
export class KidsStationPage implements OnInit {
private api = inject(ApiService);
private toast = inject(ToastService);
readonly classes = signal<{ _id: string; name: string; present: number; ratio?: number }[]>([]);
readonly list = signal<{ id: string; childName?: string; surname?: string; allergies?: string; className?: string; code: string }[]>([]);
readonly last = signal<{ childName: string; className: string; code: string } | null>(null);
readonly loading = signal(true);
readonly busy = signal(false);
form = { childName: '', surname: '', classId: '', allergies: '' };
outCode = '';
ngOnInit() { void this.load(); }
async load() {
this.loading.set(true);
try {
const [c, k] = await Promise.all([this.api.get<{ _id: string; name: string; present: number; ratio?: number }[]>('/admin/kids-classes'), this.api.get<{ id: string; childName?: string; surname?: string; allergies?: string; className?: string; code: string }[]>('/admin/kids/checkins')]);
this.classes.set(c); this.list.set(k);
} finally { this.loading.set(false); }
}
async checkin() {
if (this.form.childName.trim().length < 2) return;
this.busy.set(true);
try {
const r = await this.api.post<{ childName: string; className: string; code: string }>('/admin/kids/checkin', { ...this.form, classId: this.form.classId || undefined });
this.last.set(r);
this.form = { childName: '', surname: '', classId: this.form.classId, allergies: '' };
this.toast.ok('Checked in');
await this.load();
} catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Could not check in'); } finally { this.busy.set(false); }
}
async checkout() {
if (!this.outCode.trim()) return;
try { const r = await this.api.post<{ childName?: string }>('/admin/kids/checkout', { code: this.outCode.trim() }); this.toast.ok(`${r.childName ?? 'Child'} checked out`); this.outCode = ''; await this.load(); } catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Code not found'); }
}
}

@Component({
selector: 'app-kids-classes',
standalone: true,
imports: [FormsModule, AdminHeadComponent, AdminFormComponent, RouterLink, EmptyComponent],
template: `
    <app-adm-head title="Kids classes" [sample]="false"><a class="btn btn-ghost btn-sm" routerLink="/admin/kids-station">Check-in station</a></app-adm-head>
    <div class="g3">@for (c of classes(); track c._id) { <div class="card col-s"><h3 class="h4">{{ c.name }}</h3><p class="sm muted">Ages {{ c.ages }} · {{ c.room }}</p><p class="sm muted">Present today: {{ c.present }} · ratio {{ c.ratio || '-' }}</p></div> }</div>
    <app-adm-form submitLabel="Add class" endpoint="/admin/kids-classes" [payload]="payload" [afterSave]="load">
      <h3 class="h4">Add a class</h3>
      <div class="fgrid">
        <div class="field"><label class="lbl" for="kc-name">Name</label><input class="in" id="kc-name" [(ngModel)]="form.name" name="name"></div>
        <div class="field"><label class="lbl" for="kc-ages">Ages</label><input class="in" id="kc-ages" [(ngModel)]="form.ages" name="ages" placeholder="e.g. 5-7"></div>
        <div class="field"><label class="lbl" for="kc-room">Room</label><input class="in" id="kc-room" [(ngModel)]="form.room" name="room"></div>
        <div class="field"><label class="lbl" for="kc-ratio">Child ratio limit</label><input class="in" id="kc-ratio" type="number" min="1" [(ngModel)]="form.ratio" name="ratio"></div>
      </div>
    </app-adm-form>`,
})
export class KidsClassesPage implements OnInit {
private api = inject(ApiService);
readonly classes = signal<{ _id: string; name: string; ages?: string; room?: string; present: number; ratio?: number }[]>([]);
form = { name: '', ages: '', room: '', ratio: 10 };
payload = () => ({ ...this.form, ratio: Number(this.form.ratio) || undefined });
ngOnInit() { void this.load(); }
async load() { try { this.classes.set(await this.api.get('/admin/kids-classes')); } catch { /* ignore */ } }
done = () => { void this.load(); };
}

/* =================== Rosters =================== */
@Component({
selector: 'app-rosters',
standalone: true,
imports: [RouterLink, LoadingComponent, EmptyComponent, AdminHeadComponent, AdminFormComponent, DatePipe, FormsModule, NgClass],
template: `
    <app-adm-head title="Rosters"><a class="btn btn-ghost btn-sm" routerLink="/admin/roles">Find a member</a></app-adm-head>
    <app-adm-form submitLabel="Add to roster" endpoint="/admin/rosters" [payload]="payload" [afterSave]="load">
      <h3 class="h4">Add someone to a team</h3>
      <div class="fgrid">
        <div class="field"><label class="lbl" for="ro-team">Team</label><input class="in" id="ro-team" [(ngModel)]="form.team" name="team" placeholder="e.g. Ushers"></div>
        <div class="field"><label class="lbl" for="ro-date">Date</label><input class="in" id="ro-date" type="date" [(ngModel)]="form.date" name="date"></div>
        <div class="field"><label class="lbl" for="ro-user">Member ID</label><input class="in" id="ro-user" [(ngModel)]="form.userId" name="userId" placeholder="Paste member ID from Members"></div>
        <div class="field"><label class="lbl" for="ro-note">Note</label><input class="in" id="ro-note" [(ngModel)]="form.note" name="note"></div>
      </div>
    </app-adm-form>
    @if (loading()) { <app-loading></app-loading> } @else if (items().length === 0) { <app-empty icon="list" title="No roster entries" text="Add people to teams above."></app-empty> } @else {
      <div class="card" style="padding:18px"><div class="tblwrap"><table class="tbl"><thead><tr><th>Date</th><th>Team</th><th>Member</th><th>Status</th><th></th></tr></thead><tbody>
        @for (r of items(); track r.id) { <tr><td>{{ r.date | date:'EEE d MMM' }}</td><td class="b">{{ r.team }}</td><td>{{ r.name }}</td><td><span class="pill" [class.ok]="r.status === 'confirmed'" [class.warn]="r.status === 'pending'">{{ r.status }}</span></td><td><button class="btn btn-ghost btn-sm" type="button" (click)="confirm(r.id)">Confirm</button></td></tr> }
      </tbody></table></div></div>
    }`,
})
export class RostersPage implements OnInit {
private api = inject(ApiService);
readonly items = signal<{ id: string; team: string; date: string; name: string; status: string }[]>([]);
readonly loading = signal(true);
form = { team: '', date: new Date().toISOString().slice(0, 10), userId: '', note: '' };
payload = () => ({ ...this.form, note: this.form.note || undefined });
ngOnInit() { void this.load(); }
async load() { this.loading.set(true); try { this.items.set(await this.api.get('/admin/rosters')); } finally { this.loading.set(false); } }
done = () => { void this.load(); };
async confirm(id: string) { await this.api.patch(`/admin/rosters/${id}`, { status: 'confirmed' }); await this.load(); }
}

/* =================== Volunteers =================== */
@Component({
selector: 'app-volunteers',
standalone: true,
imports: [AdminHeadComponent, AdminTableComponent, IconComponent],
template: `<app-adm-head title="Volunteer applications"><span class="pill gray">Safety checks</span></app-adm-head>
  <app-adm-table title="applications" endpoint="/admin/volunteers" [searchable]="false" [columns]="cols" [rowActions]="actions"></app-adm-table>`,
})
export class VolunteersPage {
cols = [{ key: 'name', label: 'Name' }, { key: 'cell', label: 'Cell' }, { key: 'teams', label: 'Teams', type: 'list' }, { key: 'availability', label: 'Availability' }, { key: 'status', label: 'Status', type: 'pill', tone: { approved: 'ok', new: 'warn', declined: 'bad' } }, { key: 'safetyCheck', label: 'Safety check' }];
actions = [{ label: 'Approve', run: (r: Record<string, any>, api: { patch: (p: string, b?: unknown) => Promise<unknown> }) => api.patch('/admin/volunteers/' + r['_id'], { status: 'approved' }) }];
}

/* =================== Birthdays =================== */
@Component({
selector: 'app-birthdays',
standalone: true,
imports: [LoadingComponent, EmptyComponent, AdminHeadComponent, DatePipe],
template: `<app-adm-head title="Birthdays and anniversaries"></app-adm-head>
  @if (loading()) { <app-loading></app-loading> } @else if (items().length === 0) { <app-empty icon="star" title="No birthdays soon" text="Members' birthdays will appear here."></app-empty> } @else {
    <div class="card" style="padding:18px"><div class="tblwrap"><table class="tbl"><thead><tr><th>Name</th><th>Date</th><th>Turning</th><th>In</th><th>WhatsApp</th></tr></thead><tbody>
      @for (b of items(); track b.name) { <tr><td class="b">{{ b.name }}</td><td>{{ b.date | date:'d MMM' }}</td><td>{{ b.age }}</td><td>{{ b.inDays === 0 ? 'Today' : 'In ' + b.inDays + ' days' }}</td><td><a class="btn btn-ghost btn-sm" [href]="wa(b)" target="_blank" rel="noopener">Say happy birthday</a></td></tr> }
    </tbody></table></div></div>
  }`,
})
export class BirthdaysPage implements OnInit {
private api = inject(ApiService);
readonly items = signal<{ name: string; cell?: string; date: string; age?: number; inDays: number }[]>([]);
readonly loading = signal(true);
ngOnInit() { void this.load(); }
async load() { this.loading.set(true); try { this.items.set(await this.api.get('/admin/birthdays')); } finally { this.loading.set(false); } }
wa(b: { name: string; cell?: string }) { return `https://wa.me/${(b.cell ?? '').replace(/^\+/, '')}?text=${encodeURIComponent(`Happy birthday from Perfecting Centre Church! We thank God for you.`)}`; }
}
