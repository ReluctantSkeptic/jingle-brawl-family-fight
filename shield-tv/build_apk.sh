#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
GAME_PUBLIC="$REPO_DIR/game/public"
OUT_DIR="$REPO_DIR/shield-apk"
OUT_APK="$OUT_DIR/jingle-brawl-shield.apk"

SDK="${ANDROID_HOME:-/home/box/android-sdk}"
BT="$SDK/build-tools/35.0.0"
PLATFORM="$SDK/platforms/android-34/android.jar"

WORK="$(mktemp -d /tmp/jb-shield-build.XXXXXX)"
trap 'rm -rf "$WORK"' EXIT

mkdir -p "$OUT_DIR" "$WORK/compiled-res" "$WORK/gen" "$WORK/classes" "$WORK/dex" "$WORK/assets/web"

echo "==> Copying bundled web assets from $GAME_PUBLIC"
cp -a "$GAME_PUBLIC/." "$WORK/assets/web/"

echo "==> Compiling Android resources with aapt2"
"$BT/aapt2" compile --dir "$SCRIPT_DIR/res" -o "$WORK/compiled-res/res.zip"

echo "==> Linking resources and assets with aapt2"
"$BT/aapt2" link \
  -I "$PLATFORM" \
  --manifest "$SCRIPT_DIR/AndroidManifest.xml" \
  --java "$WORK/gen" \
  -A "$WORK/assets" \
  -o "$WORK/unsigned.apk" \
  "$WORK/compiled-res/res.zip"

echo "==> Compiling Java sources"
javac --release 11 \
  -classpath "$PLATFORM" \
  -d "$WORK/classes" \
  "$SCRIPT_DIR/src/com/stasyuk/jinglebrawl/tv/LocalAssetServer.java" \
  "$SCRIPT_DIR/src/com/stasyuk/jinglebrawl/tv/MainActivity.java" \
  "$WORK/gen/com/stasyuk/jinglebrawl/tv/R.java"

echo "==> Converting classes to classes.dex with d8"
"$BT/d8" --min-api 26 --lib "$PLATFORM" --output "$WORK/dex" \
  $(find "$WORK/classes" -name '*.class')

echo "==> Packaging classes.dex into APK"
python3 -c "import zipfile, sys; z = zipfile.ZipFile(sys.argv[1], 'a', zipfile.ZIP_DEFLATED); z.write(sys.argv[2], 'classes.dex'); z.close()" "$WORK/unsigned.apk" "$WORK/dex/classes.dex"

echo "==> Aligning APK with zipalign"
"$BT/zipalign" -f -p 4 "$WORK/unsigned.apk" "$WORK/aligned.apk"

KEYSTORE="$SCRIPT_DIR/jingle-brawl-release.jks"
if [ ! -f "$KEYSTORE" ]; then
  echo "==> Generating signing keystore at $KEYSTORE"
  keytool -genkeypair -v \
    -keystore "$KEYSTORE" \
    -storepass jinglebrawl2026 \
    -keypass jinglebrawl2026 \
    -alias jinglebrawl \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Jingle Brawl, OU=Stasyuk Family, O=Stasyuk, L=Seattle, ST=WA, C=US"
fi

echo "==> Signing APK with apksigner"
"$BT/apksigner" sign \
  --ks "$KEYSTORE" \
  --ks-pass pass:jinglebrawl2026 \
  --key-pass pass:jinglebrawl2026 \
  --ks-key-alias jinglebrawl \
  --out "$OUT_APK" \
  "$WORK/aligned.apk"

echo "==> Verifying signed APK"
"$BT/apksigner" verify --verbose "$OUT_APK"
ls -lh "$OUT_APK"
