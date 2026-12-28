#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ANDROID_DIR="$ROOT_DIR/android"
WWW_DIR="$ROOT_DIR/www"
BUILD_DIR="$ROOT_DIR/build"
DIST_DIR="$ROOT_DIR/dist"
SDK_DIR="${ANDROID_HOME:-$HOME/Android/Sdk}"
BUILD_TOOLS="$SDK_DIR/build-tools/35.0.0"
PLATFORM_JAR="$SDK_DIR/platforms/android-35/android.jar"

KEYSTORE_DIR="$HOME/.local/share/furana"
KEYSTORE="$KEYSTORE_DIR/furana-mobile-release.jks"
KEY_ALIAS="furana-mobile"
KEY_PASS="FuranaMobile2026!"

echo "[1/7] Validating JS syntax & preparing build directories..."
node --check "$WWW_DIR/app.js"
rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR/res_compiled" "$BUILD_DIR/gen" "$BUILD_DIR/classes" "$BUILD_DIR/dex" "$BUILD_DIR/assets/www" "$DIST_DIR" "$KEYSTORE_DIR"

echo "[2/7] Generating launcher mipmap icons from original Furana icon..."
python3 - "$ROOT_DIR/../assets/icon.png" "$ANDROID_DIR/res" <<'PY'
import os, sys
from PIL import Image

src_path, res_dir = sys.argv[1], sys.argv[2]
im = Image.open(src_path).convert("RGBA")
sizes = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
for dpi, sz in sizes.items():
    out_dir = os.path.join(res_dir, f"mipmap-{dpi}")
    os.makedirs(out_dir, exist_ok=True)
    resized = im.resize((sz, sz), Image.LANCZOS)
    resized.save(os.path.join(out_dir, "ic_launcher.png"), "PNG")
print("Generated original Furana mipmap icons OK")
PY

echo "[3/7] Staging web assets into APK assets/www..."
cp -a "$WWW_DIR/." "$BUILD_DIR/assets/www/"
cp -f "$ROOT_DIR/../assets/icon.png" "$BUILD_DIR/assets/www/furana-icon.png"

echo "[4/7] Compiling Android resources with aapt2..."
"$BUILD_TOOLS/aapt2" compile --dir "$ANDROID_DIR/res" -o "$BUILD_DIR/res.zip"
"$BUILD_TOOLS/aapt2" link \
  -o "$BUILD_DIR/unsigned-raw.apk" \
  -I "$PLATFORM_JAR" \
  --manifest "$ANDROID_DIR/AndroidManifest.xml" \
  -A "$BUILD_DIR/assets" \
  --java "$BUILD_DIR/gen" \
  --auto-add-overlay \
  "$BUILD_DIR/res.zip"

echo "[5/7] Compiling Java sources and converting to DEX..."
ECJ_JAR="$HOME/.local/share/furana/tools/ecj.jar"
if command -v javac >/dev/null 2>&1; then
  javac --release 11 \
    -classpath "$PLATFORM_JAR" \
    -d "$BUILD_DIR/classes" \
    "$BUILD_DIR/gen/com/furana/mobile/R.java" \
    "$ANDROID_DIR/src/com/furana/mobile/MainActivity.java"
else
  java -jar "$ECJ_JAR" -1.8 -nowarn \
    -bootclasspath "$PLATFORM_JAR:$BUILD_TOOLS/core-lambda-stubs.jar" \
    -d "$BUILD_DIR/classes" \
    "$BUILD_DIR/gen/com/furana/mobile/R.java" \
    "$ANDROID_DIR/src/com/furana/mobile/MainActivity.java"
fi

find "$BUILD_DIR/classes" -name '*.class' -print0 | xargs -0 "$BUILD_TOOLS/d8" \
  --min-api 24 \
  --lib "$PLATFORM_JAR" \
  --output "$BUILD_DIR/dex"

echo "[6/7] Packing DEX, zipaligning and signing APK..."
cp "$BUILD_DIR/unsigned-raw.apk" "$BUILD_DIR/unsigned-with-dex.apk"
(cd "$BUILD_DIR/dex" && zip -q -u "$BUILD_DIR/unsigned-with-dex.apk" classes*.dex)

"$BUILD_TOOLS/zipalign" -f -p 4 "$BUILD_DIR/unsigned-with-dex.apk" "$BUILD_DIR/aligned.apk"

if [[ ! -f "$KEYSTORE" ]]; then
  echo "Generating persistent release keystore at $KEYSTORE..."
  keytool -genkeypair -v \
    -keystore "$KEYSTORE" \
    -storepass "$KEY_PASS" \
    -keypass "$KEY_PASS" \
    -alias "$KEY_ALIAS" \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Furana Mobile, OU=resenhadev, O=Furana, L=Sao Paulo, ST=SP, C=BR"
fi

OUT_APK="$DIST_DIR/FuranaMobile.apk"
"$BUILD_TOOLS/apksigner" sign \
  --v1-signing-enabled true \
  --v2-signing-enabled true \
  --v3-signing-enabled true \
  --ks "$KEYSTORE" \
  --ks-key-alias "$KEY_ALIAS" \
  --ks-pass "pass:$KEY_PASS" \
  --key-pass "pass:$KEY_PASS" \
  --out "$OUT_APK" \
  "$BUILD_DIR/aligned.apk"

echo "[7/7] Verifying APK signature & copying deliverables..."
"$BUILD_TOOLS/apksigner" verify --verbose "$OUT_APK"
cp -f "$OUT_APK" "$HOME/Downloads/FuranaMobile.apk"
if [[ -d "$HOME/Área de trabalho" ]]; then
  cp -f "$OUT_APK" "$HOME/Área de trabalho/FuranaMobile.apk"
fi
ls -lh "$OUT_APK" "$HOME/Downloads/FuranaMobile.apk"
echo "BUILD COMPLETE: $OUT_APK"
