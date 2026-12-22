import { Component, Input, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { ToastService } from '../core/toast.service';

/**

· Embeds the existing Bible Reader (React app built from /bible-reader, served at /bible/)
· in a full-height iframe with an embed=1 flag, a starting passage and a postMessage bridge.
· 
· Reader -> host messages: bible:chapter, bible:progress, bible:share, bible:note
· Host -> reader messages: bible:goto, bible:theme
  */
  @Component({
  selector: 'app-bible-embed',
  standalone: true,
  styles: [':host{display:flex;flex:1;min-height:0;flex-direction:column}'],
  template: `
   <div class="bible-frame">
        @if (!supported()) {
          <div class="card col" style="margin:16px">
            <h2 class="h3">Bible Reader is not built yet</h2>
            <p class="sm muted">Build the reader into the church app by running:</p>
            <pre class="card-s" style="font-size:13px;overflow:auto">cd bible-reader

npm install
npm run build</pre>
<p class="sm muted">Then rebuild and restart the API so it serves the reader at <code>/bible/</code>. In development you can also run the reader on its own with <code>npm run dev</code> and set <code>VITE_BIBLE_DEV</code>.</p>
</div>
} @else {
<iframe
#frame
[src]="src()"
[title]="title"
loading="lazy"
allow="clipboard-write; autoplay"
referrerpolicy="origin"
data-testid="bible-iframe"
></iframe>
}
</div>`,
})
export class BibleEmbedComponent implements OnInit, OnDestroy {
private san = inject(DomSanitizer);
private route = inject(ActivatedRoute);
private router = inject(Router);
private api = inject(ApiService);
private auth = inject(AuthService);
private toast = inject(ToastService);

@Input() title = 'Bible reader';
@Input() publicMode = false;

readonly supported = signal(true);
readonly src = signal<SafeResourceUrl | null>(null);
private listener = (e: MessageEvent) => this.onMessage(e);
private theme = 'light';
private startRef = '';

ngOnInit() {
const ref = this.route.snapshot.queryParamMap.get('ref') ?? '';
const version = this.route.snapshot.queryParamMap.get('version') ?? '';
const embed = this.route.snapshot.queryParamMap.get('embed') ?? '1';
this.startRef = ref;
this.theme = this.auth.user()?.theme === 'dark' ? 'dark' : 'light';
const params = new URLSearchParams({ embed });
if (ref) params.set('ref', ref);
if (version) params.set('version', version);
if (this.theme) params.set('theme', this.theme);
if (this.auth.user()?.language) params.set('lang', this.auth.user()!.language!);
const url = `/bible/?${params.toString()}`;
this.src.set(this.san.bypassSecurityTrustResourceUrl(url));
window.addEventListener('message', this.listener);
// Detect a missing build: the API returns 503 text/plain on /bible when not built.
fetch('/bible/', { method: 'HEAD' }).then((r) => { if (r.status === 503) this.supported.set(false); }).catch(() => undefined);
}

ngOnDestroy() { window.removeEventListener('message', this.listener); }

private onMessage(e: MessageEvent) {
if (e.origin !== window.location.origin) return;
const data = e.data as { type?: string; ref?: string; plan?: string; day?: number; done?: boolean; text?: string };
if (!data || typeof data.type !== 'string') return;
switch (data.type) {
case 'bible:progress':
if (this.publicMode) return;
// Forward to the API so the church reading streak matches the reader.
void this.api.post(`/plans/reader/progress`, { plan: data.plan, day: data.day, done: data.done !== false, refs: data.ref ? [data.ref] : [] }).catch(() => undefined);
if (data.done) this.toast.ok('Reading recorded. Your streak is up to date.');
break;
case 'bible:chapter':
// Remember where the member is for deep links from Plan or sermons.
if (data.ref) sessionStorage.setItem('ps_bible_last', data.ref);
break;
case 'bible:share': {
const text = data.text ?? `${data.ref ?? 'Bible'} - Perfecting Centre Church`;
window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
break;
}
case 'bible:note':
if (this.publicMode) return;
if (data.text && data.ref) {
void this.api.post('/me/journal', { body: data.text, refs: [data.ref], title: 'Bible note' }).then(() => this.toast.ok('Note saved to your journal')).catch(() => undefined);
}
break;
}
}
}
