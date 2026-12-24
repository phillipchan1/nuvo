/**
 * The iOS 27 SDK, the scene manifest and tao move together.
 *
 * Built with the iOS 27 SDK and no scene manifest, the app starts and stays
 * black. tao before 0.36 crashed adopting one, and before 0.38 dropped the
 * `nuvo://` link a cold launch was opened with — the lock-screen widgets' whole
 * job. Each part typechecks, builds and uploads to TestFlight without the
 * others; the only symptom is on the phone. So the set is pinned here. See docs/ios-releases.md § iPhone Duo.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (rel: string) => readFileSync(join(import.meta.dirname, "..", rel), "utf8");

describe("the iOS 27 SDK set", () => {
  const postinit = read("scripts/ios-postinit.sh");
  const workflow = read(".github/workflows/ios-release.yml");

  it("declares one scene, with tao's delegate as a static entry", () => {
    expect(postinit).toContain('SCENE=":UIApplicationSceneManifest"');
    expect(postinit).toContain("UISceneConfigurations:UIWindowSceneSessionRoleApplication");
    expect(postinit).toMatch(/UIApplicationSupportsMultipleScenes bool false/);
    // An empty UISceneConfigurations is reported to end the app at launch (tauri#15719).
    expect(postinit).toMatch(/UISceneDelegateClassName string TaoSceneDelegate/);
  });

  it("writes it after the last xcodegen run, which rewrites Info.plist", () => {
    expect(postinit.indexOf('SCENE=":UIApplicationSceneManifest"')).toBeGreaterThan(
      postinit.lastIndexOf("ruby "),
    );
  });

  it("resolves a tao that can adopt it and keeps a cold launch's link", () => {
    const [, major, minor] = read("src-tauri/Cargo.lock").match(/name = "tao"\nversion = "(\d+)\.(\d+)\./) ?? [];
    expect(Number(major) * 1000 + Number(minor)).toBeGreaterThanOrEqual(38);
  });

  it("builds TestFlight on an Xcode 27 image, with the linker tool swift-rs needs there", () => {
    const job = workflow.slice(workflow.indexOf("\n  testflight:"));
    expect(job).toMatch(/runs-on: xcode-27$/m);
    expect(job).toMatch(/components: llvm-tools$/m);
    expect(job).toContain("--show-sdk-version");
  });
});
