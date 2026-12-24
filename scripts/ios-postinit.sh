#!/usr/bin/env bash
# Patches the generated Xcode project after `tauri ios init`. Safe to re-run.
# Called from CI (.github/workflows/ios-release.yml) and local iOS builds.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PLIST="${ROOT}/src-tauri/gen/apple/nuvo_iOS/Info.plist"

if [ ! -f "$PLIST" ]; then
  echo "ios-postinit: Info.plist not found at $PLIST — run 'npm run tauri ios init -- --ci' first"
  exit 1
fi

# Lock-screen / Home Screen widgets — adds the WidgetKit extension target to the
# generated project and regenerates it via `xcodegen generate`. Must run FIRST:
# xcodegen owns nuvo_iOS/Info.plist (project.yml declares `info.path` +
# `info.properties` for that target), so regenerating rewrites the file from
# project.yml's properties and silently drops anything patched below it —
# ITSAppUsesNonExemptEncryption, CFBundleURLTypes, the orientation lock all
# vanished this way (App Store Connect kept flagging every build "Missing
# Compliance" because of it). NUVO_IOS_WIDGETS=0 ships the plain app if the
# extension ever blocks a build.
if [ "${NUVO_IOS_WIDGETS:-1}" = "1" ]; then
  ruby "${ROOT}/scripts/ios-widgets.rb"
else
  echo "ios-widgets: skipped (NUVO_IOS_WIDGETS=0)"
fi

# The watchOS companion. Same constraint as the widgets — it regenerates the
# project, so it must run BEFORE the PlistBuddy patches below. All three
# injection scripts are commutative with each other (each re-reads project.yml
# from disk), so this order is only for readability.
#
# Injecting the target is safe on its own: it is deliberately NOT a dependency
# of the app (see ios-watch.rb — `tauri ios build` forces `-sdk iPhoneOS` on
# every target it builds, which miscompiled the watch app and reddened CI run
# 31719213175). Nothing builds it here. The release path builds it separately
# via scripts/ios-watch-build.sh and the app's "Embed Nuvo Watch" phase copies
# the product in; with NUVO_WATCH_APP unset that phase is a no-op, so a local
# `tauri ios dev` is unaffected. NUVO_IOS_WATCH=0 leaves the target out entirely.
if [ "${NUVO_IOS_WATCH:-1}" = "1" ]; then
  ruby "${ROOT}/scripts/ios-watch.rb"
else
  echo "ios-watch: skipped (NUVO_IOS_WATCH=0)"
fi

# Sign in with Apple — points the app target's CODE_SIGN_ENTITLEMENTS at the
# committed src-tauri/ios/Nuvo.entitlements, which declares
# com.apple.developer.applesignin. App Store guideline 4.8 makes this
# non-optional for Nuvo: we offer Google Sign-In, which forfeits the "own
# account system only" exemption.
#
# Same constraint as the two above — ios-siwa.rb runs `xcodegen generate`, so it
# must run BEFORE the PlistBuddy patches below or they are silently reverted.
# All three injection scripts re-read project.yml from disk, so their order
# among themselves is only for readability.
#
# Needs "Sign In with Apple" enabled on App ID day.nuvo.app in the Apple
# Developer portal, or signing fails with "Provisioning profile doesn't include
# the com.apple.developer.applesignin entitlement" (docs/apple-sign-in.md).
# NUVO_IOS_SIWA=0 unblocks a local build without it — never a release, which
# would be a 4.8 rejection.
if [ "${NUVO_IOS_SIWA:-1}" = "1" ]; then
  ruby "${ROOT}/scripts/ios-siwa.rb"
else
  echo "ios-siwa: skipped (NUVO_IOS_SIWA=0)"
fi

# App Store export compliance — Nuvo uses HTTPS only (Supabase); no custom crypto.
/usr/libexec/PlistBuddy -c "Add :ITSAppUsesNonExemptEncryption bool false" "$PLIST" 2>/dev/null \
  || /usr/libexec/PlistBuddy -c "Set :ITSAppUsesNonExemptEncryption false" "$PLIST"

# Deep links for widgets / Siri / home-screen shortcuts. tauri-plugin-deep-link
# delivers the opened URL to the webview; MobileShell's applyShortcut opens the
# matching overlay (src/lib/shortcuts.ts). nuvo://capture → the capture sheet,
# nuvo://chat → the Nuvo chat.
/usr/libexec/PlistBuddy -c "Delete :CFBundleURLTypes" "$PLIST" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Add :CFBundleURLTypes array" "$PLIST"
/usr/libexec/PlistBuddy -c "Add :CFBundleURLTypes:0 dict" "$PLIST"
/usr/libexec/PlistBuddy -c "Add :CFBundleURLTypes:0:CFBundleURLName string day.nuvo.app" "$PLIST"
/usr/libexec/PlistBuddy -c "Add :CFBundleURLTypes:0:CFBundleURLSchemes array" "$PLIST"
/usr/libexec/PlistBuddy -c "Add :CFBundleURLTypes:0:CFBundleURLSchemes:0 string nuvo" "$PLIST"

# iPhone: portrait only (matches PWA manifest orientation).
/usr/libexec/PlistBuddy -c "Delete :UISupportedInterfaceOrientations" "$PLIST" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Add :UISupportedInterfaceOrientations array" "$PLIST"
/usr/libexec/PlistBuddy -c "Add :UISupportedInterfaceOrientations:0 string UIInterfaceOrientationPortrait" "$PLIST"

# iPad: every orientation (D-218). An iPad wears the desktop shell when it is
# wide enough, and landscape is how an 11" iPad is held at a desk. All four is
# also what iPadOS asks for multitasking (Split View / Stage Manager); a window
# narrower than 768pt falls back to the phone shell on its own (useIsMobile).
/usr/libexec/PlistBuddy -c "Delete :UISupportedInterfaceOrientations~ipad" "$PLIST" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Add :UISupportedInterfaceOrientations~ipad array" "$PLIST"
i=0
for o in Portrait PortraitUpsideDown LandscapeLeft LandscapeRight; do
  /usr/libexec/PlistBuddy -c "Add :UISupportedInterfaceOrientations~ipad:${i} string UIInterfaceOrientation${o}" "$PLIST"
  i=$((i + 1))
done

# UIScene lifecycle, which the iOS 27 SDK requires; only an app built with 27.1+
# may fill an iPhone Duo's inner display. Without this the app starts and stays
# black. The delegate is named statically because an empty UISceneConfigurations
# is reported to end the app at launch on a device (tauri-apps/tauri#15719), and
# the class must be tao's own: `TaoSceneDelegate`. One window: Nuvo has nothing
# to show in a second scene.
# Needs tao 0.38+ (src-tauri/Cargo.toml). tests/ios-scene-manifest.test.ts.
SCENE=":UIApplicationSceneManifest"
ROLE="${SCENE}:UISceneConfigurations:UIWindowSceneSessionRoleApplication"
/usr/libexec/PlistBuddy -c "Delete ${SCENE}" "$PLIST" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Add ${SCENE} dict" "$PLIST"
/usr/libexec/PlistBuddy -c "Add ${SCENE}:UIApplicationSupportsMultipleScenes bool false" "$PLIST"
/usr/libexec/PlistBuddy -c "Add ${SCENE}:UISceneConfigurations dict" "$PLIST"
/usr/libexec/PlistBuddy -c "Add ${ROLE} array" "$PLIST"
/usr/libexec/PlistBuddy -c "Add ${ROLE}:0 dict" "$PLIST"
/usr/libexec/PlistBuddy -c "Add ${ROLE}:0:UISceneConfigurationName string Nuvo" "$PLIST"
/usr/libexec/PlistBuddy -c "Add ${ROLE}:0:UISceneDelegateClassName string TaoSceneDelegate" "$PLIST"

# `tauri ios init` emits Tauri's default asset catalog; overlay the Nuvo icons
# generated from src-tauri/app-icon.svg (npm run tauri:icon).
ICON_SRC="${ROOT}/src-tauri/icons/ios"
ICON_DST="${ROOT}/src-tauri/gen/apple/Assets.xcassets/AppIcon.appiconset"
if [ ! -d "$ICON_SRC" ]; then
  echo "ios-postinit: missing $ICON_SRC — run 'npm run tauri:icon' first"
  exit 1
fi
cp -f "${ICON_SRC}"/*.png "${ICON_DST}/"
echo "ios-postinit: copied Nuvo icons into ${ICON_DST}"

# App Store Connect rejects any iOS app icon carrying an alpha channel (90717).
# `npm run tauri:icon` renders these alpha-free (scripts/gen-ios-icons.sh),
# but guard here too so a regenerated-and-recommitted icon can't silently
# reintroduce it.
python3 - "$ICON_DST" <<'PY'
import glob
import struct
import sys

dst = sys.argv[1]
# PNG color type lives at byte 25 of the IHDR chunk; 4 = grayscale+alpha, 6 = RGBA.
bad = []
for path in sorted(glob.glob(f"{dst}/*.png")):
    with open(path, "rb") as f:
        header = f.read(26)
    color_type = header[25]
    if color_type in (4, 6):
        bad.append(path)

if bad:
    print("ios-postinit: these icons carry an alpha channel (App Store will reject them):")
    for path in bad:
        print(f"  {path}")
    print("ios-postinit: run 'npm run tauri:icon' (which strips alpha) and recommit src-tauri/icons/ios/")
    sys.exit(1)
PY

echo "ios-postinit: patched $PLIST"
