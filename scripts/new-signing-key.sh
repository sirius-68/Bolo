#!/usr/bin/env bash
# Makes getit's private signing key. Run it ONCE, on your own computer, never in GitHub Actions.
#   bash scripts/new-signing-key.sh            (needs Java; with the GitHub CLI signed in, it also saves the secrets)
# Whoever has this key can publish updates of getit, and without it nobody can, you included:
# keep getit-release.jks and its password in two safe places (a password manager and an offline copy).
set -euo pipefail
REPO=sirius-68/Bolo
DIR="${1:-$HOME/getit-signing-key}"
command -v keytool > /dev/null || { echo "Java is missing. Install it from https://adoptium.net and run this again."; exit 1; }
[ ! -e "$DIR/getit-release.jks" ] || { echo "There is already a key in $DIR. Not making another."; exit 1; }
umask 077; mkdir -p "$DIR"
KEY_PASS=$(head -c 256 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | cut -c1-32); export KEY_PASS
[ ${#KEY_PASS} -eq 32 ] || { echo "could not make a password"; exit 1; }
keytool -genkeypair -storetype PKCS12 -keystore "$DIR/getit-release.jks" -alias getit -keyalg RSA -keysize 4096 -validity 18250 \
  -dname "CN=getit, O=igne-industries" -storepass:env KEY_PASS -keypass:env KEY_PASS
printf '%s\n' "$KEY_PASS" > "$DIR/password.txt"
base64 < "$DIR/getit-release.jks" | tr -d '\n' > "$DIR/key-base64.txt"
echo "The key is in $DIR. Back up getit-release.jks and password.txt now."
if command -v gh > /dev/null && gh auth status > /dev/null 2>&1; then
  gh secret set ANDROID_KEYSTORE_B64 --repo "$REPO" < "$DIR/key-base64.txt"
  printf '%s' "$KEY_PASS" | gh secret set ANDROID_KEYSTORE_PASSWORD --repo "$REPO"
  echo "Both secrets are saved in GitHub. Next: Actions → Android → Run workflow, with \"release\" ticked."
else
  echo "Now add two secrets at https://github.com/$REPO/settings/secrets/actions :"
  echo "  ANDROID_KEYSTORE_B64       everything in $DIR/key-base64.txt"
  echo "  ANDROID_KEYSTORE_PASSWORD  what is in $DIR/password.txt"
fi
