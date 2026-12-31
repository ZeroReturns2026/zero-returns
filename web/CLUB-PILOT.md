# Zero Returns club pilot

The new pages use the existing Express service and PostgreSQL account IDs. No external app account is needed for a player to respond. Registration uses an email address as the username. A golfer can create an account during a fitting or after confirming a size.

## Staging

1. Use the feature branch with an isolated PostgreSQL database. Check the hostname in the environment reference before deploying. Do not point staging at a production database or copy live customer records.
2. Set the service root to /web and use Node 22.5 or newer. Set DATABASE_URL and an independent, randomly generated JWT_SECRET in the hosting platform. Include development dependencies during the build. To enable aggregate reports, set ZR_ADMIN_IDS to a comma-separated list of verified numeric auth_users IDs. With no list, global reports remain closed.
3. Build with `npm ci --include=dev && npm run build` from web. Start with `npm start`. The existing startup runner applies SQL migrations. The new migration adds event, player and opt-in records, plus a flag on profile_items. Check startup logs for all migrations. Keep a verified database backup before production release.
4. Confirm / returns a healthy response. Run `npm run test:club` from web against the bundled temporary PostgreSQL test engine. Test a new account and a returning account on two devices before external invitations.

## Walkthrough

- Go to /club#shop and register the organizer. Choose New event, an exact polo and an Eastern deadline. Paste one player per line. An optional role follows a vertical bar or tab. Use unique names or registration IDs. Limit 500 per event.
- Open Invite players. The CSV includes a message and personal link per player. Send one row per person through the existing mail system. For group outreach, use Copy invitation or Copy event link. One link covers the roster. These actions do not send email. Golfers enter the registration name and can create a Fit Passport, sign in or continue as a guest. Never send the entire invitations file to players. The holder of a personal link can view and revise that selection. Reissue a link after a misdirected invitation.
- In a separate browser open a personal invitation. Try the fit comparison or choose a size. Test a correction and a try-on. Choose Create free account. Save favorite styles to /profile. Sharing with the comparison pool is optional. Check the new account count on the organizer roster. It counts registrations attributed to an invitation, not verified attendance or email opens.
- Refresh the organizer roster, resolve outstanding requests and lock the order. The order totals download omits names. The separate roster export includes players and unresolved entries. Re-open the same invitation after delivery to rate fit.
- Verify that an unrelated organizer cannot read or edit another event and that the legacy /dashboard reports and exports are inaccessible without authorization.

## Limits and release checks

The starter catalog covers nine men's polo styles in sizes S–2XL. Confirm the vendor's size run before setting up an event. Only confirmed favorites from consenting accounts vote. Roster selections and unverified labels do not vote. A group suggestion requires at least 10 different matching golfers and 65% agreement. The event and personal Passport check matching styles, partial overlap, then brand and size across styles. They first respect fit preferences, then disclose a wider comparison if needed. Stop at the first large enough group, even when its votes are split. Same-brand starting sizes reflect the golfer’s own labels. Gift snapshots retain the stricter exact match rule. These are unvalidated pilot thresholds. An order is never treated as a confirmed favorite automatically.

No mail provider is connected in this change. Invitations use CSV or clipboard. Password reset, verification and ownership recovery for legacy email-only profiles require a verified recovery flow before broad rollout. Existing login accounts can use their original passwords. Registration cannot claim an existing email-only profile. Old /wardrobe bookmarks resolve to /profile. Earlier wardrobe items and optional measurements are available under Earlier wardrobe & personal details. Editing the club set preserves older stamps.

A rollback can restore the previous app build without dropping tables. Keep the new schema and preserve any responses for reconciliation. Review access controls before restoring an older version of the legacy reporting routes.

## Share My Passport and launch campaigns

- Visit /club and save an exact polo and size. Open Share My Passport. Check the favorites to share, add an optional nickname, fit preference and design preferences, then check the preview. This does not opt anyone into group comparisons.
- Create one read-only snapshot per account. Copy it or use the device share menu where supported. Open the link in a signed-out window and print a copy for the shop. Disable browser print headers and footers to keep the private URL off paper. Anyone with the link can view and forward it, so keep it out of public posts and campaign trackers.
- The link expires in 30 days. Wardrobe edits do not change a shared snapshot. Replace or revoke it from the same panel. Previously printed or downloaded copies remain. Expired entries are inaccessible and cleared on subsequent link creation.
- The recipient can compare another catalog style against up to three shared favorites. Estimates use the pilot threshold above. Only the selected saved items appear as worn.
- After deployment use the public guide /club#guide. Campaign destinations are /club#guide=events for organizers, /club#guide=gifts for presents, /club#guide=trips for souvenirs and /club#guide=shopping for online shopping. Test deep links on mobile. Keep the fragment when adding campaign parameters. The example order and gift list are illustrative.
- No ad pixels, affiliate redirects or paid placements are included.


## Shared responses

A group link accepts submissions until the Eastern deadline or manual lock. Names are matched at submission, with case, whitespace and curly apostrophes normalized. The server does not return match status, existing sizes, player links or roster details. A unique blank row takes the first size and shows Name match. The name alone does not prove identity. Organizers should verify these responses before ordering. Repeating a selection does not add a second shirt. Conflicting, ambiguous and unmatched responses go to Check shared responses for manual resolution and are excluded from quantities until applied. Use individual invitations for edits, event bookmarks or post-event feedback. Registrations from either invitation type count toward the event. Use fictional data in staging.
