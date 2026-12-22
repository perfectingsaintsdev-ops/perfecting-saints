import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { DatePipe, NgClass } from '@angular/common';
import { ApiService, isApiError } from '../core/api.service';
import { IconComponent } from '../core/icons';
import { ToastService } from '../core/toast.service';
import { PageHero, LoadingComponent, EmptyComponent, SectionComponent, StatePageComponent } from '../ui/shared';


@Component({
  selector: 'app-simple-form',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="card col" style="gap:14px">
      <ng-content/>
      <input type="text" name="website" [(ngModel)]="honeypot" style="display:none" tabindex="-1" autocomplete="off" aria-hidden="true">
      <div class="row-s"><button class="btn btn-flame" type="button" (click)="submit()" [disabled]="busy()">{{ busy() ? 'Sending...' : submitLabel }}</button></div>
      @if (done()) { <div class="card-s" style="background:var(--okbg);color:var(--ok)" role="status">{{ done() }}</div> }
    </div>`,
})
export class SimpleForm {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  @Input() submitLabel = 'Send';
  honeypot = '';
  busy = signal(false);
  done = signal('');
  @Input() endpoint = '';
  @Input() payload: () => Record<string, unknown> = () => ({});
  @Input() afterSave: () => void = () => undefined;
  async submit() {
    this.busy.set(true);
    try {
      const res = await this.api.post<{ message?: string }>(this.endpoint, { ...this.payload(), website: this.honeypot });
      this.done.set(res.message ?? 'Thank you. We have received your message.');
      this.afterSave();
      this.toast.ok('Sent');
    } catch (err) {
      if (isApiError(err) && err.fields) this.toast.bad(Object.values(err.fields)[0] ?? err.message);
      else this.toast.bad(err instanceof Error ? err.message : 'Could not send. Please try again.');
    } finally { this.busy.set(false); }
  }
}

/* =================== New here =================== */
@Component({
  selector: 'app-new-here',
  standalone: true,
  imports: [PageHero, SectionComponent, FormsModule, RouterLink, SimpleForm],
  template: `
    <app-phero eyebrow="I'm new" title="We would love to meet you" lead="Tell us a little about yourself and our welcome team will look out for you on Sunday."></app-phero>
    <app-section>
      <div class="split">
        <div class="main">
          <app-simple-form submitLabel="Send my details" endpoint="/public/visit-request" [payload]="payload" [afterSave]="clear">
            <div class="fgrid">
              <div class="field"><label class="lbl" for="nh-name">Your name</label><input class="in" id="nh-name" [(ngModel)]="form.name" name="name" autocomplete="name"></div>
              <div class="field"><label class="lbl" for="nh-cell">Cell number</label><input class="in" id="nh-cell" [(ngModel)]="form.cell" name="cell" type="tel" autocomplete="tel"></div>
              <div class="field"><label class="lbl" for="nh-mail">Email (optional)</label><input class="in" id="nh-mail" [(ngModel)]="form.email" name="email" type="email" autocomplete="email"></div>
              <div class="field"><label class="lbl" for="nh-area">Suburb or area</label><input class="in" id="nh-area" [(ngModel)]="form.area" name="area" autocomplete="address-level2"></div>
            </div>
            <div class="field"><label class="lbl" for="nh-note">Anything we should know? (optional)</label><textarea class="ta" id="nh-note" [(ngModel)]="form.note" name="note"></textarea></div>
          </app-simple-form>
        </div>
        <aside class="side card col-s">
          <h3 class="h4">What to expect</h3>
          <p class="sm">A warm welcome, about 90 minutes of praise, the Word and prayer. Kids have their own programme.</p>
          <p class="sm"><strong>Sunday 09:00</strong><br>Geneva Rd, South Hills, Johannesburg, 2197</p>
          <a class="btn btn-ghost btn-sm" routerLink="/contact">Contact us instead</a>
        </aside>
      </div>
    </app-section>`,
})
export class NewHerePage {
  form = { name: '', cell: '', email: '', area: '', note: '' };
  payload = () => ({ ...this.form });
  clear = () => { this.form = { name: '', cell: '', email: '', area: '', note: '' }; };
}

/* =================== Contact =================== */
@Component({
  selector: 'app-contact',
  standalone: true,
  imports: [PageHero, SectionComponent, FormsModule, RouterLink, SimpleForm],
  template: `
    <app-phero eyebrow="Contact" title="Get in touch" lead="Questions, prayer or practical needs. We read every message."></app-phero>
    <app-section>
      <div class="split">
        <div class="main">
          <app-simple-form submitLabel="Send message" endpoint="/public/contact" [payload]="payload" [afterSave]="clear">
            <div class="fgrid">
              <div class="field"><label class="lbl" for="c-name">Your name</label><input class="in" id="c-name" [(ngModel)]="form.name" name="name" autocomplete="name"></div>
              <div class="field"><label class="lbl" for="c-email">Email</label><input class="in" id="c-email" [(ngModel)]="form.email" name="email" type="email" autocomplete="email"></div>
              <div class="field"><label class="lbl" for="c-phone">Phone (optional)</label><input class="in" id="c-phone" [(ngModel)]="form.phone" name="phone" type="tel" autocomplete="tel"></div>
              <div class="field"><label class="lbl" for="c-subject">Subject</label><input class="in" id="c-subject" [(ngModel)]="form.subject" name="subject"></div>
            </div>
            <div class="field"><label class="lbl" for="c-msg">Message</label><textarea class="ta" id="c-msg" [(ngModel)]="form.message" name="message"></textarea></div>
          </app-simple-form>
        </div>
        <aside class="side card col-s">
          <h3 class="h4">Church office</h3>
          <p class="sm">Geneva Rd, South Hills, Johannesburg, 2197</p>
          <p class="sm"><a href="tel:+27215550100">+27 21 555 0100</a></p>
          <p class="sm"><a href="mailto:hello@perfectingsaints.org">hello@perfectingsaints.org</a></p>
          <a class="btn btn-ghost btn-sm" routerLink="/prayer">Send a prayer request</a>
          <a class="btn btn-ghost btn-sm" routerLink="/care-request">Request care</a>
        </aside>
      </div>
    </app-section>`,
})
export class ContactPage {
  form = { name: '', email: '', phone: '', subject: '', message: '' };
  payload = () => ({ ...this.form });
  clear = () => { this.form = { name: '', email: '', phone: '', subject: '', message: '' }; };
}

/* =================== Prayer page (public) =================== */
@Component({
  selector: 'app-prayer',
  standalone: true,
  imports: [PageHero, SectionComponent, FormsModule, RouterLink, SimpleForm],
  template: `
    <app-phero eyebrow="Prayer" title="Let us pray with you" lead="Share a request. Our prayer team prays over every one. You choose what stays private."></app-phero>
    <app-section>
      <div class="split">
        <div class="main">
          <app-simple-form submitLabel="Send prayer request" endpoint="/public/prayer" [payload]="payload" [afterSave]="clear">
            <div class="field"><label class="lbl" for="p-text">Your prayer request</label><textarea class="ta" id="p-text" [(ngModel)]="form.text" name="text"></textarea></div>
            <div class="fgrid">
              <div class="field"><label class="lbl" for="p-vis">Who can see it?</label>
                <select class="sel" id="p-vis" [(ngModel)]="form.visibility" name="visibility">
                  <option value="private">Private - prayer team only</option>
                  <option value="wall-named">On the prayer wall with my name</option>
                  <option value="wall-anon">On the prayer wall anonymously</option>
                </select>
              </div>
              <div class="field"><label class="lbl" for="p-name">Your name (optional)</label><input class="in" id="p-name" [(ngModel)]="form.name" name="name" autocomplete="name"></div>
            </div>
            <label class="chk" for="p-anon"><input type="checkbox" id="p-anon" [(ngModel)]="form.anonymous" name="anonymous"><span>Post anonymously</span></label>
          </app-simple-form>
        </div>
        <aside class="side card col-s">
          <h3 class="h4">Need someone to talk to?</h3>
          <p class="sm muted">Our prayer team and pastors are here for you.</p>
          <a class="btn btn-ink btn-sm btn-block" routerLink="/care-request">Request care</a>
          <a class="btn btn-ghost btn-sm btn-block" routerLink="/counselling">Counselling</a>
        </aside>
      </div>
    </app-section>`,
})
export class PrayerPage {
  form = { text: '', visibility: 'private', name: '', anonymous: false };
  payload = () => ({ ...this.form });
  clear = () => { this.form = { text: '', visibility: 'private', name: '', anonymous: false }; };
}

/* =================== Testimonies =================== */
@Component({
  selector: 'app-testimonies',
  standalone: true,
  imports: [PageHero, SectionComponent, RouterLink, LoadingComponent, EmptyComponent, IconComponent],
  template: `
    <app-phero eyebrow="Testimonies" title="What God has done" lead="Stories of God's goodness from our church family."></app-phero>
    <app-section>
      @if (loading()) { <app-loading></app-loading> }
      @else if (items().length === 0) { <app-empty icon="heart" title="No testimonies yet" text="Be the first to share what God has done."></app-empty> }
      @else {
        <div class="g2">
          @for (t of items(); track t._id) { <div class="card col-s"><span class="eyebrow">{{ t.anonymous ? 'Anonymous' : (t.name || 'Anonymous') }}</span><h3 class="h4">{{ t.title }}</h3><p class="sm">{{ t.body }}</p></div> }
        </div>
      }
      <div class="row-s" style="margin-top:24px"><a class="btn btn-flame" routerLink="/testimony-new"><app-icon name="plus" [size]="18"></app-icon>Share your testimony</a></div>
    </app-section>`,
})
export class TestimoniesPage implements OnInit {
  private api = inject(ApiService);
  readonly items = signal<{ _id: string; name?: string; anonymous?: boolean; title: string; body?: string }[]>([]);
  readonly loading = signal(true);
  async ngOnInit() { try { this.items.set(await this.api.get('/public/testimonies')); } catch { /* ignore */ } finally { this.loading.set(false); } }
}

@Component({
  selector: 'app-testimony-new',
  standalone: true,
  imports: [PageHero, SectionComponent, FormsModule, SimpleForm],
  template: `
    <app-phero eyebrow="Testimony" title="Share what God has done" lead="Your story can encourage someone else. We review every testimony before it is published." back="/testimonies"></app-phero>
    <app-section>
      <div style="max-width:680px">
        <app-simple-form submitLabel="Send testimony" endpoint="/public/testimony" [payload]="payload" [afterSave]="clear">
          <div class="field"><label class="lbl" for="t-name">Your name (optional)</label><input class="in" id="t-name" [(ngModel)]="form.name" name="name" autocomplete="name"></div>
          <div class="field"><label class="lbl" for="t-title">Title</label><input class="in" id="t-title" [(ngModel)]="form.title" name="title"></div>
          <div class="field"><label class="lbl" for="t-body">Your testimony</label><textarea class="ta" id="t-body" [(ngModel)]="form.body" name="body"></textarea></div>
          <label class="chk" for="t-anon"><input type="checkbox" id="t-anon" [(ngModel)]="form.anonymous" name="anonymous"><span>Publish anonymously</span></label>
          <label class="chk" for="t-cname"><input type="checkbox" id="t-cname" [(ngModel)]="form.consentName" name="consentName"><span>You may use my name when you publish it</span></label>
        </app-simple-form>
      </div>
    </app-section>`,
})
export class TestimonyNewPage {
  form = { name: '', title: '', body: '', anonymous: false, consentName: false };
  payload = () => ({ name: this.form.name, title: this.form.title, body: this.form.body, anonymous: this.form.anonymous, consent: { name: this.form.consentName, photo: false } });
  clear = () => { this.form = { name: '', title: '', body: '', anonymous: false, consentName: false }; };
}

/* =================== Care request =================== */
@Component({
  selector: 'app-care-request',
  standalone: true,
  imports: [PageHero, SectionComponent, FormsModule, RouterLink, SimpleForm],
  template: `
    <app-phero eyebrow="Request care" title="Let us care for you" lead="Hospital visits, prayer, a meal, or someone to talk to. Our care team will contact you." back="/prayer"></app-phero>
    <app-section>
      <div class="split">
        <div class="main">
          <app-simple-form submitLabel="Request care" endpoint="/public/care-request" [payload]="payload" [afterSave]="clear">
            <div class="fgrid">
              <div class="field"><label class="lbl" for="cr-name">Your name</label><input class="in" id="cr-name" [(ngModel)]="form.name" name="name" autocomplete="name"></div>
              <div class="field"><label class="lbl" for="cr-cell">Cell number</label><input class="in" id="cr-cell" [(ngModel)]="form.cell" name="cell" type="tel" autocomplete="tel"></div>
              <div class="field"><label class="lbl" for="cr-type">What do you need?</label>
                <select class="sel" id="cr-type" [(ngModel)]="form.type" name="type"><option value="general">General care</option><option value="prayer">Prayer</option><option value="hospital">Hospital or home visit</option><option value="grief">Grief and loss</option><option value="meal">A meal</option><option value="counselling">Counselling</option></select>
              </div>
              <div class="field"><label class="lbl" for="cr-urg">How urgent is it?</label>
                <select class="sel" id="cr-urg" [(ngModel)]="form.urgency" name="urgency"><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select>
              </div>
            </div>
            <div class="field"><label class="lbl" for="cr-msg">Tell us more</label><textarea class="ta" id="cr-msg" [(ngModel)]="form.message" name="message"></textarea></div>
          </app-simple-form>
        </div>
        <aside class="side card-dark col-s">
          <span class="eyebrow">In an emergency</span>
          <p class="sm">If someone is in danger or at risk, call 10111 or the crisis line 0861 322 322 immediately.</p>
        </aside>
      </div>
    </app-section>`,
})
export class CareRequestPage {
  form = { name: '', cell: '', type: 'general', urgency: 'normal', message: '' };
  payload = () => ({ ...this.form });
  clear = () => { this.form = { name: '', cell: '', type: 'general', urgency: 'normal', message: '' }; };
}

/* =================== Volunteer =================== */
@Component({
  selector: 'app-volunteer',
  standalone: true,
  imports: [PageHero, SectionComponent, FormsModule, SimpleForm],
  template: `
    <app-phero eyebrow="Serve with us" title="Use your gifts" lead="Every member has a place. Tell us where you would like to serve."></app-phero>
    <app-section>
      <div style="max-width:720px">
        <app-simple-form submitLabel="Send application" endpoint="/public/volunteer" [payload]="payload" [afterSave]="clear">
          <div class="fgrid">
            <div class="field"><label class="lbl" for="v-name">Your name</label><input class="in" id="v-name" [(ngModel)]="form.name" name="name" autocomplete="name"></div>
            <div class="field"><label class="lbl" for="v-cell">Cell number</label><input class="in" id="v-cell" [(ngModel)]="form.cell" name="cell" type="tel" autocomplete="tel"></div>
            <div class="field"><label class="lbl" for="v-email">Email (optional)</label><input class="in" id="v-email" [(ngModel)]="form.email" name="email" type="email" autocomplete="email"></div>
            <div class="field"><label class="lbl" for="v-avail">Availability</label><input class="in" id="v-avail" [(ngModel)]="form.availability" name="availability" placeholder="e.g. Sundays, weekdays"></div>
          </div>
          <fieldset class="field" style="border:0;padding:0"><legend class="lbl">Teams you are interested in</legend>
            <div class="row" style="gap:8px 18px">
              @for (t of teams; track t) { <label class="chk" [attr.for]="'vt-' + t"><input type="checkbox" [id]="'vt-' + t" [checked]="form.teams.includes(t)" (change)="toggle(t, $any($event.target).checked)"><span>{{ t }}</span></label> }
            </div>
          </fieldset>
          <div class="field"><label class="lbl" for="v-exp">Experience (optional)</label><textarea class="ta" id="v-exp" [(ngModel)]="form.experience" name="experience"></textarea></div>
          <label class="chk" for="v-safety"><input type="checkbox" id="v-safety" [(ngModel)]="form.safetyAck" name="safetyAck"><span>I understand that working with children needs a safety check and clearance.</span></label>
        </app-simple-form>
      </div>
    </app-section>`,
})
export class VolunteerPage {
  readonly teams = ['Welcome and ushers', 'Kids church', 'Youth', 'Choir and worship', 'Media and sound', 'Prayer team', 'Care team', 'Hospitality and tea'];
  form = { name: '', cell: '', email: '', availability: '', teams: [] as string[], experience: '', safetyAck: false };
  toggle(t: string, on: boolean) { this.form.teams = on ? [...this.form.teams, t] : this.form.teams.filter((x) => x !== t); }
  payload = () => ({ ...this.form });
  clear = () => { this.form = { name: '', cell: '', email: '', availability: '', teams: [], experience: '', safetyAck: false }; };
}

/* =================== Life events =================== */
@Component({
  selector: 'app-requests',
  standalone: true,
  imports: [PageHero, SectionComponent, FormsModule, SimpleForm],
  template: `
    <app-phero eyebrow="Life events" title="Baptism, marriage and more" lead="Let the church office know about a life event and we will walk through the next steps with you."></app-phero>
    <app-section>
      <div style="max-width:640px">
        <app-simple-form submitLabel="Send request" endpoint="/public/requests" [payload]="payload" [afterSave]="clear">
          <div class="field"><label class="lbl" for="rq-type">What is the event?</label>
            <select class="sel" id="rq-type" [(ngModel)]="form.type" name="type"><option value="baptism">Baptism</option><option value="dedication">Child dedication</option><option value="marriage">Marriage</option><option value="membership">Membership</option><option value="funeral">Funeral</option><option value="other">Other</option></select>
          </div>
          <div class="fgrid">
            <div class="field"><label class="lbl" for="rq-name">Your name</label><input class="in" id="rq-name" [(ngModel)]="form.name" name="name" autocomplete="name"></div>
            <div class="field"><label class="lbl" for="rq-cell">Cell number</label><input class="in" id="rq-cell" [(ngModel)]="form.cell" name="cell" type="tel" autocomplete="tel"></div>
            <div class="field"><label class="lbl" for="rq-email">Email (optional)</label><input class="in" id="rq-email" [(ngModel)]="form.email" name="email" type="email" autocomplete="email"></div>
          </div>
          <div class="field"><label class="lbl" for="rq-det">Details (optional)</label><textarea class="ta" id="rq-det" [(ngModel)]="form.details" name="details"></textarea></div>
        </app-simple-form>
      </div>
    </app-section>`,
})
export class RequestsPage {
  form = { type: 'baptism', name: '', cell: '', email: '', details: '' };
  payload = () => ({ ...this.form });
  clear = () => { this.form = { type: 'baptism', name: '', cell: '', email: '', details: '' }; };
}

/* =================== Counselling =================== */
@Component({
  selector: 'app-counselling',
  standalone: true,
  imports: [PageHero, SectionComponent, RouterLink],
  template: `
    <app-phero eyebrow="Counselling" title="A safe place to talk" lead="Confidential pastoral counselling for individuals, couples and families."></app-phero>
    <app-section>
      <div class="g2">
        <div class="card col"><h2 class="h3">What to expect</h2><p class="sm">A confidential conversation with a pastor or trained counsellor. We listen, pray with you and agree on next steps.</p><p class="sm muted">Everything you share stays between you and the counsellor.</p></div>
        <div class="card col-s"><h3 class="h4">Book a conversation</h3><p class="sm muted">Tell us a little and we will call you to arrange a time.</p><a class="btn btn-flame" routerLink="/care-request">Request a conversation</a><a class="btn btn-ghost" routerLink="/contact">Contact the office</a></div>
      </div>
    </app-section>`,
})
export class CounsellingPage {}

/* =================== Give =================== */
@Component({
  selector: 'app-give',
  standalone: true,
  imports: [PageHero, SectionComponent, LoadingComponent],
  template: `
    <app-phero eyebrow="Give" title="Generosity changes lives" lead="Your giving supports worship, kids, outreach and care in our city."></app-phero>
    <app-section>
      <div class="g2">
        <div class="card col-s"><h2 class="h3">Bank transfer or EFT</h2>
          @if (bank().bank) { <p class="sm"><strong>Bank</strong> {{ bank().bank }}</p><p class="sm"><strong>Account</strong> {{ bank().account }}</p><p class="sm"><strong>Branch</strong> {{ bank().branch }}</p><p class="sm"><strong>Reference</strong> {{ bank().ref }}</p> } @else { <p class="sm muted">Bank details are not set up yet.</p> }
        </div>
        <div class="card col-s"><h2 class="h3">Other ways</h2><p class="sm">SnapScan and card giving will be linked here by the office.</p><p class="sm muted">No payments are processed in this app.</p></div>
      </div>
    </app-section>`,
})
export class GivePage implements OnInit {
  private api = inject(ApiService);
  readonly bank = signal<{ bank?: string; account?: string; branch?: string; ref?: string }>({});
  async ngOnInit() { try { const s = await this.api.get<{ bankDetails?: { bank?: string; account?: string; branch?: string; ref?: string } }>('/public/settings'); this.bank.set(s.bankDetails ?? {}); } catch { /* ignore */ } }
}

/* =================== Kids =================== */
@Component({
  selector: 'app-kids',
  standalone: true,
  imports: [PageHero, SectionComponent, RouterLink],
  template: `
    <app-phero eyebrow="Kids church" title="A place for kids to grow" lead="Fun, safe and Bible-based classes for children from 2 to 12, every Sunday."></app-phero>
    <app-section>
      <div class="g3">
        @for (c of classes; track c.name) { <div class="card col-s"><span class="eyebrow">{{ c.ages }}</span><h3 class="h4">{{ c.name }}</h3><p class="sm muted">{{ c.note }}</p></div> }
      </div>
      <div class="card col-s" style="margin-top:24px">
        <h3 class="h4">Check your child in with the app</h3>
        <p class="sm muted">Members can check in kids before the service, get a pickup code and print allergy labels.</p>
        <div class="row-s"><a class="btn btn-flame btn-sm" routerLink="/app/kids-checkin">Check in kids</a><a class="btn btn-ghost btn-sm" routerLink="/app/member-login">Member login</a></div>
      </div>
    </app-section>`,
})
export class KidsPage {
  readonly classes = [
    { name: 'Little lambs', ages: '2-4', note: 'Play, songs and a simple Bible story.' },
    { name: 'Bright stars', ages: '5-7', note: 'Bible stories, crafts and games.' },
    { name: 'Explorers', ages: '8-12', note: 'Deeper Bible teaching and discussion.' },
  ];
}

/* =================== Privacy, Terms =================== */
@Component({
  selector: 'app-privacy',
  standalone: true,
  imports: [PageHero, SectionComponent, RouterLink],
  template: `
    <app-phero eyebrow="Privacy and POPIA" title="Your privacy matters" lead="How Perfecting Centre Church collects, uses and protects your personal information."></app-phero>
    <app-section>
      <div class="split">
        <div class="main card col">
          <h2 class="h3">What we collect</h2><p class="sm">Your name, cell number, email, address or area, family details, giving records and the ways you are involved in the church.</p>
          <h2 class="h3">Why we collect it</h2><p class="sm">To care for you, run services and events, keep you updated and meet legal and safety obligations.</p>
          <h2 class="h3">How we protect it</h2><p class="sm">Access is limited by role. Pastoral notes and care requests are only visible to pastors and the care team, and every read is logged in an audit trail.</p>
          <h2 class="h3">Your rights</h2><p class="sm">You may ask for a copy of your information, correct it, or ask us to delete it. You may also opt out of communications at any time.</p>
        </div>
        <aside class="side card col-s"><h3 class="h4">Make a request</h3><p class="sm muted">Members can request an export or deletion from the app.</p><a class="btn btn-ink btn-sm btn-block" routerLink="/app/member-settings">Privacy settings</a><a class="btn btn-ghost btn-sm btn-block" routerLink="/contact">Contact the office</a></aside>
      </div>
    </app-section>`,
})
export class PrivacyPage {}

@Component({
  selector: 'app-terms',
  standalone: true,
  imports: [PageHero, SectionComponent],
  template: `
    <app-phero eyebrow="Terms and accessibility" title="Using this app" lead="The simple rules for using the Perfecting Centre Church app and website."></app-phero>
    <app-section>
      <div class="main card col">
        <h2 class="h3">Accessibility</h2><p class="sm">We aim for WCAG 2.2 AA: real buttons and links, 44px targets, labels on every input, visible focus and screen reader friendly toasts.</p>
        <h2 class="h3">Your account</h2><p class="sm">Keep your password safe. Tell the office if you think someone else has access to your account.</p>
        <h2 class="h3">Content</h2><p class="sm">Sermons, photos and testimonies belong to the church or the person who shared them. Photos are only published with consent.</p>
        <h2 class="h3">Bible</h2><p class="sm">Bible text is KJV, WEB and other public-domain or freely licensed translations. The Bible Reader keeps your notes and highlights on your device.</p>
      </div>
    </app-section>`,
})
export class TermsPage {}

/* =================== Devotional =================== */
@Component({
  selector: 'app-devotional',
  standalone: true,
  imports: [PageHero, SectionComponent, RouterLink],
  template: `
    <app-phero eyebrow="Daily devotional" title="Today's word" lead="A short reading to start your day."></app-phero>
    <app-section>
      <div class="split">
        <div class="main card-dark col" style="gap:12px">
          <span class="eyebrow">Psalm 23</span>
          <p class="verse">“The Lord is my shepherd; I shall not want. He maketh me to lie down in green pastures: he leadeth me beside the still waters.”</p>
          <span class="sm">Psalm 23:1-2</span>
          <div class="row-s"><a class="btn btn-flame btn-sm" routerLink="/bible" [queryParams]="{ ref: 'PSA.23' }">Read Psalm 23</a><a class="btn btn-ghost-w btn-sm" routerLink="/plan">Start a reading plan</a></div>
        </div>
        <aside class="side card col-s">
          <h3 class="h4">Reflect</h3><p class="sm">Where do you need to let the Shepherd lead you today?</p>
          <a class="btn btn-ink btn-sm btn-block" routerLink="/app/journal">Write in your journal</a>
        </aside>
      </div>
    </app-section>`,
})
export class DevotionalPage {}

/* =================== News =================== */
@Component({
  selector: 'app-news',
  standalone: true,
  imports: [PageHero, SectionComponent, LoadingComponent, EmptyComponent, DatePipe, NgClass],
  template: `
    <app-phero eyebrow="Announcements" title="News and notices" lead="The latest from the church office."></app-phero>
    <app-section>
      @if (loading()) { <app-loading></app-loading> } @else if (items().length === 0) { <app-empty icon="mega" title="No announcements yet" text="Notices will appear here."></app-empty> } @else {
        <div class="col">
          @for (n of items(); track n._id) {
            <div class="card col-s"><div class="row-s"><span class="pill" [class.flame]="n.urgent">{{ n.category || 'general' }}</span><span class="sm muted">{{ n.sentAt | date:'longDate' }}</span></div><h2 class="h3">{{ n.title }}</h2><p class="sm">{{ n.body }}</p></div>
          }
        </div>
      }
    </app-section>`,
})
export class NewsPage implements OnInit {
  private api = inject(ApiService);
  readonly items = signal<{ _id: string; title: string; body?: string; category?: string; urgent?: boolean; sentAt?: string }[]>([]);
  readonly loading = signal(true);
  async ngOnInit() { try { this.items.set(await this.api.get('/public/news')); } catch { /* ignore */ } finally { this.loading.set(false); } }
}

@Component({
  selector: 'app-news-article',
  standalone: true,
  imports: [PageHero, SectionComponent, RouterLink],
  template: `<app-phero eyebrow="Announcement" [title]="n().title || 'Announcement'" back="/news"></app-phero><app-section><div class="main card col"><p class="sm">{{ n().body }}</p><a class="btn btn-ghost btn-sm" routerLink="/news">All announcements</a></div></app-section>`,
})
export class NewsArticlePage implements OnInit {
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  readonly n = signal<{ title?: string; body?: string }>({});
  async ngOnInit() { try { this.n.set(await this.api.get('/public/news/' + this.route.snapshot.paramMap.get('slug'))); } catch { /* ignore */ } }
}

/* =================== Site search =================== */
@Component({
  selector: 'app-search',
  standalone: true,
  imports: [PageHero, SectionComponent, RouterLink, FormsModule, LoadingComponent, IconComponent],
  template: `
    <app-phero eyebrow="Search" title="Search the site" lead="Find events, sermons, announcements and pages."></app-phero>
    <app-section>
      <div class="row-s" style="margin-bottom:20px">
        <input class="in" style="max-width:420px" type="search" [(ngModel)]="q" (keyup.enter)="run()" placeholder="Search" aria-label="Search">
        <button class="btn btn-ink" type="button" (click)="run()"><app-icon name="search" [size]="18"></app-icon>Search</button>
      </div>
      @if (loading()) { <app-loading></app-loading> }
      @else if (searched()) {
        @if (empty()) { <p class="muted">No results for “{{ q }}”.</p> }
        <div class="col">
          @for (e of res().events; track e.id) { <a class="li" [routerLink]="['/public-event-detail', e.slug]"><span class="pill">Event</span><span class="sp b">{{ e.title }}</span></a> }
          @for (s of res().sermons; track s.id) { <a class="li" [routerLink]="['/sermon-detail', s.id]"><span class="pill">Sermon</span><span class="sp b">{{ s.title }}</span></a> }
          @for (n of res().news; track n.id) { <a class="li" [routerLink]="['/news-article', n.slug]"><span class="pill">News</span><span class="sp b">{{ n.title }}</span></a> }
          @for (p of res().pages; track p.slug) { <a class="li" [routerLink]="['/page', p.slug]"><span class="pill">Page</span><span class="sp b">{{ p.title }}</span></a> }
        </div>
      }
    </app-section>`,
})
export class SearchPage implements OnInit {
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  q = '';
  loading = signal(false);
  searched = signal(false);
  readonly res = signal<{ events: { id: string; title: string; slug: string }[]; sermons: { id: string; title: string }[]; news: { id: string; title: string; slug: string }[]; pages: { slug: string; title: string }[] }>({ events: [], sermons: [], news: [], pages: [] });
  empty = () => { const r = this.res(); return !r.events.length && !r.sermons.length && !r.news.length && !r.pages.length; };
  ngOnInit() { this.q = this.route.snapshot.queryParamMap.get('q') ?? ''; if (this.q) void this.run(); }
  async run() {
    this.loading.set(true);
    try { this.res.set(await this.api.get('/public/search?q=' + encodeURIComponent(this.q.trim()))); this.searched.set(true); } finally { this.loading.set(false); }
  }
}

/* =================== Generic CMS page =================== */
@Component({
  selector: 'app-cms-page',
  standalone: true,
  imports: [PageHero, SectionComponent],
  template: `<app-phero eyebrow="Page" [title]="p().title || 'Page'"></app-phero><app-section><div class="main card col">@for (s of p().sections || []; track $index) { <h2 class="h3">{{ s.data?.heading }}</h2><p class="sm">{{ s.data?.body }}</p> }</div></app-section>`,
})
export class CmsPage implements OnInit {
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  readonly p = signal<{ title?: string; sections?: { data?: { heading?: string; body?: string } }[] }>({});
  async ngOnInit() { try { this.p.set(await this.api.get('/public/pages/' + this.route.snapshot.paramMap.get('slug'))); } catch { /* ignore */ } }
}

/* =================== Thank you, 404, states =================== */
@Component({
  selector: 'app-thank-you',
  standalone: true,
  imports: [SectionComponent, RouterLink],
  template: `<app-section><div class="card col" style="align-items:center;text-align:center;max-width:560px;margin:0 auto"><span class="av av-l">✓</span><h1 class="h2">Thank you</h1><p class="lead">We have received your message and will be in touch soon.</p><a class="btn btn-ink" routerLink="/">Back to home</a></div></app-section>`,
})
export class ThankYouPage {}

@Component({
  selector: 'app-not-found',
  standalone: true,
  imports: [RouterLink, SectionComponent],
  template: `<app-section><div class="card col" style="align-items:flex-start;max-width:560px;margin:0 auto"><span class="pill bad">404</span><h1 class="h2">Page not found</h1><p class="lead">The page you are looking for does not exist or has moved.</p><div class="row-s"><a class="btn btn-ink" routerLink="/">Home</a><a class="btn btn-ghost" routerLink="/search">Search the site</a></div></div></app-section>`,
})
export class NotFoundPage {}

@Component({
  selector: 'app-state403',
  standalone: true,
  imports: [StatePageComponent],
  template: `<app-state-page code="403" heading="No permission" text="Your account does not have access to this page. If you think this is a mistake, contact the church office." tone="bad"/>`,
})
export class State403Page {}


@Component({
  selector: 'app-state-offline',
  standalone: true,
  imports: [StatePageComponent],
  template: `<app-state-page code="Offline" heading="You are offline" text="Check your connection. Pages you already opened will sync when you are back online." tone="warn"></app-state-page>`,
})
export class StateOfflinePage {}
