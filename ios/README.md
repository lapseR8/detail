# Detail Team (iPhone)

The employee app for every Detail brand: my shifts, the team's shifts, time off,
giving up a shift, availability, check-in and shift reminders. Words and accent
color come from the published schedule, so one app serves all trades.

## Run it

1. Install Xcode from the App Store, open it once, and let it add the iOS platform.
2. Open `DetailTeam.xcodeproj`, pick an iPhone simulator, press Run.
3. Choose **Look around with sample data**, or open a file saved with **Publish** on the desktop.

To use your own iPhone, sign in with your Apple ID under Xcode > Settings >
Accounts and pick your Personal Team under Signing. That is free, but installs
expire after 7 days. TestFlight, the App Store and push notifications need the
paid Apple Developer Program.

## Without a server

The desktop saves a schedule file; the phone opens it. The phone shares a
requests file; the desktop reads it under Requests. See `../docs/BACKEND.md`.

## Connecting a server

Set `DETAIL_SERVER_URL` in `project.yml` and run `xcodegen generate`. The client
is `DetailKit/Sources/DetailKit/Server.swift`. It has not been run against a live
server yet.

## Checks

`npm run smoke -- /some/folder` on trade branches saves `*-publish.json` files.
Then, from `ios/DetailKit`: `swift run KitChecks /some/folder`. No Xcode needed.

Edit `project.yml`, not the Xcode project: it is generated.
