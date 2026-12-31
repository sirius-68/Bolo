#!/usr/bin/env bash
# Signs the bundles for Google Play with getit's own key, in place.
#   scripts/sign-aab.sh <file.aab>...
# Needs: ANDROID_KEYSTORE_B64 (the key file, base64), ANDROID_KEYSTORE_PASSWORD. The key's alias is "getit".
# Play checks this signature on every upload. (A bundle is signed like a jar, not with apksigner.)
set -euo pipefail
[ $# -gt 0 ] || { echo "::error::no bundle to sign"; exit 1; }
: "${ANDROID_KEYSTORE_B64:?}" "${ANDROID_KEYSTORE_PASSWORD:?}"
export ANDROID_KEYSTORE_PASSWORD
umask 077
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
printf '%s' "$ANDROID_KEYSTORE_B64" | base64 -d > "$T/new.jks"
want=$(keytool -list -v -keystore "$T/new.jks" -alias getit -storepass:env ANDROID_KEYSTORE_PASSWORD 2>/dev/null | sed -n 's/.*SHA256: //p' | head -1 || true)
[ -n "$want" ] || { echo "::error::the key could not be opened: check ANDROID_KEYSTORE_B64 and ANDROID_KEYSTORE_PASSWORD (alias getit)"; exit 1; }
for f in "$@"; do
  # the build signs it with the public debug key: that signature comes off first
  zip -q -d "$f" 'META-INF/*.SF' 'META-INF/*.RSA' 'META-INF/*.DSA' 'META-INF/*.EC' 'META-INF/MANIFEST.MF' > /dev/null 2>&1 || true
  jarsigner -keystore "$T/new.jks" -storepass:env ANDROID_KEYSTORE_PASSWORD -keypass:env ANDROID_KEYSTORE_PASSWORD \
    -sigalg SHA256withRSA -digestalg SHA-256 "$f" getit > "$T/log" 2>&1 || { cat "$T/log"; exit 1; }
  got=$(keytool -printcert -jarfile "$f" 2>/dev/null | sed -n 's/.*SHA256: //p' | sort -u)
  [ "$got" = "$want" ] || { echo "::error::$f does not carry getit's key"; exit 1; }
  chmod 644 "$f"
  echo "signed $f"
done
