# SASS 07 Set Reunion website

A responsive reunion website starter built with HTML, CSS and JavaScript. It includes:
- Responsive landing page and mobile navigation
- Reunion countdown to 27 December 2026, 2:00 PM WAT
- Interactive photo carousel
- Event information and venue map search link
- RSVP form and attending roll call
- Local demo storage, with optional Supabase online storage

## Preview locally
Open `index.html` in a modern browser. For best results, use a local static server (for example VS Code Live Server).

## Publish free with Netlify or Vercel
This is a static site: upload the project folder to Netlify Drop, or push it to GitHub and import the repository into Vercel. No build command is needed; the publish directory is the project root.

## Enable shared online RSVPs (recommended before public launch)
1. Create a free project at https://supabase.com.
2. In Supabase, open SQL Editor and run the contents of `supabase.sql`.
3. In Project Settings → API, copy the Project URL and the anon/public key.
4. Paste both into `config.js` as `supabaseUrl` and `supabaseAnonKey`.
5. Redeploy the website.

The anon key is intended for browser use. Never put a Supabase service-role key in `config.js`.
The included starter policy permits public RSVP submissions. The public roll call reads from a limited database view that exposes names and attendance only; phone numbers, emails and messages are not exposed through that view. Add organiser-only authentication and access policies before building the admin dashboard.

## Add real reunion photos
Create an `assets` folder and add `reunion-group.jpg` to replace the hero placeholder. The gallery currently has designed carousel panels; real photos can be added as the next enhancement.

## Important before launch
- Confirm the venue wording and event time.
- Add the official school logo and approved class photographs.
- Add organiser contact/WhatsApp details.
- Configure Supabase and test RSVP submissions on multiple devices.
- Set up organiser-only access and moderation before enabling photo uploads or public memories.

## Alumni accounts with organiser approval
`portal.html` provides account registration and sign-in. New accounts receive `pending` status automatically.
1. Run `alumni-approval.sql` in Supabase SQL Editor.
2. Add the Supabase Project URL and anon/public key to `config.js`.
3. Register the first organiser account through `portal.html`.
4. Add that account to `organiser_admins` using the example SQL at the bottom of `alumni-approval.sql`.
5. Organisers can review and approve profiles in Supabase Table Editor for now. A dedicated organiser dashboard is the next development step.

This starter does not yet include the full member dashboard, password reset, email templates, organiser UI, or photo upload storage. Build those before public production launch.


## Phase 3: Member and organiser dashboards
New files:
- `dashboard.html` / `dashboard.js`: approved member overview, classmates directory, announcements and memory submissions.
- `admin.html` / `admin.js`: organiser-only membership review, memory moderation and announcement publishing.
- `portal-app.css`: responsive styling shared by both dashboards.
- `community-phase2.sql`: database tables and row-level security for community features.

Setup:
1. In Supabase SQL Editor, run `alumni-approval.sql` first if it has not already been run.
2. Run `community-phase2.sql`.
3. `config.js` is already populated with the SASS 07 project URL and public publishable key. Never put a service-role or secret key in browser code.
4. Register your first organiser through `portal.html`.
5. Promote that account by running the organiser INSERT statement in `alumni-approval.sql` with the organiser's email.
6. Sign out and sign in again. Open `admin.html` to review requests, approve alumni, moderate memories and publish announcements.
7. Approved members can sign in through `portal.html` and will be sent to `dashboard.html`.

Important:
- The organiser dashboard checks organiser status server-side through Supabase RLS-backed database functions; merely knowing the admin page URL does not grant access.
- Member directory queries expose only selected profile fields; member email addresses are not shown.
- Memory submissions remain pending until an organiser publishes them.
- The current phase supports text memories, not image uploads. Add image storage and explicit photo-consent/moderation before enabling public photo uploads.
- Test all access rules with separate pending, approved and organiser test accounts before sharing the live URL.
