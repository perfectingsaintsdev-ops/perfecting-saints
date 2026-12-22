# Open html/index.html in any browser to click through every screen (no server needed).

# Perfecting Centre Church: Implementation Spec

Read this first. Every screen in project/*.dc.html is the visual truth. Match layout, copy, spacing and classes in assets/ui.css. Do not invent features. Anything marked [placeholder] stays configurable in Settings.

## 1. Stack and rules
- Angular (standalone components, signals, lazy routes), PWA via @angular/service-worker. No UI library: port assets/ui.css as global styles; icons are inline SVG from gen/lib.js (IC object).
- Express.js REST API under /api/v1, MongoDB Atlas (free tier) via Mongoose, JWT access (15 min) + refresh (30 days, httpOnly cookie, rotated), bcrypt (cost 12), helmet, express-rate-limit (login 5/min), zod validation on every body, CORS only to the site origin.
- Everything free: Web Push (web-push, VAPID), email via SMTP (nodemailer, any free SMTP), WhatsApp via wa.me share links only, video via YouTube/Facebook embeds, Bible text KJV/WEB bundled JSON. No payment code anywhere.
- POPIA: consent stored with timestamp, export and delete per person, audit log for sensitive reads.
- Accessibility: real buttons and links, 44px targets, labels on all inputs, visible focus, aria-live on toasts.
- Offline: service worker caches app shell, Bible, reading plan, member card QR; queue RSVPs and journal entries and sync later.
- Languages: i18n files for en first; keys ready for zu, ss, xh, st, af.

## 2. Roles (see FlowRoles board)
pastor, admin, secretary, treasurer, leader, media, member, visitor. Enforce in Angular route guards AND Express middleware `requireRole(...)`. Pastoral notes and care requests: pastor and assigned care team only; every read writes an AuditLog row.

## 3. Data models (Mongoose)
- User: name, cell (unique, E.164), email, passwordHash, role, status(visitor|new|member|leader|inactive), dob, gender, suburb, address, memberSince, baptismDate, ministries[], groupIds[], familyId, invitedBy, consent{privacyAt,directory,photos}, pushSubs[], notifyPrefs{events,announcements,devotional,birthdays}, language, twoFA{enabled,secret}, lastLoginAt.
- Family: members[{userId,relation}], children[{name,surname,dob,allergies,photoOk,classId,authorisedPickup}].
- Visitor: name, cell, email, area, source, stage(new|contacted|visited|joined), ownerId, contacts[{at,how,outcome,notes,by}], nextFollowUp, convertedUserId.
- Event: title, slug, start, end, place, description, category, image, capacity, rsvpOpen, reminder, published, series.
- Rsvp: eventId, userId|guest{name,cell}, partySize, status(going|maybe|waiting|cancelled|checkedIn).
- Sermon: title, date, preacher, series, videoUrl, audioUrl, notesPdf, scriptures[], summary, published, scheduledFor.
- Series: title, image. 
- Announcement: title, body, category, audience, channels[], sendAt, sentAt, stats{sent,opened}.
- Message: subject, body, channel(email|push|whatsapp), audience, templateId, sendAt, status.
- PrayerRequest: userId|anonymous, text, topic, visibility(private|wall-named|wall-anon), status(review|open|answered|hidden), prayedBy[], assignedTo.
- Testimony: userId|anonymous, title, body, consent{name,photo}, status(review|published|hidden).
- CareRequest: userId|guest, type, message, contactVia, urgency, assignedTo, appointmentAt, status(open|scheduled|closed), notes[].
- Group: name, leaderId, day, time, place, capacity, open, members[{userId,role,joinedAt}], requests[{userId,note,status}], meetings[{date,attended[]}].
- VolunteerApplication: userId, teams[], availability, experience, status, safetyCheck.
- Roster: team, date, userId, status(pending|confirmed|swap), swapWith.
- Attendance: serviceId/date, userId|visitor, type(adult|child|visitor), at, by.
- KidsCheckin: serviceDate, childRef, parentId, classId, code, checkedInAt, checkedOutAt, notes.
- KidsClass: name, ages, room, teachers[], ratio.
- FinanceRecord: date, type(income|expense), category, amount, description, by. Records only.
- InboxMessage: name, email, subject, body, status(new|replied|archived), repliesCount.
- MediaItem: album, url, thumbUrl, title, photoConsentOk, size.
- Page: slug, title, sections[{type,visible,data}].
- Settings: church{name,pastor,phone,whatsapp,email,address,logo,colours}, serviceTimes[], bankDetails, languages[], privacy{officer,retentionYears}.
- DataRequest: userId, type(export|delete|correct), receivedAt, dueAt, status.
- AuditLog: at, userId, action, targetType, targetId, ip.
- Notification: userId, type, title, body, link, readAt.
- ReadingPlan, PlanProgress(userId, planId, day, streak), JournalEntry(userId, date, title, body, refs, private).

## 4. API (all JSON; * = auth; roles in brackets)
Auth: POST /auth/register, /auth/login, /auth/refresh, /auth/logout, /auth/forgot, /auth/verify-code, /auth/reset, /auth/2fa/setup, /auth/2fa/verify.
Public: GET /public/{settings,events,events/:slug,sermons,sermons/:id,series,ministries,leaders,gallery,news,news/:slug,pages/:slug,search?q=}. POST /public/{visit-request,contact,prayer,rsvp,testimony,care-request,volunteer,requests}.
Member*: GET/PATCH /me; GET /me/{events,notifications,family,serving}; POST /me/children; POST /events/:id/rsvp; DELETE /events/:id/rsvp; GET /plans, /plans/:id/today; POST /plans/:id/progress; CRUD /me/journal; GET /prayer/wall; POST /prayer; POST /prayer/:id/pray; POST /testimonies; GET /groups; POST /groups/:id/join; GET/POST /threads; POST /kids/checkin; GET /me/card; POST /push/subscribe; POST /me/data-request; POST /care-request.
Admin* [roles]: CRUD /admin/{users,visitors,events,sermons,series,announcements,pages,media,rosters,groups,kids-classes,finance[treasurer,pastor],testimonies,prayer,care[pastor,care],volunteers,inbox}; GET /admin/{dashboard,reports,audit-log[pastor,admin],data-requests}; POST /admin/{messages,attendance,kids/checkin,kids/checkout,backup[pastor,admin]}; GET /admin/export/users.csv; PATCH /admin/settings.

## 5. Behaviour rules
- New register creates User(status=new) and sends welcome email/push. Visitor form creates Visitor(stage=new) and notifies welcome team.
- Prayer wall shows only approved items. Private requests visible to prayer team and pastors.
- RSVP over capacity goes to waiting list; promote manually or auto when someone cancels.
- Kids checkout needs the matching code; allergy notes print on label; ratio warning at class limit.
- Sending a Message skips users who opted out; log counts in stats.
- Delete request: remove User, notes, prayer requests, journal; keep anonymised attendance counts; write AuditLog.
- Backups: nightly mongodump (Atlas free tier may need a scheduled script) kept 30 days.
- Rate limit public POSTs; add honeypot field and optional free Cloudflare Turnstile.

## 6. Build order (do one phase at a time, commit after each)
1. Repo: apps/web (Angular) and apps/api (Express). Port ui.css, build layout shells (public header/footer, member phone shell with tabs, admin sidebar shell from gen/lib.js).
2. Auth, roles, guards, settings, seed script with the sample names in the designs.
3. Public pages and their forms, then admin content tools (events, sermons, news, pages, media).
4. Member app: home, events, RSVP, plan, Bible, journal, prayer, community, profile, card, notifications, push.
5. Care and operations: visitors, groups, attendance, kids, rosters, volunteers, care, inbox, birthdays, messages.
6. Reports, finance records, audit log, data requests, backups, setup wizard, states and dialogs.
7. PWA polish, offline, i18n, dark mode, performance, Lighthouse above 90, automated tests for auth, roles and kids checkout.

## 7. Definition of done per screen
Matches the board at 390 / 1280 / 1440 widths; all links in the board work; empty, loading, error and offline states exist (see States page); form validation messages match StateFormErrors; role guard applied; keyboard usable; no console errors.

## 8. Screen index (route and component names)

### Public (no login)

| Design file | Title | Angular route | Component |
|---|---|---|---|
| About.dc.html | About | `/about` | AboutComponent |
| Leadership.dc.html | Leadership | `/leadership` | LeadershipComponent |
| Ministries.dc.html | Ministries | `/ministries` | MinistriesComponent |
| Events.dc.html | Events | `/events` | EventsComponent |
| Sermons.dc.html | Sermons | `/sermons` | SermonsComponent |
| Watch.dc.html | Watch sermon | `/watch` | WatchComponent |
| Live.dc.html | Live service | `/live` | LiveComponent |
| Gallery.dc.html | Gallery | `/gallery` | GalleryComponent |
| Prayer.dc.html | Prayer | `/prayer` | PrayerComponent |
| Testimonies.dc.html | Testimonies | `/testimonies` | TestimoniesComponent |
| NewHere.dc.html | I'm new | `/new-here` | NewHereComponent |
| Groups.dc.html | Groups | `/groups` | GroupsComponent |
| Volunteer.dc.html | Serve with us | `/volunteer` | VolunteerComponent |
| Kids.dc.html | Kids church | `/kids` | KidsComponent |
| Counselling.dc.html | Counselling | `/counselling` | CounsellingComponent |
| Devotional.dc.html | Devotional | `/devotional` | DevotionalComponent |
| Bible.dc.html | Bible | `/bible` | BibleComponent |
| Contact.dc.html | Contact | `/contact` | ContactComponent |
| News.dc.html | Announcements | `/news` | NewsComponent |
| Requests.dc.html | Baptism and life events | `/requests` | RequestsComponent |
| Privacy.dc.html | Privacy and POPIA | `/privacy` | PrivacyComponent |
| SermonDetail.dc.html | Sermon page | `/sermon-detail` | SermonDetailComponent |
| SeriesPage.dc.html | Sermon series | `/series-page` | SeriesPageComponent |
| PublicEventDetail.dc.html | Event page | `/public-event-detail` | PublicEventDetailComponent |
| MinistryDetail.dc.html | Ministry page | `/ministry-detail` | MinistryDetailComponent |
| NewsArticle.dc.html | News article | `/news-article` | NewsArticleComponent |
| ThankYou.dc.html | Thank you | `/thank-you` | ThankYouComponent |
| Search.dc.html | Site search | `/search` | SearchComponent |
| NotFound.dc.html | 404 page | `/not-found` | NotFoundComponent |
| Terms.dc.html | Terms and accessibility | `/terms` | TermsComponent |

### Member app (login)

| Design file | Title | Angular route | Component |
|---|---|---|---|
| MemberLogin.dc.html | Login | `/app/member-login` | MemberLoginComponent |
| MemberRegister.dc.html | Register | `/app/member-register` | MemberRegisterComponent |
| MemberHome.dc.html | Member home | `/app/member-home` | MemberHomeComponent |
| MyEvents.dc.html | My events | `/app/my-events` | MyEventsComponent |
| Plan.dc.html | Reading plan | `/app/plan` | PlanComponent |
| Journal.dc.html | Journal | `/app/journal` | JournalComponent |
| Community.dc.html | Community | `/app/community` | CommunityComponent |
| PrayerWall.dc.html | Prayer wall | `/app/prayer-wall` | PrayerWallComponent |
| Notifications.dc.html | Notifications | `/app/notifications` | NotificationsComponent |
| Profile.dc.html | Profile and family | `/app/profile` | ProfileComponent |
| MemberCard.dc.html | Member card | `/app/member-card` | MemberCardComponent |
| KidsCheckin.dc.html | Kids check-in | `/app/kids-checkin` | KidsCheckinComponent |
| Install.dc.html | Install the app | `/app/install` | InstallComponent |
| MemberSettings.dc.html | Settings | `/app/member-settings` | MemberSettingsComponent |
| MemberReset.dc.html | Forgot password | `/app/member-reset` | MemberResetComponent |
| MemberVerify.dc.html | Enter code | `/app/member-verify` | MemberVerifyComponent |
| MemberNewPassword.dc.html | New password | `/app/member-new-password` | MemberNewPasswordComponent |
| MemberOnboarding.dc.html | Onboarding: interests | `/app/member-onboarding` | MemberOnboardingComponent |
| PushPrompt.dc.html | Notification permission | `/app/push-prompt` | PushPromptComponent |
| MemberEventDetail.dc.html | Event detail | `/app/member-event-detail` | MemberEventDetailComponent |
| RsvpDone.dc.html | RSVP confirmed | `/app/rsvp-done` | RsvpDoneComponent |
| GroupsBrowse.dc.html | Find a group | `/app/groups-browse` | GroupsBrowseComponent |
| MemberGroup.dc.html | Group | `/app/member-group` | MemberGroupComponent |
| SermonPlayer.dc.html | Sermon player | `/app/sermon-player` | SermonPlayerComponent |
| SermonNotes.dc.html | Sermon notes | `/app/sermon-notes` | SermonNotesComponent |
| BibleReader.dc.html | Bible reader | `/app/bible-reader` | BibleReaderComponent |
| PrayerNew.dc.html | New prayer request | `/app/prayer-new` | PrayerNewComponent |
| TestimonyNew.dc.html | Share a testimony | `/app/testimony-new` | TestimonyNewComponent |
| CareRequest.dc.html | Request care | `/app/care-request` | CareRequestComponent |
| MyServing.dc.html | My serving | `/app/my-serving` | MyServingComponent |
| MessageThread.dc.html | Message thread | `/app/message-thread` | MessageThreadComponent |
| MemberSearch.dc.html | Search | `/app/member-search` | MemberSearchComponent |
| KidsAdd.dc.html | Add a child | `/app/kids-add` | KidsAddComponent |
| EditProfile.dc.html | Edit profile | `/app/edit-profile` | EditProfileComponent |
| LiveInApp.dc.html | Live in app | `/app/live-in-app` | LiveInAppComponent |

### Admin (staff login)

| Design file | Title | Angular route | Component |
|---|---|---|---|
| AdminDash.dc.html | Dashboard | `/admin/admin-dash` | AdminDashComponent |
| Members.dc.html | Members | `/admin/members` | MembersComponent |
| MemberDetail.dc.html | Member profile | `/admin/member-detail` | MemberDetailComponent |
| Visitors.dc.html | Visitors | `/admin/visitors` | VisitorsComponent |
| Attendance.dc.html | Attendance | `/admin/attendance` | AttendanceComponent |
| AdminEvents.dc.html | Manage events | `/admin/admin-events` | AdminEventsComponent |
| AdminSermons.dc.html | Manage sermons | `/admin/admin-sermons` | AdminSermonsComponent |
| Announce.dc.html | Announcements and push | `/admin/announce` | AnnounceComponent |
| PrayerMod.dc.html | Prayer requests | `/admin/prayer-mod` | PrayerModComponent |
| Rosters.dc.html | Rosters | `/admin/rosters` | RostersComponent |
| KidsStation.dc.html | Kids check-in station | `/admin/kids-station` | KidsStationComponent |
| AdminGroups.dc.html | Groups and ministries | `/admin/admin-groups` | AdminGroupsComponent |
| Content.dc.html | Page editor | `/admin/content` | ContentComponent |
| Finance.dc.html | Finance records | `/admin/finance` | FinanceComponent |
| Reports.dc.html | Reports | `/admin/reports` | ReportsComponent |
| Roles.dc.html | Users and roles | `/admin/roles` | RolesComponent |
| Settings.dc.html | Settings | `/admin/settings` | SettingsComponent |
| Compose.dc.html | Messages | `/admin/compose` | ComposeComponent |
| Birthdays.dc.html | Birthdays and anniversaries | `/admin/birthdays` | BirthdaysComponent |
| Media.dc.html | Media library | `/admin/media` | MediaComponent |
| AuditLog.dc.html | Audit log | `/admin/audit-log` | AuditLogComponent |
| Backups.dc.html | Backups | `/admin/backups` | BackupsComponent |
| EventDetail.dc.html | Event RSVPs | `/admin/event-detail` | EventDetailComponent |
| GroupDetail.dc.html | Group detail | `/admin/group-detail` | GroupDetailComponent |
| VisitorDetail.dc.html | Visitor profile | `/admin/visitor-detail` | VisitorDetailComponent |
| CareRequests.dc.html | Care requests | `/admin/care-requests` | CareRequestsComponent |
| Volunteers.dc.html | Volunteer applications | `/admin/volunteers` | VolunteersComponent |
| TestimonyMod.dc.html | Testimony moderation | `/admin/testimony-mod` | TestimonyModComponent |
| Inbox.dc.html | Inbox | `/admin/inbox` | InboxComponent |
| DataRequests.dc.html | Data requests | `/admin/data-requests` | DataRequestsComponent |
| AddMember.dc.html | Add member | `/admin/add-member` | AddMemberComponent |
| MyAccount.dc.html | My account | `/admin/my-account` | MyAccountComponent |
| KidsClasses.dc.html | Kids classes | `/admin/kids-classes` | KidsClassesComponent |
| AdminLogin.dc.html | Admin sign in | `/admin/admin-login` | AdminLoginComponent |
| AdminLogin2.dc.html | Admin two-step code | `/admin/admin-login2` | AdminLogin2Component |
| AdminReset.dc.html | Admin password reset | `/admin/admin-reset` | AdminResetComponent |
| AdminSetup.dc.html | First-time setup wizard | `/admin/admin-setup` | AdminSetupComponent |

### Shared states

| Design file | Title | Angular route | Component |
|---|---|---|---|
| StateEmptyEvents.dc.html | Empty: no events | `/state-empty-events` | StateEmptyEventsComponent |
| StateEmptyPrayer.dc.html | Empty: prayer wall | `/state-empty-prayer` | StateEmptyPrayerComponent |
| StateOffline.dc.html | Offline banner | `/state-offline` | StateOfflineComponent |
| StateError.dc.html | Error: something failed | `/state-error` | StateErrorComponent |
| StateLoading.dc.html | Loading skeleton | `/state-loading` | StateLoadingComponent |
| StateFormErrors.dc.html | Form validation errors | `/state-form-errors` | StateFormErrorsComponent |
| StateSession.dc.html | Session expired | `/state-session` | StateSessionComponent |
| StateUpdate.dc.html | App update available | `/state-update` | StateUpdateComponent |
| State403.dc.html | No permission (403) | `/state403` | State403Component |
| StateConfirmDelete.dc.html | Confirm delete dialog | `/state-confirm-delete` | StateConfirmDeleteComponent |
| StateConfirmSend.dc.html | Confirm send dialog | `/state-confirm-send` | StateConfirmSendComponent |
| StateToasts.dc.html | Toasts and banners | `/state-toasts` | StateToastsComponent |
| StateMaintenance.dc.html | Maintenance page | `/state-maintenance` | StateMaintenanceComponent |


## 9. Flows
See project/Flow*.dc.html, Sitemap.dc.html and FlowRoles.dc.html. Each flow lists the exact screens in order.

## 10. Bible Reader (embedded, required)
The church app MUST embed the existing Bible Reader (folder `bible-reader/`, React + Vite + Capacitor, offline, 12 built-in versions, 1,500+ downloadable translations, Strong's, commentaries, search, notes, bookmarks, highlights, reading plans, natural-voice audio). Do NOT rebuild a Bible in Angular. Full steps: docs/BIBLE_READER_INTEGRATION.md.
- Screens that use it: member BibleReader, Plan (Read the chapter), SermonPlayer scriptures, SermonDetail scriptures, public Bible page, Devotional.
- Method: build bible-reader as static files, serve at `/bible/` on the same origin, show inside Angular route `/app/bible` (and public `/bible`) with a full-height iframe. Deep link: `/bible/?embed=1&ref=PSA.23&version=kjv`.
- Keep the Angular member tab bar visible; the iframe fills the area above it.
