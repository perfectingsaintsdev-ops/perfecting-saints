import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { DatePipe, DecimalPipe, NgClass } from '@angular/common';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { IconComponent, MarkComponent } from '../core/icons';
import { ToastService } from '../core/toast.service';
import { LoadingComponent, EmptyComponent, AvatarComponent } from '../ui/shared';
import { AdminHeadComponent, AdminFormComponent } from './admin-kit';

/* =================== Prayer moderation =================== */
@Component({
  selector: 'app-prayer-mod',
  standalone: true,
  imports: [FormsModule, LoadingComponent, EmptyComponent, AdminHeadComponent, DatePipe, NgClass],
  template: `
    <app-adm-head title="Prayer requests"><span class="pill gray">Only approved requests show on the wall</span></app-adm-head>
    @if (loading()) { <app-loading></app-loading> } @else if (items().length === 0) { <app-empty icon="heart" title="No prayer requests" text="Requests from the app and website appear here."></app-empty> } @else {
      <div class="col">
        @for (p of items(); track p._id) {
          <div class="card card-s col-s">
            <div class="row" style="justify-content:space-between"><span class="b">{{ p.anonymous ? 'Anonymous' : (p.name || 'No name') }}</span><span class="pill" [class.warn]="p.status === 'review'" [class.ok]="p.status === 'open' || p.status === 'answered'" [class.gray]="p.status === 'hidden'">{{ p.status }}</span></div>
            <span class="sm muted">{{ p.visibility }} · {{ p.createdAt | date:'d MMM, HH:mm' }} · {{ p.prayedBy?.length || 0 }} prayed</span>
            <p class="sm">{{ p.text }}</p>
            <div class="row-s">
              <button class="btn btn-flame btn-sm" type="button" (click)="set(p, { status: 'open' })">Approve</button>
              <button class="btn btn-ghost btn-sm" type="button" (click)="set(p, { status: 'answered' })">Answered</button>
              <button class="btn btn-ghost btn-sm" type="button" (click)="set(p, { status: 'hidden' })">Hide</button>
              <button class="btn btn-ghost btn-sm" type="button" (click)="remove(p)">Delete</button>
            </div>
          </div>
        }
      </div>
    }`,
})
export class PrayerModPage implements OnInit {
  private api = inject(ApiService);
  readonly items = signal<{ _id: string; name?: string; anonymous?: boolean; text: string; visibility?: string; status: string; createdAt: string; prayedBy?: unknown[] }[]>([]);
  readonly loading = signal(true);
  ngOnInit() { void this.load(); }
  async load() { this.loading.set(true); try { const r = await this.api.get<{ items: { _id: string; name?: string; anonymous?: boolean; text: string; visibility?: string; status: string; createdAt: string; prayedBy?: unknown[] }[] }>('/admin/prayer'); this.items.set(r.items); } finally { this.loading.set(false); } }
  async set(p: { _id: string }, body: Record<string, unknown>) { await this.api.patch('/admin/prayer/' + p._id, body); await this.load(); }
  async remove(p: { _id: string }) { if (!confirm('Delete this prayer request?')) return; await this.api.del('/admin/prayer/' + p._id); await this.load(); }
}

/* =================== Testimony moderation =================== */
@Component({
  selector: 'app-testimony-mod',
  standalone: true,
  imports: [LoadingComponent, EmptyComponent, AdminHeadComponent, DatePipe, NgClass],
  template: `
    <app-adm-head title="Testimony moderation"></app-adm-head>
    @if (loading()) { <app-loading></app-loading> } @else if (items().length === 0) { <app-empty icon="star" title="No testimonies to review" text="New testimonies appear here."></app-empty> } @else {
      <div class="col">
        @for (t of items(); track t._id) {
          <div class="card card-s col-s">
            <div class="row" style="justify-content:space-between"><span class="b">{{ t.title }}</span><span class="pill" [class.warn]="t.status === 'review'" [class.ok]="t.status === 'published'" [class.gray]="t.status === 'hidden'">{{ t.status }}</span></div>
            <span class="sm muted">{{ t.anonymous ? 'Anonymous' : (t.name || 'No name') }} · {{ t.createdAt | date:'d MMM' }} · name consent: {{ t.consent?.name ? 'yes' : 'no' }}</span>
            <p class="sm">{{ t.body }}</p>
            <div class="row-s"><button class="btn btn-flame btn-sm" type="button" (click)="set(t, 'published')">Publish</button><button class="btn btn-ghost btn-sm" type="button" (click)="set(t, 'hidden')">Hide</button><button class="btn btn-ghost btn-sm" type="button" (click)="remove(t)">Delete</button></div>
          </div>
        }
      </div>
    }`,
})
export class TestimonyModPage implements OnInit {
  private api = inject(ApiService);
  readonly items = signal<{ _id: string; title: string; body?: string; name?: string; anonymous?: boolean; status: string; createdAt: string; consent?: { name?: boolean } }[]>([]);
  readonly loading = signal(true);
  ngOnInit() { void this.load(); }
  async load() { this.loading.set(true); try { const r = await this.api.get<{ items: { _id: string; title: string; body?: string; name?: string; anonymous?: boolean; status: string; createdAt: string; consent?: { name?: boolean } }[] }>('/admin/testimonies'); this.items.set(r.items); } finally { this.loading.set(false); } }
  async set(t: { _id: string }, status: string) { await this.api.patch('/admin/testimonies/' + t._id, { status }); await this.load(); }
  async remove(t: { _id: string }) { if (!confirm('Delete this testimony?')) return; await this.api.del('/admin/testimonies/' + t._id); await this.load(); }
}

/* =================== Care requests =================== */
@Component({
  selector: 'app-care-requests',
  standalone: true,
  imports: [FormsModule, LoadingComponent, EmptyComponent, AdminHeadComponent, DatePipe, NgClass],
  template: `
    <app-adm-head title="Care requests"><span class="pill bad">Pastors and care team only · reads are audited</span></app-adm-head>
    <div class="seg" style="align-self:flex-start">
      <button type="button" [class.on]="tab() === 'open'" (click)="setTab('open')">Open</button>
      <button type="button" [class.on]="tab() === 'scheduled'" (click)="setTab('scheduled')">Scheduled</button>
      <button type="button" [class.on]="tab() === 'closed'" (click)="setTab('closed')">Closed</button>
      <button type="button" [class.on]="tab() === ''" (click)="setTab('')">All</button>
    </div>
    @if (loading()) { <app-loading></app-loading> } @else if (items().length === 0) { <app-empty icon="heart" title="No care requests" text="Care requests from the app and website appear here."></app-empty> } @else {
      <div class="col">
        @for (c of items(); track c._id) {
          <div class="card card-s col-s">
            <div class="row" style="justify-content:space-between"><span class="b">{{ c.userId?.name || c.guest?.name || 'Guest' }} <span class="sm muted">· {{ c.type }}</span></span><span class="pill" [class.bad]="c.urgency === 'urgent' || c.urgency === 'high'" [class.warn]="c.urgency === 'normal'">{{ c.urgency }}</span></div>
            <span class="sm muted">{{ c.createdAt | date:'d MMM, HH:mm' }} · contact via {{ c.contactVia }} · {{ c.userId?.cell || c.guest?.cell }} · status {{ c.status }}</span>
            <p class="sm">{{ c.message }}</p>
            @for (n of c.notes || []; track $index) { <div class="card-s" style="background:var(--infobg)"><span class="sm">{{ n.text }}</span></div> }
            <div class="row-s">
              <input class="in" style="max-width:360px" [(ngModel)]="note" name="note" placeholder="Add a pastoral note (audited)">
              <button class="btn btn-ink btn-sm" type="button" (click)="addNote(c)">Add note</button>
              <button class="btn btn-flame btn-sm" type="button" (click)="set(c, { status: 'scheduled' })">Schedule</button>
              <button class="btn btn-ghost btn-sm" type="button" (click)="set(c, { status: 'closed' })">Close</button>
            </div>
          </div>
        }
      </div>
    }`,
})
export class CareRequestsPage implements OnInit {
  private api = inject(ApiService);
  readonly items = signal<{ _id: string; type?: string; message: string; urgency?: string; status: string; contactVia?: string; createdAt: string; guest?: { name?: string; cell?: string }; userId?: { name?: string; cell?: string }; notes?: { text: string }[] }[]>([]);
  readonly loading = signal(true);
  readonly tab = signal('open');
  note = '';
  ngOnInit() { void this.load(); }
  setTab(t: string) { this.tab.set(t); void this.load(); }
  async load() { this.loading.set(true); try { const r = await this.api.get<{ items: { _id: string; type?: string; message: string; urgency?: string; status: string; contactVia?: string; createdAt: string; guest?: { name?: string; cell?: string }; userId?: { name?: string; cell?: string }; notes?: { text: string }[] }[] }>(`/admin/care${this.tab() ? '?status=' + this.tab() : ''}`); this.items.set(r.items); } finally { this.loading.set(false); } }
  async set(c: { _id: string }, body: Record<string, unknown>) { await this.api.patch('/admin/care/' + c._id, body); await this.load(); }
  async addNote(c: { _id: string }) { if (!this.note.trim()) return; await this.api.post(`/admin/care/${c._id}/notes`, { text: this.note.trim() }); this.note = ''; await this.load(); }
}

/* =================== Groups admin =================== */
@Component({
  selector: 'app-admin-groups',
  standalone: true,
  imports: [RouterLink, FormsModule, LoadingComponent, EmptyComponent, AdminHeadComponent, AdminFormComponent],
  template: `
    <app-adm-head title="Groups and ministries"></app-adm-head>
    <div class="g3">
      @for (g of items(); track g._id) {
        <a class="card col-s" [routerLink]="['/admin/group-detail', g._id]" style="text-decoration:none;color:inherit">
          <span class="pill">{{ g.type || 'group' }}</span><h3 class="h4">{{ g.name }}</h3>
          <p class="sm muted">{{ g.description }}</p>
          <span class="sm muted">{{ g.day }} {{ g.time }} · {{ g.place }} · {{ g.members?.length || 0 }} members</span>
          @if (g.requests?.length) { <span class="pill warn">{{ g.requests.length }} requests</span> }
        </a>
      }
    </div>
    <app-adm-form submitLabel="Create group" endpoint="/admin/groups" [payload]="payload" [afterSave]="afterAdd">
      <h3 class="h4">Create a group or ministry</h3>
      <div class="fgrid">
        <div class="field"><label class="lbl" for="ag-name">Name</label><input class="in" id="ag-name" [(ngModel)]="form.name" name="name"></div>
        <div class="field"><label class="lbl" for="ag-type">Type</label><select class="sel" id="ag-type" [(ngModel)]="form.type" name="type"><option value="group">Small group</option><option value="ministry">Ministry</option></select></div>
        <div class="field"><label class="lbl" for="ag-day">Day</label><input class="in" id="ag-day" [(ngModel)]="form.day" name="day"></div>
        <div class="field"><label class="lbl" for="ag-time">Time</label><input class="in" id="ag-time" [(ngModel)]="form.time" name="time"></div>
        <div class="field"><label class="lbl" for="ag-place">Place</label><input class="in" id="ag-place" [(ngModel)]="form.place" name="place"></div>
        <div class="field"><label class="lbl" for="ag-cap">Capacity</label><input class="in" id="ag-cap" type="number" min="1" [(ngModel)]="form.capacity" name="capacity"></div>
      </div>
      <div class="field"><label class="lbl" for="ag-desc">Description</label><textarea class="ta" id="ag-desc" [(ngModel)]="form.description" name="description"></textarea></div>
    </app-adm-form>`,
})
export class AdminGroupsPage implements OnInit {
  private api = inject(ApiService);
  readonly items = signal<{ _id: string; name: string; type?: string; description?: string; day?: string; time?: string; place?: string; members?: unknown[]; requests?: unknown[] }[]>([]);
  readonly loading = signal(true);
  form = { name: '', type: 'group', day: '', time: '', place: '', capacity: 12, description: '' };
  payload = () => ({ ...this.form, capacity: Number(this.form.capacity) || undefined, open: true });
  ngOnInit() { void this.load(); }
  async load() { this.loading.set(true); try { const r = await this.api.get<{ items: { _id: string; name: string; type?: string; description?: string; day?: string; time?: string; place?: string; members?: unknown[]; requests?: unknown[] }[] }>('/admin/groups'); this.items.set(r.items); } finally { this.loading.set(false); } }
  afterAdd = () => { this.form = { ...this.form, name: '', description: '' }; void this.load(); };
}

@Component({
  selector: 'app-group-detail',
  standalone: true,
  imports: [RouterLink, FormsModule, LoadingComponent, AdminHeadComponent],
  template: `
    <app-adm-head title="Group detail" [sample]="false"><a class="btn btn-ghost btn-sm" routerLink="/admin/admin-groups">Back to groups</a></app-adm-head>
    @if (loading()) { <app-loading></app-loading> } @else if (g(); as x) {
      <div class="split">
        <div class="main card col-s">
          <div class="row-s"><span class="pill">{{ x.type || 'group' }}</span><h2 class="h3">{{ x.name }}</h2></div>
          <p class="sm muted">{{ x.description }}</p>
          <p class="sm muted">{{ x.day }} {{ x.time }} · {{ x.place }}</p>
          <h3 class="h4">Members ({{ x.members?.length || 0 }})</h3>
          @for (m of x.members || []; track $index) { <div class="li" style="padding:8px 0"><span class="sp b">{{ m.userId?.name || m.userId }}</span><span class="pill">{{ m.role }}</span></div> }
        </div>
        <aside class="side card col-s">
          <h3 class="h4">Join requests</h3>
          @for (r of x.requests || []; track $index) {
            @if (r.status === 'pending') { <div class="li" style="padding:8px 0"><span class="sp b">{{ reqName(r.userId) }}</span><button class="btn btn-flame btn-sm" type="button" (click)="decide(reqId(r.userId), true)">Approve</button><button class="btn btn-ghost btn-sm" type="button" (click)="decide(reqId(r.userId), false)">Decline</button></div> }
          }
          @if (!pending()) { <p class="sm muted">No pending requests.</p> }
        </aside>
      </div>
    }`,
})
export class GroupDetailPage implements OnInit {
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  readonly g = signal<{ name?: string; type?: string; description?: string; day?: string; time?: string; place?: string; members?: { userId?: { name?: string }; role?: string }[]; requests?: { userId?: { _id?: string; name?: string } | string; status?: string }[] } | null>(null);
  readonly loading = signal(true);
  pending = () => (this.g()?.requests ?? []).filter((r) => r.status === 'pending').length > 0;
  reqName(u: string | { name?: string } | undefined): string { return typeof u === 'string' ? u : (u?.name ?? ''); }
  reqId(u: string | { _id?: string } | undefined): string | undefined { return typeof u === 'string' ? u : u?._id; }
  ngOnInit() { void this.load(); }
  async load() { this.loading.set(true); try { this.g.set(await this.api.get('/admin/groups/' + this.route.snapshot.paramMap.get('id'))); } finally { this.loading.set(false); } }
  async decide(userId: string | undefined, approve: boolean) { if (!userId) return; await this.api.post(`/admin/groups/${this.route.snapshot.paramMap.get('id')}/requests/${userId}`, { approve }); await this.load(); }
}

/* =================== Finance =================== */
@Component({
  selector: 'app-finance',
  standalone: true,
  imports: [FormsModule, LoadingComponent, EmptyComponent, AdminHeadComponent, AdminFormComponent, DatePipe, DecimalPipe, NgClass],
  template: `
    <app-adm-head title="Finance records"><span class="pill gray">Records only · no payments</span></app-adm-head>
    <div class="g3">
      <div class="stat"><span class="lab">Income</span><span class="num">R {{ sums().income | number:'1.0-0' }}</span></div>
      <div class="stat"><span class="lab">Expenses</span><span class="num">R {{ sums().expense | number:'1.0-0' }}</span></div>
      <div class="stat"><span class="lab">Balance</span><span class="num">R {{ sums().balance | number:'1.0-0' }}</span></div>
    </div>
    <app-adm-form submitLabel="Add record" endpoint="/admin/finance" [payload]="payload" [afterSave]="afterAdd">
      <h3 class="h4">Add an income or expense</h3>
      <div class="fgrid">
        <div class="field"><label class="lbl" for="fi-date">Date</label><input class="in" id="fi-date" type="date" [(ngModel)]="form.date" name="date"></div>
        <div class="field"><label class="lbl" for="fi-type">Type</label><select class="sel" id="fi-type" [(ngModel)]="form.type" name="type"><option value="income">Income</option><option value="expense">Expense</option></select></div>
        <div class="field"><label class="lbl" for="fi-cat">Category</label><input class="in" id="fi-cat" [(ngModel)]="form.category" name="category" placeholder="offerings, utilities..."></div>
        <div class="field"><label class="lbl" for="fi-amt">Amount (R)</label><input class="in" id="fi-amt" type="number" min="1" step="0.01" [(ngModel)]="form.amount" name="amount"></div>
      </div>
      <div class="field"><label class="lbl" for="fi-desc">Description</label><input class="in" id="fi-desc" [(ngModel)]="form.description" name="description"></div>
    </app-adm-form>
    @if (loading()) { <app-loading></app-loading> } @else if (items().length === 0) { <app-empty icon="cash" title="No finance records" text="Add the first record above."></app-empty> } @else {
      <div class="card" style="padding:18px"><div class="tblwrap"><table class="tbl"><thead><tr><th>Date</th><th>Type</th><th>Category</th><th>Description</th><th>Amount</th><th></th></tr></thead><tbody>
        @for (f of items(); track f._id) { <tr><td>{{ f.date | date:'d MMM yyyy' }}</td><td><span class="pill" [class.ok]="f.type === 'income'" [class.bad]="f.type === 'expense'">{{ f.type }}</span></td><td>{{ f.category }}</td><td>{{ f.description }}</td><td><strong>R {{ f.amount | number:'1.2-2' }}</strong></td><td><button class="btn btn-ghost btn-sm" type="button" (click)="remove(f)">Delete</button></td></tr> }
      </tbody></table></div></div>
    }`,
})
export class FinancePage implements OnInit {
  private api = inject(ApiService);
  readonly items = signal<{ _id: string; date: string; type: string; category?: string; amount: number; description?: string }[]>([]);
  readonly sums = signal({ income: 0, expense: 0, balance: 0 });
  readonly loading = signal(true);
  form = { date: new Date().toISOString().slice(0, 10), type: 'income', category: 'offerings', amount: 0, description: '' };
  payload = () => ({ ...this.form, amount: Number(this.form.amount) });
  ngOnInit() { void this.load(); }
  async load() { this.loading.set(true); try { const r = await this.api.get<{ items: { _id: string; date: string; type: string; category?: string; amount: number; description?: string }[]; income: number; expense: number; balance: number }>('/admin/finance'); this.items.set(r.items); this.sums.set({ income: r.income, expense: r.expense, balance: r.balance }); } finally { this.loading.set(false); } }
  afterAdd = () => { this.form = { ...this.form, amount: 0, description: '' }; void this.load(); };
  async remove(f: { _id: string }) { if (!confirm('Delete this record?')) return; await this.api.del('/admin/finance/' + f._id); await this.load(); }
}

/* =================== Reports =================== */
@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [LoadingComponent, AdminHeadComponent, DecimalPipe],
  template: `
    <app-adm-head title="Reports" [sample]="false"></app-adm-head>
    @if (loading()) { <app-loading></app-loading> } @else if (r(); as x) {
      <div class="card col-s"><h2 class="h3">Attendance and giving by month</h2>
        <div class="tblwrap"><table class="tbl"><thead><tr><th>Month</th><th>Attendance</th><th>Income</th><th>Expenses</th><th>Net</th></tr></thead><tbody>
          @for (m of x.months; track m.month) { <tr><td class="b">{{ m.month }}</td><td>{{ m.attendance }}</td><td>R {{ m.income | number:'1.0-0' }}</td><td>R {{ m.expense | number:'1.0-0' }}</td><td>R {{ m.income - m.expense | number:'1.0-0' }}</td></tr> }
        </tbody></table></div>
      </div>
      <div class="g3">
        <div class="card col-s"><h2 class="h3">Members by status</h2>@for (s of x.membersByStatus; track s.status) { <div class="li" style="padding:8px 0"><span class="sp">{{ s.status }}</span><span class="pill">{{ s.n }}</span></div> }</div>
        <div class="card col-s"><h2 class="h3">Visitors by stage</h2>@for (s of x.visitorsByStage; track s.stage) { <div class="li" style="padding:8px 0"><span class="sp">{{ s.stage }}</span><span class="pill">{{ s.n }}</span></div> }</div>
        <div class="card col-s"><h2 class="h3">Group sizes</h2>@for (g of x.groups; track g.name) { <div class="li" style="padding:8px 0"><span class="sp">{{ g.name }}</span><span class="pill">{{ g.members }}</span></div> }</div>
      </div>
      <div class="row-s"><a class="btn btn-ghost btn-sm" href="/api/v1/admin/export/users.csv" target="_blank" rel="noopener">Export members CSV</a></div>
    }`,
})
export class ReportsPage implements OnInit {
  private api = inject(ApiService);
  readonly r = signal<{ months: { month: string; attendance: number; income: number; expense: number }[]; membersByStatus: { status: string; n: number }[]; visitorsByStage: { stage: string; n: number }[]; groups: { name: string; members: number }[] } | null>(null);
  readonly loading = signal(true);
  async ngOnInit() { try { this.r.set(await this.api.get('/admin/reports')); } finally { this.loading.set(false); } }
}

/* =================== Users and roles =================== */
@Component({
  selector: 'app-roles',
  standalone: true,
  imports: [FormsModule, LoadingComponent, EmptyComponent, AdminHeadComponent],
  template: `
    <app-adm-head title="Users and roles"><span class="pill gray">Pastors and admins can change roles</span></app-adm-head>
    @if (loading()) { <app-loading></app-loading> } @else if (items().length === 0) { <app-empty icon="shield" title="No users" text="Members appear here."></app-empty> } @else {
      <div class="card" style="padding:18px"><div class="tblwrap"><table class="tbl"><thead><tr><th>Name</th><th>Cell</th><th>Role</th><th>Status</th><th>Change role</th></tr></thead><tbody>
        @for (u of items(); track u.id) {
          <tr><td class="b">{{ u.name }}</td><td>{{ u.cell }}</td><td><span class="pill">{{ u.role }}</span></td><td>{{ u.status }}</td><td><div class="row-s"><select class="sel" style="max-width:170px" [ngModel]="u.role" (ngModelChange)="setRole(u, $event)" [name]="'role-' + u.id"><option value="member">Member</option><option value="leader">Leader</option><option value="media">Media</option><option value="secretary">Secretary</option><option value="treasurer">Treasurer</option><option value="admin">Admin</option><option value="pastor">Pastor</option></select></div></td></tr>
        }
      </tbody></table></div></div>
    }`,
})
export class RolesPage implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  readonly items = signal<{ id: string; name: string; cell: string; role: string; status: string }[]>([]);
  readonly loading = signal(true);
  ngOnInit() { void this.load(); }
  async load() { this.loading.set(true); try { const r = await this.api.get<{ items: { id: string; name: string; cell: string; role: string; status: string }[] }>('/admin/users'); this.items.set(r.items); } finally { this.loading.set(false); } }
  async setRole(u: { id: string; name: string }, role: string) { try { await this.api.patch('/admin/users/' + u.id, { role }); this.toast.ok(`${u.name} is now ${role}`); await this.load(); } catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Could not change role'); } }
}

/* =================== Settings =================== */
@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [FormsModule, LoadingComponent, AdminHeadComponent],
  template: `
    <app-adm-head title="Settings" [sample]="false"><span class="pill gray">Church-wide defaults</span></app-adm-head>
    @if (loading()) { <app-loading></app-loading> } @else {
      <div class="g2">
        <div class="card col">
          <h2 class="h3">Church details</h2>
          <div class="fgrid">
            <div class="field"><label class="lbl" for="se-name">Church name</label><input class="in" id="se-name" [(ngModel)]="s.church.name" name="name"></div>
            <div class="field"><label class="lbl" for="se-pastor">Lead pastor</label><input class="in" id="se-pastor" [(ngModel)]="s.church.pastor" name="pastor"></div>
            <div class="field"><label class="lbl" for="se-phone">Phone</label><input class="in" id="se-phone" [(ngModel)]="s.church.phone" name="phone"></div>
            <div class="field"><label class="lbl" for="se-wa">WhatsApp</label><input class="in" id="se-wa" [(ngModel)]="s.church.whatsapp" name="whatsapp"></div>
            <div class="field"><label class="lbl" for="se-email">Email</label><input class="in" id="se-email" [(ngModel)]="s.church.email" name="email" type="email"></div>
            <div class="field"><label class="lbl" for="se-addr">Address</label><input class="in" id="se-addr" [(ngModel)]="s.church.address" name="address"></div>
          </div>
        </div>
        <div class="card col">
          <h2 class="h3">Bank details (giving)</h2>
          <div class="fgrid">
            <div class="field"><label class="lbl" for="se-bank">Bank</label><input class="in" id="se-bank" [(ngModel)]="s.bankDetails.bank" name="bank"></div>
            <div class="field"><label class="lbl" for="se-acc">Account</label><input class="in" id="se-acc" [(ngModel)]="s.bankDetails.account" name="account"></div>
            <div class="field"><label class="lbl" for="se-br">Branch</label><input class="in" id="se-br" [(ngModel)]="s.bankDetails.branch" name="branch"></div>
            <div class="field"><label class="lbl" for="se-ref">Reference</label><input class="in" id="se-ref" [(ngModel)]="s.bankDetails.ref" name="ref"></div>
          </div>
        </div>
        <div class="card col">
          <h2 class="h3">Service times</h2>
          @for (t of s.serviceTimes; track $index) {
            <div class="row-s"><input class="in" [(ngModel)]="t.name" [name]="'stn' + $index" placeholder="Name" aria-label="Service name"><input class="in" style="max-width:130px" [(ngModel)]="t.day" [name]="'std' + $index" placeholder="Day" aria-label="Day"><input class="in" style="max-width:100px" [(ngModel)]="t.time" [name]="'stt' + $index" placeholder="Time" aria-label="Time"><input class="in" [(ngModel)]="t.place" [name]="'stp' + $index" placeholder="Place" aria-label="Place"><button class="btn btn-ghost btn-sm" type="button" (click)="s.serviceTimes.splice($index, 1)">Remove</button></div>
          }
          <button class="btn btn-ghost btn-sm" type="button" (click)="s.serviceTimes.push({ name: '', day: '', time: '', place: '' })">Add service time</button>
        </div>
        <div class="card col">
          <h2 class="h3">Privacy (POPIA)</h2>
          <div class="fgrid">
            <div class="field"><label class="lbl" for="se-off">Information officer</label><input class="in" id="se-off" [(ngModel)]="s.privacy.officer" name="officer"></div>
            <div class="field"><label class="lbl" for="se-pemail">Privacy email</label><input class="in" id="se-pemail" [(ngModel)]="s.privacy.email" name="pemail" type="email"></div>
            <div class="field"><label class="lbl" for="se-ret">Retention (years)</label><input class="in" id="se-ret" type="number" [(ngModel)]="s.privacy.retentionYears" name="retentionYears"></div>
          </div>
        </div>
      </div>
      <div class="row-s"><button class="btn btn-flame" type="button" (click)="save()" [disabled]="busy()">{{ busy() ? 'Saving...' : 'Save settings' }}</button></div>
    }`,
})
export class SettingsPage implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  readonly loading = signal(true);
  readonly busy = signal(false);
  s = { church: { name: 'Perfecting Centre Church', pastor: '', phone: '', whatsapp: '', email: '', address: '' }, bankDetails: { bank: '', account: '', branch: '', ref: '' }, serviceTimes: [] as { name: string; day: string; time: string; place: string }[], privacy: { officer: '', email: '', retentionYears: 5 } };
  async ngOnInit() {
    try {
      const r = await this.api.get<Record<string, any>>('/admin/settings');
      this.s = {
        church: { ...this.s.church, ...(r['church'] ?? {}) },
        bankDetails: { ...this.s.bankDetails, ...(r['bankDetails'] ?? {}) },
        serviceTimes: r['serviceTimes'] ?? [],
        privacy: { ...this.s.privacy, ...(r['privacy'] ?? {}) },
      };
    } catch { /* ignore */ } finally { this.loading.set(false); }
  }
  async save() { this.busy.set(true); try { await this.api.patch('/admin/settings', { church: this.s.church, bankDetails: this.s.bankDetails, serviceTimes: this.s.serviceTimes, privacy: this.s.privacy }); this.toast.ok('Settings saved'); } catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Could not save'); } finally { this.busy.set(false); } }
}

/* =================== Audit log, data requests, backups =================== */
@Component({
  selector: 'app-audit-log',
  standalone: true,
  imports: [LoadingComponent, EmptyComponent, AdminHeadComponent, DatePipe],
  template: `
    <app-adm-head title="Audit log"><span class="pill gray">Sensitive reads and admin actions</span></app-adm-head>
    @if (loading()) { <app-loading></app-loading> } @else if (items().length === 0) { <app-empty icon="list" title="No audit entries" text="Actions will be logged here."></app-empty> } @else {
      <div class="card" style="padding:18px"><div class="tblwrap"><table class="tbl"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Target</th><th>IP</th></tr></thead><tbody>
        @for (a of items(); track a.id) { <tr><td>{{ a.at | date:'d MMM, HH:mm:ss' }}</td><td class="b">{{ a.actor }}</td><td><code>{{ a.action }}</code></td><td>{{ a.targetType }} {{ a.targetId }}</td><td class="sm muted">{{ a.ip }}</td></tr> }
      </tbody></table></div></div>
    }`,
})
export class AuditLogPage implements OnInit {
  private api = inject(ApiService);
  readonly items = signal<{ id: string; at: string; actor: string; action: string; targetType?: string; targetId?: string; ip?: string }[]>([]);
  readonly loading = signal(true);
  async ngOnInit() { try { const r = await this.api.get<{ items: { id: string; at: string; actor: string; action: string; targetType?: string; targetId?: string; ip?: string }[] }>('/admin/audit-log'); this.items.set(r.items); } finally { this.loading.set(false); } }
}

@Component({
  selector: 'app-data-requests',
  standalone: true,
  imports: [FormsModule, LoadingComponent, EmptyComponent, AdminHeadComponent, DatePipe, NgClass],
  template: `
    <app-adm-head title="Data requests"><span class="pill gray">POPIA: export, delete, correct · respond within 30 days</span></app-adm-head>
    @if (loading()) { <app-loading></app-loading> } @else if (items().length === 0) { <app-empty icon="lock" title="No data requests" text="Requests from members appear here."></app-empty> } @else {
      <div class="col">
        @for (d of items(); track d.id) {
          <div class="card card-s col-s">
            <div class="row" style="justify-content:space-between"><span class="b">{{ d.name || d.email }} <span class="sm muted">· {{ d.type }}</span></span><span class="pill" [class.ok]="d.status === 'done'" [class.warn]="d.status !== 'done'">{{ d.status }}</span></div>
            <span class="sm muted">Received {{ d.receivedAt | date:'d MMM yyyy' }} · due {{ d.dueAt | date:'d MMM yyyy' }}</span>
            @if (d.note) { <p class="sm">{{ d.note }}</p> }
            <div class="row-s">
              @if (d.type === 'export') { <a class="btn btn-ink btn-sm" [href]="'/api/v1/admin/data-requests/' + d.id + '/export'" target="_blank" rel="noopener">Download export</a> }
              @if (d.type === 'delete' && d.status !== 'done') { <button class="btn btn-ghost btn-sm" type="button" (click)="executeDelete(d)">Execute delete</button> }
              @if (d.status !== 'done') { <button class="btn btn-ghost btn-sm" type="button" (click)="set(d, 'in-progress')">In progress</button><button class="btn btn-flame btn-sm" type="button" (click)="set(d, 'done')">Mark done</button> }
            </div>
          </div>
        }
      </div>
    }`,
})
export class DataRequestsPage implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  readonly items = signal<{ id: string; name?: string; email?: string; type: string; status: string; receivedAt: string; dueAt?: string; note?: string }[]>([]);
  readonly loading = signal(true);
  ngOnInit() { void this.load(); }
  async load() { this.loading.set(true); try { this.items.set(await this.api.get('/admin/data-requests')); } finally { this.loading.set(false); } }
  async set(d: { id: string }, status: string) { await this.api.patch('/admin/data-requests/' + d.id, { status }); await this.load(); }
  async executeDelete(d: { id: string; name?: string }) { if (!confirm(`Delete ${d.name ?? 'this member'}'s account and personal data? Attendance counts are kept anonymously.`)) return; try { await this.api.post(`/admin/data-requests/${d.id}/execute-delete`); this.toast.ok('Deletion complete'); await this.load(); } catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Could not execute'); } }
}

@Component({
  selector: 'app-backups',
  standalone: true,
  imports: [LoadingComponent, AdminHeadComponent, DatePipe],
  template: `
    <app-adm-head title="Backups"><button class="btn btn-flame btn-sm" type="button" (click)="run()" [disabled]="busy()">{{ busy() ? 'Backing up...' : 'Back up now' }}</button></app-adm-head>
    @if (!mongodump()) { <div class="card-s" style="background:var(--warnbg);color:var(--warn)" role="status"><strong>mongodump is not installed on this server.</strong> Backups are unavailable until MongoDB Database Tools are installed on the machine that runs the API. The rest of the app keeps working. For Atlas free tier, enable Atlas backups or run a scheduled script.</div> }
    <div class="card" style="padding:18px">
      @if (loading()) { <app-loading></app-loading> } @else if (items().length === 0) { <p class="sm muted">No backups yet.</p> } @else {
        <div class="tblwrap"><table class="tbl"><thead><tr><th>File</th><th>Size</th><th>Created</th></tr></thead><tbody>@for (b of items(); track b.file) { <tr><td class="b">{{ b.file }}</td><td>{{ b.size }}</td><td>{{ b.at | date:'d MMM yyyy, HH:mm' }}</td></tr> }</tbody></table></div>
      }
    </div>
    <div class="card col-s"><h3 class="h4">Keeping backups</h3><p class="sm muted">Keep 30 days of backups. On Atlas free tier use Atlas cloud backups or schedule a script that runs mongodump nightly and uploads to storage.</p></div>`,
})
export class BackupsPage implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  readonly items = signal<{ file: string; size: number; at: string }[]>([]);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly mongodump = signal(true);
  ngOnInit() { void this.load(); }
  async load() { this.loading.set(true); try { const r = await this.api.get<{ items: { file: string; size: number; at: string }[]; mongodump: boolean }>('/admin/backups'); this.items.set(r.items); this.mongodump.set(r.mongodump); } finally { this.loading.set(false); } }
  async run() { this.busy.set(true); try { const r = await this.api.post<{ file: string; size: number }>('/admin/backup'); this.toast.ok(`Backup created: ${r.file}`); await this.load(); } catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Backup failed'); } finally { this.busy.set(false); } }
}

/* =================== My account (admin) =================== */
@Component({
  selector: 'app-my-account',
  standalone: true,
  imports: [RouterLink, FormsModule, IconComponent, AvatarComponent, AdminHeadComponent],
  template: `
    <app-adm-head title="My account" [sample]="false"><a class="btn btn-ghost btn-sm" routerLink="/">View website</a></app-adm-head>
    <div class="card col-s" style="max-width:560px">
      <div class="row"><app-avatar [name]="auth.user()?.name || '?'" [large]="true"></app-avatar><div><div class="h4">{{ auth.user()?.name }}</div><div class="sm muted">{{ auth.user()?.email }} · {{ auth.user()?.role }}</div></div></div>
      <div class="field"><label class="lbl" for="ma-name">Display name</label><input class="in" id="ma-name" [(ngModel)]="name" name="name"></div>
      <div class="row-s"><button class="btn btn-flame btn-sm" type="button" (click)="save()">Save</button><a class="btn btn-ghost btn-sm" routerLink="/app/member-settings">Notification and privacy settings</a><button class="btn btn-ghost btn-sm" type="button" (click)="auth.logout()">Sign out</button></div>
    </div>`,
})
export class MyAccountPage {
  readonly auth = inject(AuthService);
  private toast = inject(ToastService);
  name = this.auth.user()?.name ?? '';
  async save() { try { await this.auth.patchMe({ name: this.name }); this.toast.ok('Saved'); } catch { this.toast.bad('Could not save'); } }
}

/* =================== Admin login, 2-step, reset, setup =================== */
@Component({
  selector: 'app-admin-login',
  standalone: true,
  imports: [FormsModule, RouterLink, MarkComponent],
  template: `
    <div class="page" style="min-height:100vh;display:grid;place-items:center;padding:24px">
      <div class="card col" style="width:min(100%,420px);gap:14px">
        <div class="row-s"><app-mark [size]="34"></app-mark><span class="h3">Perfecting Centre Church</span></div>
        <h1 class="h2" style="font-size:28px">Staff sign in</h1>
        <p class="sm muted">For pastors, staff and ministry leaders.</p>
        <div class="field"><label class="lbl" for="al-id">Cell number or email</label><input class="in" id="al-id" [(ngModel)]="login" name="login" autocomplete="username"></div>
        <div class="field"><label class="lbl" for="al-pw">Password</label><input class="in" id="al-pw" type="password" [(ngModel)]="password" name="password" autocomplete="current-password" (keyup.enter)="submit()"></div>
        <button class="btn btn-ink btn-block" type="button" (click)="submit()" [disabled]="busy()">{{ busy() ? 'Signing in...' : 'Sign in' }}</button>
        <a class="sm b" routerLink="/app/member-login" style="color:var(--indigo)">I am a member</a>
        <a class="sm muted" routerLink="/">Back to the website</a>
      </div>
    </div>`,
})
export class AdminLoginPage {
  private auth = inject(AuthService);
  private router = inject(Router);
  private toast = inject(ToastService);
  login = ''; password = ''; busy = signal(false);
  async submit() {
    this.busy.set(true);
    try {
      const u = await this.auth.login(this.login, this.password);
      if (u.mustChangePassword) await this.router.navigateByUrl('/app/change-password');
      else if (!this.auth.isStaff()) { this.toast.info('Signed in as a member. Opening the member app.'); await this.router.navigateByUrl('/app/member-home'); }
      else await this.router.navigateByUrl('/admin/admin-dash');
      this.toast.ok(`Welcome, ${u.name.split(' ')[0]}`);
    } catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Could not sign in'); } finally { this.busy.set(false); }
  }
}

@Component({
  selector: 'app-admin-login2',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="page" style="min-height:100vh;display:grid;place-items:center;padding:24px">
      <div class="card col" style="width:min(100%,420px);gap:14px">
        <h1 class="h2" style="font-size:28px">Two-step code</h1>
        <p class="sm muted">Enter the 6-digit code we sent you.</p>
        <div class="field"><label class="lbl" for="a2-code">Code</label><input class="in" id="a2-code" inputmode="numeric" maxlength="6" [(ngModel)]="code" name="code" autocomplete="one-time-code"></div>
        <button class="btn btn-ink btn-block" type="button" (click)="submit()">Verify</button>
        <a class="sm muted" routerLink="/admin/admin-login">Back to sign in</a>
      </div>
    </div>`,
})
export class AdminLogin2Page {
  private api = inject(ApiService);
  private router = inject(Router);
  private toast = inject(ToastService);
  code = '';
  async submit() { try { await this.api.post('/auth/2fa/verify', { code: this.code }); this.toast.ok('Verified'); await this.router.navigateByUrl('/admin/admin-dash'); } catch (err) { this.toast.bad(err instanceof Error ? err.message : 'That code is not valid'); } }
}

@Component({
  selector: 'app-admin-reset',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="page" style="min-height:100vh;display:grid;place-items:center;padding:24px">
      <div class="card col" style="width:min(100%,420px);gap:14px">
        <h1 class="h2" style="font-size:28px">Reset your password</h1>
        <div class="field"><label class="lbl" for="ar-id">Cell number or email</label><input class="in" id="ar-id" [(ngModel)]="login" name="login"></div>
        <div class="field"><label class="lbl" for="ar-code">6-digit code</label><input class="in" id="ar-code" inputmode="numeric" maxlength="6" [(ngModel)]="code" name="code"></div>
        <div class="field"><label class="lbl" for="ar-pw">New password</label><input class="in" id="ar-pw" type="password" [(ngModel)]="password" name="password" autocomplete="new-password"></div>
        <button class="btn btn-ink btn-block" type="button" (click)="submit()" [disabled]="busy()">Save new password</button>
        <a class="sm muted" routerLink="/admin/admin-login">Back to sign in</a>
      </div>
    </div>`,
})
export class AdminResetPage {
  private api = inject(ApiService);
  private router = inject(Router);
  private toast = inject(ToastService);
  login = ''; code = ''; password = ''; busy = signal(false);
  async submit() { this.busy.set(true); try { await this.api.post('/auth/reset', { login: this.login, code: this.code, password: this.password }); this.toast.ok('Password saved. Please sign in.'); await this.router.navigateByUrl('/admin/admin-login'); } catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Could not save'); } finally { this.busy.set(false); } }
}

@Component({
  selector: 'app-admin-setup',
  standalone: true,
  imports: [FormsModule, RouterLink, MarkComponent],
  template: `
    <div class="page" style="min-height:100vh;display:grid;place-items:center;padding:24px">
      <div class="card col" style="width:min(100%,520px);gap:14px">
        <div class="row-s"><app-mark [size]="34"></app-mark><span class="h3">Perfecting Centre Church</span></div>
        <h1 class="h2" style="font-size:28px">First-time setup</h1>
        <p class="sm muted">If this is a fresh install, the first pastor account is created here. After that, sign in with it.</p>
        <div class="fgrid">
          <div class="field"><label class="lbl" for="su-name">Your name</label><input class="in" id="su-name" [(ngModel)]="form.name" name="name"></div>
          <div class="field"><label class="lbl" for="su-cell">Cell number</label><input class="in" id="su-cell" [(ngModel)]="form.cell" name="cell" type="tel"></div>
          <div class="field"><label class="lbl" for="su-email">Email</label><input class="in" id="su-email" [(ngModel)]="form.email" name="email" type="email"></div>
          <div class="field"><label class="lbl" for="su-pw">Password</label><input class="in" id="su-pw" type="password" [(ngModel)]="form.password" name="password" autocomplete="new-password"></div>
        </div>
        <button class="btn btn-flame btn-block" type="button" (click)="submit()" [disabled]="busy()">{{ busy() ? 'Creating...' : 'Create pastor account' }}</button>
        <p class="sm muted">On an existing install, run <code>npm run seed</code> or ask an admin to add you instead.</p>
        <a class="sm muted" routerLink="/admin/admin-login">I already have an account</a>
      </div>
    </div>`,
})
export class AdminSetupPage {
  private auth = inject(AuthService);
  private router = inject(Router);
  private toast = inject(ToastService);
  form = { name: '', cell: '', email: '', password: '' };
  busy = signal(false);
  async submit() {
    this.busy.set(true);
    try {
      await this.auth.register({ name: this.form.name, cell: this.form.cell, email: this.form.email || undefined, password: this.form.password, consent: true });
      await this.auth.patchMe({ role: 'pastor', status: 'leader' }).catch(() => undefined);
      this.toast.ok('Pastor account ready');
      await this.router.navigateByUrl('/admin/admin-login');
    } catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Could not create account'); } finally { this.busy.set(false); }
  }
}
