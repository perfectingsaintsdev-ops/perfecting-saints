import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { DatePipe, NgClass } from '@angular/common';
import { ApiService, isApiError } from '../core/api.service';
import { IconComponent } from '../core/icons';
import { ToastService } from '../core/toast.service';
import { PageHero, LoadingComponent, EmptyComponent, ErrorComponent, SectionComponent, AvatarComponent, StatePageComponent } from '../ui/shared';

type FieldErrors = Record<string, string>;

/* =================== Events =================== */
@Component({
selector: 'app-events',
standalone: true,
imports: [IconComponent, PageHero, SectionComponent, RouterLink, LoadingComponent, EmptyComponent, DatePipe, NgClass],
template: `
    <app-phero eyebrow="Events" title="Upcoming events" lead="Services, camps and gatherings. RSVP so we can plan well."></app-phero>
    <app-section>
      <div class="seg" style="margin-bottom:20px">
        <button type="button" [class.on]="tab() === 'upcoming'" (click)="setTab('upcoming')">Upcoming</button>
        <button type="button" [class.on]="tab() === 'past'" (click)="setTab('past')">Past</button>
      </div>
      @if (loading()) { <app-loading></app-loading> }
      @else if (items().length === 0) { <app-empty icon="cal" title="No events right now" text="Check back soon or follow us for updates."></app-empty> }
      @else {
        <div class="col">
          @for (e of items(); track e.id) {
            <div class="li" style="align-items:flex-start">
              <span class="datebox"><b>{{ e.start | date:'d' }}</b><span>{{ e.start | date:'MMM' }}</span></span>
              <div class="sp col-s">
                <div class="row-s"><a class="h4" [routerLink]="['/public-event-detail', e.slug]" style="color:inherit;text-decoration:none">{{ e.title }}</a><span class="pill">{{ e.category || 'event' }}</span></div>
                <span class="sm muted">{{ e.start | date:'EEE d MMM, HH:mm' }} · {{ e.place }}</span>
                <p class="sm">{{ e.description }}</p>
              </div>
              <a class="btn btn-flame btn-sm" [routerLink]="['/public-event-detail', e.slug]">Details</a>
            </div>
          }
        </div>
      }
    </app-section>`,
})
export class EventsPage implements OnInit {
private api = inject(ApiService);
readonly items = signal<{ id: string; title: string; slug: string; start: string; place?: string; description?: string; category?: string }[]>([]);
readonly loading = signal(true);
readonly tab = signal<'upcoming' | 'past'>('upcoming');
ngOnInit() { void this.load(); }
setTab(t: 'upcoming' | 'past') { this.tab.set(t); void this.load(); }
async load() {
this.loading.set(true);
try { this.items.set(await this.api.get(`/public/events${this.tab() === 'past' ? '?past=1' : ''}`)); } finally { this.loading.set(false); }
}
}

@Component({
selector: 'app-public-event-detail',
standalone: true,
imports: [PageHero, SectionComponent, FormsModule, RouterLink, LoadingComponent, ErrorComponent, IconComponent, DatePipe, NgClass],
template: `
    @if (loading()) { <app-section><app-loading></app-loading></app-section> }
    @else if (error()) { <app-section><app-err [text]="error()"></app-err></app-section> }
    @else {
      <app-phero [eyebrow]="e().category || 'Event'" [title]="e().title || ''" [lead]="e().description || ''" back="/events"></app-phero>
      <app-section>
        <div class="split">
          <div class="main col">
            <div class="card col-s">
              <div class="row-s"><span class="pill flame"><app-icon name="cal" [size]="14"></app-icon>{{ e().start | date:'EEE d MMM, HH:mm' }}</span>@if (e().place) { <span class="pill gray">{{ e().place }}</span> }</div>
              @if (e().capacity) { <p class="sm muted">{{ e().goingCount || 0 }} going · capacity {{ e().capacity }}</p> }
            </div>
            <div class="card col" style="gap:12px">
              <h2 class="h3">RSVP</h2>
              <div class="fgrid">
                <div class="field"><label class="lbl" for="rs-name">Your name</label><input class="in" id="rs-name" [(ngModel)]="form.name" name="name" autocomplete="name" [class.err]="fields()['name']"><div class="err-msg">{{ fields()['name'] }}</div></div>
                <div class="field"><label class="lbl" for="rs-cell">Cell number</label><input class="in" id="rs-cell" [(ngModel)]="form.cell" name="cell" type="tel" autocomplete="tel" [class.err]="fields()['cell']"><div class="err-msg">{{ fields()['cell'] }}</div></div>
                <div class="field"><label class="lbl" for="rs-party">How many coming?</label><input class="in" id="rs-party" type="number" min="1" max="20" [(ngModel)]="form.partySize" name="partySize"></div>
              </div>
              <input type="text" name="website" [(ngModel)]="form.website" style="display:none" tabindex="-1" autocomplete="off" aria-hidden="true">
              <div class="row-s"><button class="btn btn-flame" type="button" (click)="submit()" [disabled]="busy()">{{ busy() ? 'Sending...' : 'RSVP now' }}</button><a class="btn btn-ghost" routerLink="/contact">Ask a question</a></div>
            </div>
          </div>
          <aside class="side card col-s">
            <h3 class="h4">Share</h3>
            <a class="btn btn-ghost btn-sm" [href]="waLink()" target="_blank" rel="noopener">Share on WhatsApp</a>
            <a class="btn btn-ghost btn-sm" [routerLink]="['/bible']">Read the Bible</a>
          </aside>
        </div>
      </app-section>
    }`,
})
export class PublicEventDetailPage implements OnInit {
private api = inject(ApiService);
private route = inject(ActivatedRoute);
private toast = inject(ToastService);
readonly e = signal<{ id?: string; slug?: string; title?: string; description?: string; start?: string; place?: string; category?: string; capacity?: number; goingCount?: number }>({});
readonly loading = signal(true);
readonly error = signal('');
readonly busy = signal(false);
readonly fields = signal<FieldErrors>({});
form = { name: '', cell: '', partySize: 1, website: '' };
ngOnInit() { void this.load(); }
async load() {
try {
this.e.set(await this.api.get(`/public/events/${this.route.snapshot.paramMap.get('slug')}`));
} catch (err) { this.error.set(err instanceof Error ? err.message : 'Event not found'); } finally { this.loading.set(false); }
}
waLink() { return 'https://wa.me/?text=' + encodeURIComponent(`${this.e().title} - Perfecting Centre Church`); }
async submit() {
this.fields.set({});
this.busy.set(true);
try {
const res = await this.api.post<{ message: string; status: string }>('/public/rsvp', { eventSlug: this.e().slug, name: this.form.name, cell: this.form.cell, partySize: Number(this.form.partySize) || 1, website: this.form.website });
this.toast.ok(res.message);
this.form = { name: '', cell: '', partySize: 1, website: '' };
} catch (err) {
if (isApiError(err) && err.fields) this.fields.set(err.fields);
this.toast.bad(err instanceof Error ? err.message : 'Could not send RSVP');
} finally { this.busy.set(false); }
}
}

/* =================== Sermons =================== */
interface SermonItem { id: string; title: string; date: string; preacher?: string; series?: string; videoUrl?: string; audioUrl?: string; notesPdf?: string; scriptures?: string[]; summary?: string }

@Component({
selector: 'app-sermons',
standalone: true,
imports: [PageHero, SectionComponent, RouterLink, LoadingComponent, EmptyComponent, IconComponent, DatePipe],
template: `
    <app-phero eyebrow="Sermons" title="Listen and grow" lead="Catch up on recent messages and go deeper with the scriptures."></app-phero>
    <app-section>
      @if (loading()) { <app-loading></app-loading> }
      @else if (items().length === 0) { <app-empty icon="play" title="No sermons yet" text="New messages will appear here."></app-empty> }
      @else {
        <div class="col">
          @for (s of items(); track s.id) {
            <div class="card col-s">
              <div class="row-s"><span class="pill">{{ s.series || 'Sermon' }}</span><span class="sm muted">{{ s.date | date:'longDate' }}</span></div>
              <h2 class="h3">{{ s.title }}</h2>
              <p class="sm muted">{{ s.preacher }}</p>
              <p class="sm">{{ s.summary }}</p>
              <div class="row-s">
                <a class="btn btn-flame btn-sm" [routerLink]="['/sermon-detail', s.id]"><app-icon name="play" [size]="16"></app-icon>Watch</a>
                @for (sc of s.scriptures || []; track sc) { <a class="btn btn-ghost btn-sm" routerLink="/bible" [queryParams]="{ ref: sc }"><app-icon name="book" [size]="16"></app-icon>{{ sc }}</a> }
              </div>
            </div>
          }
        </div>
      }
    </app-section>`,
})
export class SermonsPage implements OnInit {
private api = inject(ApiService);
readonly items = signal<SermonItem[]>([]);
readonly loading = signal(true);
async ngOnInit() { try { this.items.set(await this.api.get<SermonItem[]>('/public/sermons')); } finally { this.loading.set(false); } }
}

@Component({
selector: 'app-sermon-detail',
standalone: true,
imports: [PageHero, SectionComponent, RouterLink, LoadingComponent, ErrorComponent, IconComponent, DatePipe],
template: `
    @if (loading()) { <app-section><app-loading></app-loading></app-section> }
    @else if (error()) { <app-section><app-err [text]="error()"></app-err></app-section> }
    @else {
      <app-phero [eyebrow]="s().series || 'Sermon'" [title]="s().title || ''" [lead]="s().preacher || ''" back="/sermons"></app-phero>
      <app-section>
        <div class="split">
          <div class="main col">
            @if (videoSrc()) { <div class="card" style="padding:0;overflow:hidden"><iframe [src]="videoSrc()" title="Sermon video" style="width:100%;aspect-ratio:16/9;border:0;display:block" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div> }
            <p class="sm muted">{{ s().date | date:'longDate' }}</p>
            <p class="lead">{{ s().summary }}</p>
            <div class="card col-s">
              <h3 class="h4">Scriptures</h3>
              <div class="row-s">
                @for (sc of s().scriptures || []; track sc) { <a class="btn btn-ghost btn-sm" routerLink="/bible" [queryParams]="{ ref: sc }"><app-icon name="book" [size]="16"></app-icon>{{ sc }}</a> }
                @if (!s().scriptures?.length) { <span class="sm muted">No scriptures linked.</span> }
              </div>
            </div>
            <div class="row-s">
              @if (s().audioUrl) { <a class="btn btn-ink btn-sm" [href]="s().audioUrl" target="_blank" rel="noopener">Listen to audio</a> }
              @if (s().notesPdf) { <a class="btn btn-ghost btn-sm" [href]="s().notesPdf" target="_blank" rel="noopener">Download notes</a> }
              <a class="btn btn-ghost btn-sm" routerLink="/watch">More sermons</a>
            </div>
          </div>
          <aside class="side card col-s">
            <h3 class="h4">Take it further</h3>
            <a class="btn btn-flame btn-block" routerLink="/app/sermon-notes">Sermon notes</a>
            <a class="btn btn-ghost btn-block" routerLink="/plan">Reading plan</a>
          </aside>
        </div>
      </app-section>
    }`,
})
export class SermonDetailPage implements OnInit {
private api = inject(ApiService);
private route = inject(ActivatedRoute);
private san = inject(DomSanitizer);
readonly s = signal<SermonItem>({ id: '', title: '', date: '' });
readonly loading = signal(true);
readonly error = signal('');
readonly videoSrc = signal<SafeResourceUrl | null>(null);
async ngOnInit() {
try {
const s = await this.api.get<SermonItem>('/public/sermons/' + this.route.snapshot.paramMap.get('id'));
this.s.set(s);
if (s.videoUrl) {
const m = /(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/|facebook\.com\/[^/]+\/videos\/)([\w-]+)/.exec(s.videoUrl);
const url = m && s.videoUrl.includes('youtu') ? `https://www.youtube.com/embed/${m[1]}` : s.videoUrl;
this.videoSrc.set(this.san.bypassSecurityTrustResourceUrl(url));
}
} catch (err) { this.error.set(err instanceof Error ? err.message : 'Sermon not found'); } finally { this.loading.set(false); }
}
}

@Component({
selector: 'app-series-page',
standalone: true,
imports: [PageHero, SectionComponent, LoadingComponent, EmptyComponent],
template: `<app-phero eyebrow="Series" title="Sermon series" lead="Walk through a whole series at your own pace."></app-phero>
  <app-section>@if (items().length === 0) { <app-empty icon="list" title="No series yet" text="Series will appear here."></app-empty> } @else { <div class="g3">@for (s of items(); track s._id) { <div class="card col-s"><h3 class="h4">{{ s.title }}</h3><p class="sm muted">{{ s.description }}</p></div> }</div> }</app-section>`,
})
export class SeriesPage implements OnInit {
private api = inject(ApiService);
readonly items = signal<{ _id: string; title: string; description?: string }[]>([]);
async ngOnInit() { try { this.items.set(await this.api.get('/public/series')); } catch { /* ignore */ } }
}

@Component({
selector: 'app-watch',
standalone: true,
imports: [PageHero, SectionComponent, RouterLink, LoadingComponent, DatePipe],
template: `<app-phero eyebrow="Watch" title="Watch the latest" lead="Missed Sunday? Catch up here."></app-phero>
  <app-section>
    @if (loading()) { <app-loading></app-loading> } @else { <div class="g3">@for (s of items(); track s.id) { <a class="card col-s" [routerLink]="['/sermon-detail', s.id]" style="text-decoration:none;color:inherit"><span class="eyebrow">{{ s.date | date:'d MMM' }}</span><h3 class="h4">{{ s.title }}</h3><span class="sm muted">{{ s.preacher }}</span></a> }</div> }
  </app-section>`,
})
export class WatchPage implements OnInit {
private api = inject(ApiService);
readonly items = signal<SermonItem[]>([]);
readonly loading = signal(true);
async ngOnInit() { try { this.items.set(await this.api.get<SermonItem[]>('/public/sermons')); } finally { this.loading.set(false); } }
}

@Component({
selector: 'app-live',
standalone: true,
imports: [PageHero, SectionComponent, RouterLink],
template: `<app-phero eyebrow="Live" title="Live service" lead="When we stream, the video appears here. Sundays from 09:00."></app-phero>
  <app-section><div class="card col"><h2 class="h3">Not live right now</h2><p class="sm muted">The next service starts Sunday at 09:00. Join us in person at Geneva Rd, South Hills or watch the latest sermon.</p><div class="row-s"><a class="btn btn-flame btn-sm" routerLink="/watch">Latest sermons</a><a class="btn btn-ghost btn-sm" routerLink="/events">Upcoming events</a></div></div></app-section>`,
})
export class LivePage {}

@Component({
selector: 'app-gallery',
standalone: true,
imports: [PageHero, SectionComponent, LoadingComponent, EmptyComponent],
template: `<app-phero eyebrow="Gallery" title="Life together" lead="Moments from our services, camps and serving."></app-phero>
  <app-section>
    @if (loading()) { <app-loading></app-loading> } @else if (items().length === 0) { <app-empty icon="image" title="No photos yet" text="Photos will appear here once approved."></app-empty> } @else {
      <div class="g3">@for (m of items(); track m._id) { <figure class="card col-s" style="padding:0;overflow:hidden;margin:0"><img [src]="m.thumbUrl || m.url" [alt]="m.title || 'Church photo'" loading="lazy" style="width:100%;aspect-ratio:4/3;object-fit:cover;display:block"><figcaption class="sm muted" style="padding:10px 14px">{{ m.title }} · {{ m.album }}</figcaption></figure> }</div>
    }
  </app-section>`,
})
export class GalleryPage implements OnInit {
private api = inject(ApiService);
readonly items = signal<{ _id: string; url: string; thumbUrl?: string; title?: string; album?: string }[]>([]);
readonly loading = signal(true);
async ngOnInit() { try { this.items.set(await this.api.get('/public/gallery')); } finally { this.loading.set(false); } }
}
