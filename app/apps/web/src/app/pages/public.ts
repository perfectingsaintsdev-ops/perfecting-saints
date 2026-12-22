import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { ApiService, isApiError } from '../core/api.service';
import { IconComponent, MarkComponent } from '../core/icons';
import { ToastService } from '../core/toast.service';
import { PageHero, LoadingComponent, EmptyComponent, ErrorComponent, SectionComponent, AvatarComponent, StatePageComponent } from '../ui/shared';

/* ---------- shared small helpers ---------- */
interface EventItem { id: string; title: string; slug: string; start: string; end?: string; place?: string; description?: string; category?: string; capacity?: number; goingCount?: number; rsvpOpen?: boolean }
interface SermonItem { id: string; title: string; date: string; preacher?: string; series?: string; videoUrl?: string; audioUrl?: string; notesPdf?: string; scriptures?: string[]; summary?: string }

@Component({
  selector: 'app-search-field',
  standalone: true,
  imports: [FormsModule, IconComponent],
  template: `<div class="field"><label class="lbl sr-only" [attr.for]="id">Search</label><input class="in" [id]="id" type="search" [placeholder]="placeholder" [(ngModel)]="value" (keyup.enter)="go()"><button class="btn btn-ink btn-sm" type="button" (click)="go()">Search</button></div>`,
})
export class SearchField {
  readonly id = 'search-' + Math.random().toString(36).slice(2, 7);
  placeholder = 'Search';
  value = '';
  submit = signal<string>('');
  go() { location.href = '/search?q=' + encodeURIComponent(this.value.trim()); }
}

/* ---------- Home ---------- */
@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink, IconComponent, MarkComponent, LoadingComponent, SectionComponent, DatePipe],
  template: `
    <section class="hero">
      <div class="wrap col" style="gap:20px">
        <span class="eyebrow">Welcome home</span>
        <h1 class="h1">Perfecting Centre Church</h1>
        <p class="lead" style="max-width:54ch">A family of believers in Johannesburg, growing in the love of God and serving our city. Come as you are.</p>
        <div class="row-s">
          <a class="btn btn-flame" routerLink="/new-here">I'm new here</a>
          <a class="btn btn-ghost-w" routerLink="/sermons">Watch a sermon</a>
          <a class="btn btn-ghost-w" routerLink="/bible">Read the Bible</a>
        </div>
      </div>
    </section>
    <app-section>
      <div class="col" style="gap:24px">
        <div class="row" style="justify-content:space-between"><h2 class="h2">What's next</h2><a class="btn btn-ghost btn-sm" routerLink="/events">All events</a></div>
        @if (loading()) { <app-loading></app-loading> }
        @else if (events().length === 0) { <p class="muted">Nothing on the calendar just yet. Check back soon.</p> }
        @else {
          <div class="g3">
            @for (e of events(); track e.id) {
              <a class="card col-s" [routerLink]="['/public-event-detail', e.slug]" style="text-decoration:none;color:inherit">
                <div class="row" style="justify-content:space-between"><span class="datebox" style="width:56px"><b style="font-size:22px">{{ e.start | date:'d' }}</b><span>{{ e.start | date:'MMM' }}</span></span><span class="pill">{{ e.category || 'event' }}</span></div>
                <h3 class="h4">{{ e.title }}</h3>
                <p class="sm muted">{{ e.place }}</p>
              </a>
            }
          </div>
        }
      </div>
    </app-section>
    <app-section [white]="true">
      <div class="g2">
        <div class="card col">
          <span class="eyebrow">Latest sermon</span>
          @if (latest(); as s) {
            <h2 class="h3">{{ s.title }}</h2>
            <p class="sm muted">{{ s.date | date:'longDate' }} · {{ s.preacher }}</p>
            <p class="sm">{{ s.summary }}</p>
            <div class="row-s"><a class="btn btn-flame btn-sm" [routerLink]="['/sermon-detail', s.id]">Watch</a>@if (s.scriptures?.length) { <a class="btn btn-ghost btn-sm" [routerLink]="['/bible']" [queryParams]="{ ref: s.scriptures?.[0] }">Read the scripture</a> }</div>
          } @else { <p class="muted">No sermons yet.</p> }
        </div>
        <div class="card-dark col">
          <span class="eyebrow">Sunday service</span>
          <h2 class="h3">Join us this Sunday</h2>
          @for (t of serviceTimes(); track t.name) { <p class="sm"><strong>{{ t.name }}</strong> · {{ t.day }} {{ t.time }} · {{ t.place }}</p> }
          <div class="row-s"><a class="btn btn-flame btn-sm" routerLink="/events">RSVP</a><a class="btn btn-ghost-w btn-sm" routerLink="/contact">Plan your visit</a></div>
        </div>
      </div>
    </app-section>
    <app-section>
      <div class="g4">
        @for (l of links; track l[0]) {
          <a class="card card-s col-s" [routerLink]="l[0]" style="text-decoration:none;color:inherit"><span class="av"><app-icon [name]="l[1]" [size]="20"></app-icon></span><span class="b">{{ l[2] }}</span><span class="sm muted">{{ l[3] }}</span></a>
        }
      </div>
    </app-section>`,
})
export class HomePage implements OnInit {
  private api = inject(ApiService);
  readonly events = signal<EventItem[]>([]);
  readonly latest = signal<SermonItem | null>(null);
  readonly serviceTimes = signal<{ name: string; day: string; time: string; place: string }[]>([]);
  readonly loading = signal(true);
  readonly links = [
    ['/bible', 'book', 'Read the Bible', 'KJV, WEB and more'],
    ['/devotional', 'star', 'Daily devotional', 'A word for today'],
    ['/prayer', 'heart', 'Prayer', 'Share a request'],
    ['/give', 'cash', 'Give', 'Bank and SnapScan'],
  ] as const;
  async ngOnInit() {
    try {
      const [ev, se, st] = await Promise.all([
        this.api.get<EventItem[]>('/public/events'),
        this.api.get<SermonItem[]>('/public/sermons'),
        this.api.get<{ serviceTimes?: { name: string; day: string; time: string; place: string }[] }>('/public/settings').catch(() => ({ serviceTimes: [] })),
      ]);
      this.events.set(ev.slice(0, 3));
      this.latest.set(se[0] ?? null);
      this.serviceTimes.set(st.serviceTimes ?? []);
    } finally { this.loading.set(false); }
  }
}

/* ---------- About / Leadership / Ministries / Ministry detail ---------- */
@Component({
  selector: 'app-about',
  standalone: true,
  imports: [PageHero, SectionComponent, RouterLink],
  template: `
    <app-phero eyebrow="About us" title="We are Perfecting Centre Church" lead="A family of believers in Johannesburg, growing in the love of God and serving our city."></app-phero>
    <app-section>
      <div class="split">
        <div class="main col">
          <h2 class="h2">Our vision</h2>
          <p class="lead">To see every person perfected in the love of God, rooted in the Word, and serving the city with practical love.</p>
          <div class="g2">
            <div class="card col-s"><span class="eyebrow">Worship</span><h3 class="h4">Encounter God together</h3><p class="sm muted">Spirit-filled services, prayer and praise where every generation is welcome.</p></div>
            <div class="card col-s"><span class="eyebrow">Word</span><h3 class="h4">Rooted in the Bible</h3><p class="sm muted">Sunday preaching, groups and reading plans that help you hear from God every day.</p></div>
            <div class="card col-s"><span class="eyebrow">Community</span><h3 class="h4">Family for every season</h3><p class="sm muted">Small groups, kids church, care teams and friendships that carry you.</p></div>
            <div class="card col-s"><span class="eyebrow">Mission</span><h3 class="h4">Love the city</h3><p class="sm muted">Serving our streets, schools and neighbours with practical hope.</p></div>
          </div>
        </div>
        <aside class="side card col-s">
          <h3 class="h4">Visit us</h3>
          <p class="sm">Geneva Rd, South Hills<br>Johannesburg, 2197</p>
          <p class="sm"><strong>Sunday Service</strong> 09:00</p>
          <a class="btn btn-flame btn-sm btn-block" routerLink="/new-here">Plan your visit</a>
          <a class="btn btn-ghost btn-sm btn-block" routerLink="/contact">Contact us</a>
        </aside>
      </div>
    </app-section>`,
})
export class AboutPage {}

@Component({
  selector: 'app-leadership',
  standalone: true,
  imports: [PageHero, SectionComponent, AvatarComponent],
  template: `
    <app-phero eyebrow="Leadership" title="Our leaders" lead="The pastors, elders and ministry leaders who serve Perfecting Centre Church."></app-phero>
    <app-section>
      <div class="g3">
        @for (p of people; track p.name) {
          <div class="card col-s"><app-avatar [name]="p.name" [large]="true"></app-avatar><h3 class="h4">{{ p.name }}</h3><p class="sm" style="color:var(--indigo);font-weight:700">{{ p.role }}</p><p class="sm muted">{{ p.note }}</p></div>
        }
      </div>
    </app-section>`,
})
export class LeadershipPage {
  readonly people = [
    { name: 'Sipho Dlamini', role: 'Lead pastor', note: 'Teaching, pastoral care and vision.' },
    { name: 'Lerato Molefe', role: 'Youth leader', note: 'Leading the youth and choir.' },
    { name: 'Naledi Khumalo', role: 'Church administrator', note: 'Office, membership and operations.' },
    { name: 'Pieter van Wyk', role: 'Treasurer', note: 'Finance records and giving.' },
    { name: 'Mandla Mokoena', role: 'Secretary', note: 'Communications and life events.' },
    { name: 'Thandi Dlamini', role: "Women's ministry", note: 'Sisters in faith and support.' },
  ];
}

interface MinistryItem { _id: string; name: string; description?: string; day?: string; time?: string; place?: string; capacity?: number }

@Component({
  selector: 'app-ministries',
  standalone: true,
  imports: [PageHero, SectionComponent, RouterLink, LoadingComponent, EmptyComponent],
  template: `
    <app-phero eyebrow="Ministries" title="Find your place" lead="Every member has a gift. These are the ministries where you can serve and belong."></app-phero>
    <app-section>
      @if (loading()) { <app-loading></app-loading> }
      @else if (items().length === 0) { <app-empty icon="users" title="No ministries listed yet" text="Check back soon."></app-empty> }
      @else {
        <div class="g3">
          @for (m of items(); track m._id) {
            <a class="card col-s" [routerLink]="['/ministry-detail', m._id]" style="text-decoration:none;color:inherit">
              <span class="eyebrow">Ministry</span><h3 class="h4">{{ m.name }}</h3><p class="sm muted">{{ m.description }}</p>
              <span class="sm muted">{{ m.day }} {{ m.time }} · {{ m.place }}</span>
            </a>
          }
        </div>
      }
    </app-section>`,
})
export class MinistriesPage implements OnInit {
  private api = inject(ApiService);
  readonly items = signal<MinistryItem[]>([]);
  readonly loading = signal(true);
  async ngOnInit() { try { this.items.set(await this.api.get<MinistryItem[]>('/public/ministries')); } finally { this.loading.set(false); } }
}

@Component({
  selector: 'app-ministry-detail',
  standalone: true,
  imports: [PageHero, SectionComponent, RouterLink],
  template: `
    <app-phero eyebrow="Ministry" [title]="item().name || 'Ministry'" [lead]="item().description || ''" back="/ministries"></app-phero>
    <app-section>
      <div class="split">
        <div class="main card col"><h2 class="h3">Meets</h2><p>{{ item().day || 'Weekly' }} {{ item().time || '' }}</p><p class="sm muted">{{ item().place }}</p></div>
        <aside class="side card col-s"><h3 class="h4">Want to join?</h3><p class="sm muted">Send us your details and the ministry leader will be in touch.</p><a class="btn btn-flame btn-block" routerLink="/volunteer">Serve with us</a><a class="btn btn-ghost btn-block" routerLink="/contact">Ask a question</a></aside>
      </div>
    </app-section>`,
})
export class MinistryDetailPage implements OnInit {
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  readonly item = signal<{ name?: string; description?: string; day?: string; time?: string; place?: string }>({});
  async ngOnInit() {
    try {
      const all = await this.api.get<{ _id: string; name: string; description?: string; day?: string; time?: string; place?: string }[]>('/public/ministries');
      this.item.set(all.find((m) => m._id === this.route.snapshot.paramMap.get('id')) ?? {});
    } catch { /* ignore */ }
  }
}
