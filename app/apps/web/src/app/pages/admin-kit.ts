import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { DatePipe, DecimalPipe, NgClass } from '@angular/common';
import { ApiService } from '../core/api.service';
import { IconComponent } from '../core/icons';
import { ToastService } from '../core/toast.service';
import { LoadingComponent, EmptyComponent } from '../ui/shared';

/** Admin page header: title + actions. */
@Component({
  selector: 'app-adm-head',
  standalone: true,
  imports: [IconComponent],
  template: `
    <div class="adm-top">
      <h1>{{ title }}</h1>
      @if (sample) { <span class="pill gray">Sample data</span> }
      <div class="sp"></div>
      <ng-content/>
    </div>`,
})
export class AdminHeadComponent {
  @Input() title = '';
  @Input() sample = true;
}

/** A simple admin data table driven by config, with optional row actions. */
@Component({
  selector: 'app-adm-table',
  standalone: true,
  imports: [FormsModule, LoadingComponent, EmptyComponent, RouterLink, IconComponent, DatePipe, DecimalPipe, NgClass],
  template: `
    <div class="card col" style="gap:14px;padding:18px">
      @if (searchable) {
        <div class="row-s">
          <input class="in" style="max-width:300px" type="search" [(ngModel)]="q" name="q" [placeholder]="'Search ' + title.toLowerCase()" (keyup.enter)="load()" aria-label="Search">
          <button class="btn btn-ghost btn-sm" type="button" (click)="load()"><app-icon name="search" [size]="16"></app-icon>Search</button>
          @if (q) { <button class="btn btn-ghost btn-sm" type="button" (click)="q=''; load()">Clear</button> }
        </div>
      }
      @if (loading()) { <app-loading></app-loading> }
      @else if (rows().length === 0) { <app-empty icon="grid" [title]="'No ' + title.toLowerCase() + ' yet'" text="Records will appear here."></app-empty> }
      @else {
        <div class="tblwrap"><table class="tbl"><thead><tr>@for (c of columns; track c.key) { <th>{{ c.label }}</th> } @if (rowActions) { <th>Actions</th> }</tr></thead>
          <tbody>
            @for (r of rows(); track trackId(r)) {
              <tr>
                @for (c of columns; track c.key) {
                  <td>
                    @switch (c.type) {
                      @case ('date') { {{ r[c.key] | date:'d MMM yyyy' }} }
                      @case ('datetime') { {{ r[c.key] | date:'d MMM, HH:mm' }} }
                      @case ('money') { R {{ r[c.key] | number:'1.2-2' }} }
                      @case ('pill') { <span class="pill" [class.ok]="c.tone?.[r[c.key]] === 'ok'" [class.warn]="c.tone?.[r[c.key]] === 'warn'" [class.bad]="c.tone?.[r[c.key]] === 'bad'">{{ r[c.key] ?? '-' }}</span> }
                      @case ('link') { <a [routerLink]="c.linkPrefix + r[c.key]" style="color:var(--indigo);font-weight:700">{{ r[c.labelKey || c.key] }}</a> }
                      @case ('bool') { {{ r[c.key] ? 'Yes' : 'No' }} }
                      @default { {{ r[c.key] ?? '-' }} }
                    }
                  </td>
                }
                @if (rowActions) {
                  <td><div class="row-s">
                    @for (a of rowActions; track a.label) {
                      @if (!a.show || a.show(r)) {
                        <button class="btn btn-ghost btn-sm" type="button" (click)="run(a, r)" [disabled]="busy() === trackId(r)">{{ a.label }}</button>
                      }
                    }
                  </div></td>
                }
              </tr>
            }
          </tbody></table></div>
        <span class="sm muted">{{ total() }} records</span>
      }
    </div>`,
})
export class AdminTableComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  @Input() title = '';
  @Input() endpoint = '';
  @Input() query = '';
  @Input() searchable = true;
  @Input() columns: { key: string; label: string; type?: string; tone?: Record<string, string>; linkPrefix?: string; labelKey?: string }[] = [];
  @Input() rowActions: { label: string; show?: (r: Record<string, any>) => boolean; run: (r: Record<string, any>, api: ApiService) => Promise<unknown> | void }[] = [];
  readonly rows = signal<Record<string, any>[]>([]);
  readonly total = signal(0);
  readonly loading = signal(true);
  readonly busy = signal('');
  q = '';
  ngOnInit() { void this.load(); }
  trackId(r: Record<string, any>) { return String(r['id'] ?? r['_id'] ?? JSON.stringify(r)); }
  async load() {
    this.loading.set(true);
    try {
      const sep = this.endpoint.includes('?') ? '&' : '?';
      const url = this.endpoint + (this.q ? `${sep}q=${encodeURIComponent(this.q.trim())}` : '');
      const res = await this.api.get<unknown>(url);
      if (Array.isArray(res)) { this.rows.set(res as Record<string, any>[]); this.total.set((res as unknown[]).length); }
      else { const o = res as { items?: Record<string, any>[]; total?: number }; this.rows.set(o.items ?? []); this.total.set(o.total ?? (o.items?.length ?? 0)); }
    } catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Could not load'); } finally { this.loading.set(false); }
  }
  async run(a: { run: (r: Record<string, any>, api: ApiService) => Promise<unknown> | void }, r: Record<string, any>) {
    this.busy.set(this.trackId(r));
    try { await a.run(r, this.api); await this.load(); } catch (err) { this.toast.bad(err instanceof Error ? err.message : 'Action failed'); } finally { this.busy.set(''); }
  }
}

/** Admin form: label + input rows, submits JSON to an endpoint. */
@Component({
  selector: 'app-adm-form',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="card col" style="gap:14px">
      <ng-content/>
      <div class="row-s"><button class="btn btn-flame" type="button" (click)="submit()" [disabled]="busy()">{{ busy() ? 'Saving...' : submitLabel }}</button></div>
    </div>`,
})
export class AdminFormComponent {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  @Input() endpoint = '';
  @Input() method: 'POST' | 'PATCH' = 'POST';
  @Input() submitLabel = 'Save';
  @Input() payload: () => Record<string, unknown> = () => ({});
  @Input() afterSave: (result?: unknown) => void = () => undefined;
  readonly busy = signal(false);
  async submit() {
    this.busy.set(true);
    try {
      const body = this.payload();
      const result = this.method === 'PATCH' ? await this.api.patch(this.endpoint, body) : await this.api.post(this.endpoint, body);
      this.toast.ok('Saved');
      this.afterSave(result);
    } catch (err) {
      const e = err as Error & { fields?: Record<string, string> };
      this.toast.bad(e.fields ? Object.values(e.fields)[0] : e.message || 'Could not save');
    } finally { this.busy.set(false); }
  }
}
