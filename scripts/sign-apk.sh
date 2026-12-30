#!/usr/bin/env bash
# Signs APKs with getit's own key, in place.
#   scripts/sign-apk.sh <old debug.keystore> <file.apk>...
# Needs: ANDROID_KEYSTORE_B64 (the key file, base64), ANDROID_KEYSTORE_PASSWORD. The key's alias is "getit".
#
# Releases up to v1.0.195 were signed with Android's debug key, which is the same for everyone and public.
# A phone only takes an update signed by the key it knows, so the old key is used one last way: it vouches for the
# new one ("key rotation"). Android 9 and newer then update normally, and from then on refuse the old key.
# Android 7 and 8 don't know key rotation: they still go by the old key until the app is installed afresh.
set -euo pipefail
OLD=$1; shift
[ $# -gt 0 ] || { echo "::error::no APK to sign"; exit 1; }
: "${ANDROID_KEYSTORE_B64:?}" "${ANDROID_KEYSTORE_PASSWORD:?}"
export ANDROID_KEYSTORE_PASSWORD
if [ -n "${ANDROID_HOME:-}" ] && ls -d "$ANDROID_HOME"/build-tools/* > /dev/null 2>&1; then
  SIGNER=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)/apksigner
else
  SIGNER=apksigner
fi
umask 077
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
printf '%s' "$ANDROID_KEYSTORE_B64" | base64 -d > "$T/new.jks"

finger() { keytool -list -v -keystore "$1" -alias "$2" -storepass:env "$3" 2>/dev/null | sed -n 's/.*SHA256: //p' | head -1 | tr -d ':' | tr 'A-F' 'a-f' || true; }
export OLDPASS=android
old=$(finger "$OLD" androiddebugkey OLDPASS); new=$(finger "$T/new.jks" getit ANDROID_KEYSTORE_PASSWORD)
# the key all earlier releases carry: with any other one, phones would refuse the update
[ "$old" = fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c ] || { echo "::error::the old key is not the one earlier releases were signed with"; exit 1; }
[ -n "$new" ] || { echo "::error::the new key could not be opened: check ANDROID_KEYSTORE_B64 and ANDROID_KEYSTORE_PASSWORD (alias getit)"; exit 1; }
[ "$new" != "$old" ] || { echo "::error::the new key is the public debug key"; exit 1; }

"$SIGNER" rotate --out "$T/lineage" \
  --old-signer --ks "$OLD" --ks-key-alias androiddebugkey --ks-pass env:OLDPASS \
  --new-signer --ks "$T/new.jks" --ks-key-alias getit --ks-pass env:ANDROID_KEYSTORE_PASSWORD
# from Android 9 on (newer signing tools would otherwise only switch keys from Android 13)
FROM=(); if "$SIGNER" sign --help 2>&1 | grep -q -- '--rotation-min-sdk-version'; then FROM=(--rotation-min-sdk-version 28); fi

for f in "$@"; do
  "$SIGNER" sign --out "$T/out.apk" --v4-signing-enabled false --lineage "$T/lineage" "${FROM[@]}" \
    --ks "$OLD" --ks-key-alias androiddebugkey --ks-pass env:OLDPASS \
    --next-signer --ks "$T/new.jks" --ks-key-alias getit --ks-pass env:ANDROID_KEYSTORE_PASSWORD "$f"
  # what a phone will see: the new key on Android 9 and up, the old one before
  on() { "$SIGNER" verify --min-sdk-version "$1" --max-sdk-version "$2" --print-certs "$T/out.apk" | sed -n 's/.*certificate SHA-256 digest: //p' | sort -u; }
  [ "$(on 28 28)" = "$new" ] || { echo "::error::$f: Android 9 would not see the new key"; exit 1; }
  [ "$(on 33 36)" = "$new" ] || { echo "::error::$f: Android 13+ would not see the new key"; exit 1; }
  [ "$(on 24 27)" = "$old" ] || { echo "::error::$f: Android 7 and 8 would refuse the update"; exit 1; }
  mv "$T/out.apk" "$f"; chmod 644 "$f"
  echo "signed $f"
done
echo "getit's key: $new"
