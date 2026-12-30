# The app's signing key

A phone only takes an update of getit signed with the key it already knows. Releases up to v1.0.195 carried Android's
debug key, which is public, so anyone could make an "update" phones would accept. Releases are now signed with a
private key, and the **Android** workflow refuses to release without it.

## Once: make the key
On your own computer, in this folder: `bash scripts/new-signing-key.sh`. It makes the key and saves the two GitHub
secrets (`ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASSWORD`), or tells you where to paste them.

**Back up `getit-release.jks` and `password.txt` in two safe places.** If they are lost, nobody can update the app
people have installed. Never put them in this repository, a chat or an email.

## What people notice
- **Android 9 and newer:** nothing. They update as usual (the old key vouches for the new one: `scripts/sign-apk.sh`).
  After that update their phone refuses anything signed with the old key.
- **Android 7 and 8:** they update as usual too, but their phone keeps going by the old key. Only installing the app
  afresh protects them. (The account is on the server, so nothing in it is lost.)
- A phone is protected once it has the first release with the new key: ask everyone to update
  (admin panel → Settings → "Ask older versions to update").

A phone with a signed release won't take a test build that still has the debug key: uninstall first.

The **APK check** workflow shows which key a release carries.
