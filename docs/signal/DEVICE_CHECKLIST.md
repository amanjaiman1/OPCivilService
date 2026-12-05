# Project SIGNAL: real-device checklist

**Owner verification.** These need physical devices and real push services,
which the sandbox SIGNAL was built in doesn't have. Everything else (the
queue, the policy, the app, the service worker's code, the Admin Center) is
covered by the automated tests: see [FINAL_REPORT.md](FINAL_REPORT.md).

Do this with SIGNAL on for **Staff only** (ACTIVATION.md, step 5), signed in
to a staff account. Tick each line, and note the device and OS version.

## Every device

- [ ] The invitation appears after a few minutes of use, not at once, and
      "Maybe later" makes it go (it comes back in three days).
- [ ] "Enable smart notifications" asks the browser once, then says "You're
      connected."
- [ ] Settings → Notifications: "Connected"; the device is in "Your connected
      devices" with the right kind (Android, iPhone or iPad, Mac, Windows).
- [ ] "Send a test" arrives within a minute with the app **closed**.
- [ ] "Yes, it arrived" marks the device Confirmed.
- [ ] Tapping the notification opens DoOrDie on the right page.
- [ ] With the app **open** on screen, a push arrives as a banner at the top
      of the app instead (and doesn't stay in the system tray).
- [ ] The lock screen shows discreet text by default ("Revision · 2 revisions
      are past their date"), never a goal's name.
- [ ] Sign out; send a test from another staff device to this account: it
      shows only "You have a new notification. Sign in to DoOrDie to see it."
- [ ] "Disconnect this device", then Admin → Notifications: one device fewer.

## iPhone and iPad (iOS 16.4 or later)

- [ ] In Safari, the invitation shows how to add DoOrDie to the Home Screen
      and offers no Enable button.
- [ ] After "Add to Home Screen", opened from the Home Screen icon, the
      invitation offers Enable; the device shows as "installed app".
- [ ] A notification arrives with the app closed and the phone locked.
- [ ] No "Later" button on iOS (SIGNAL sends action buttons to Android only).
- [ ] Note whether Admin → Notifications counts the notification as shown and
      opened: Safari's support for reporting these isn't something the tests
      here could check.

## Android (Chrome, and the installed app)

- [ ] The notification has "Open" and "Later" buttons. "Later" removes it and
      it may come back once, an hour later, if still due.
- [ ] Bedtime (after 21:00, sleep not recorded): "Sleeping now" records the
      bedtime without opening the app.
- [ ] With battery saving on, note how late notifications arrive.

## Mac and Windows

- [ ] Chrome or Edge: a notification arrives with the browser in the
      background. Safari on a Mac: after "Add to Dock".
- [ ] A critical one (a streak about to end) stays on screen until dismissed.
- [ ] Focus Assist or a Focus mode holds notifications back; the app's checks
      ("Check notifications") say so.

## Over a day

- [ ] No more interruptions than the chosen personality allows (Smart: five),
      counting banners and device notifications together.
- [ ] Nothing during quiet hours (22:00 to 07:00 by default).
- [ ] Nothing during a Focus session, except Focus's own news.
- [ ] Something done in the app (a revision cleared) isn't reminded about
      afterwards on another device.
- [ ] Admin → Notifications: the schedulers Running, accepted above 90%,
      nothing waiting for more than a few minutes.
