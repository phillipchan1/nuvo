import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";
// Instrument's chrome — after index.css, where the skin sheet used to load (D-189).
import "./styles/instrument.css";
// The kit's parts (D-190) — src/components/kit/.
import "./styles/kit.css";
// The frame — ground, sidebar, inset panel (D-190).
import "./styles/frame.css";
// The decks — the project and initiative planners on the kit (D-190).
import "./styles/decks.css";
// The Build floors' List, Board and Document layouts (D-190).
import "./styles/floors.css";
// The pool — the Schedule rail and the one task row / list / add box (D-190).
import "./styles/rail.css";
// Documents, dialogs and the chat (D-190) — the record, Settings, Nuvo.
import "./styles/documents.css";
// The Flow layout — rituals, Plan the week, onboarding, login (D-190).
import "./styles/flows.css";
// The statement pages — sign-in, first run, welcome, paywall (D-192).
import "./styles/statement.css";
import "./styles/times.css";
import { timesTokenFromPath } from "./lib/timesLinks";
import "./styles/orientation.css";
import "./styles/popovers.css";
import "./styles/memory.css";
import "./styles/nuvo.css";
// The phone — the kit at touch size (src/components/mobile/).
import "./styles/phone.css";
import "./styles/native.css";
import "./styles/momentum.css";
// The top of the finish ladder — Week landed · Shipped (D-237).
import "./styles/moment.css";
import { installNativeFeel } from "./lib/nativeFeel";
import { PostHogProvider } from "@posthog/react";
import { isTauri as isTauriShell, isMac, isMobileTauri } from "./lib/platform";
import { initPosthog, posthog } from "./lib/posthog";
import { captureReferralCodeFromLocation } from "./lib/referral";
// Side effect: captures beforeinstallprompt before React mounts (Settings →
// About surfaces it as an "Install Nuvo" row).
import "./lib/installPrompt";

// Friend code from a shared link (`?code=PHIL`) — stash before React so it
// survives signup → trial → checkout. Never called "invite" (calendar guests).
captureReferralCodeFromLocation();

const isTauri = isTauriShell();

// Native feel: :active under touch, no browser context menu on app chrome,
// spellcheck only on long-form text (src/lib/nativeFeel.ts).
installNativeFeel();

// Reserve left inset for macOS traffic lights when running in Tauri desktop.
if (isTauri) {
  document.documentElement.classList.add("tauri");
  if (isMobileTauri()) document.documentElement.classList.add("tauri-ios");
  else if (isMac()) document.documentElement.classList.add("tauri-macos");
}

// Register the PWA service worker — web/installed only. Never inside the Tauri
// webview (it ships no SW and owns its own updater), and only in a secure
// context (https / localhost). The virtual module exists only in web builds.
if (!isTauri && "serviceWorker" in navigator && window.isSecureContext) {
  import("virtual:pwa-register")
    .then(({ registerSW }) => {
      registerSW({
        immediate: true,
        // The SW uses `autoUpdate`, but the browser only looks for a new one on
        // navigation or ~daily — and an installed iOS PWA never checks on resume.
        // That left fresh deploys hidden behind the cached app. Nudge the SW to
        // check on launch, whenever the app regains focus, and hourly while open;
        // autoUpdate then activates the new build (and reloads) on its own.
        onRegisteredSW(_swUrl, registration) {
          if (!registration) return;
          const check = () => void registration.update();
          check();
          setInterval(check, 60 * 60 * 1_000);
          document.addEventListener("visibilitychange", () => {
            if (document.visibilityState === "visible") check();
          });
          window.addEventListener("focus", check);
        },
      });
    })
    .catch(() => {
      /* no SW in this build (e.g. Tauri bundle) — ignore */
    });
}

// Dev verify harnesses — reached at ?emblem / ?planweek / ?horizon / ?year / ?sitting / ?gather / ?focus / ?domains / ?build / ?weekcrown / ?meet / ?capture / ?sheets / ?rail / ?login / ?memory, no auth/shell.
const params = new URLSearchParams(window.location.search);
const showEmblemHarness = import.meta.env.DEV && params.has("emblem");
const showPlanWeekHarness = import.meta.env.DEV && params.has("planweek");
// `?daycal` kept as an alias: it opened the Day lens alone, and the Day lens is
// now one of the five faces this frame shows together.
const showCalendarHarness = import.meta.env.DEV && (params.has("horizon") || params.has("daycal"));
const showYearHarness = import.meta.env.DEV && params.has("year");
const showMeetHarness = import.meta.env.DEV && params.has("meet");
const showDomainHarness = import.meta.env.DEV && params.has("domains");
const showBuildHarness = import.meta.env.DEV && params.has("build");
const showDraftsHarness = import.meta.env.DEV && params.has("drafts");
const showWeekCrownHarness = import.meta.env.DEV && params.has("weekcrown");
const showSittingHarness = import.meta.env.DEV && params.has("sitting");
const showGatherHarness = import.meta.env.DEV && params.has("gather");
const showFocusHarness = import.meta.env.DEV && params.has("focus");
const showCaptureHarness = import.meta.env.DEV && params.has("capture");
const showSheetsHarness = import.meta.env.DEV && params.has("sheets");
const showRailHarness = import.meta.env.DEV && params.has("rail");
const showKitHarness = import.meta.env.DEV && params.has("kit");
const showSearchHarness = import.meta.env.DEV && params.has("search");
const showMemoryHarness = import.meta.env.DEV && params.has("memory");
const showStatementHarness = import.meta.env.DEV && params.has("statement");
const showMomentHarness = import.meta.env.DEV && params.has("moments");
const showOrientationHarness = import.meta.env.DEV && params.has("orientation");
const showLoginHarness = import.meta.env.DEV && params.has("login");
// `?docs` — the record, create, Settings, Shortcuts, ship and the chat (D-190).
const showTimesHarness = import.meta.env.DEV && params.has("times");
// A guest holding a times link — public, no sign-in, no app shell (D-261).
const timesToken = timesTokenFromPath(window.location.pathname);
const showDocsHarness = import.meta.env.DEV && params.has("docs");
// `?decks` — both planner decks: the crown, the line and Get ready (D-207).
const showDeckHarness = import.meta.env.DEV && params.has("decks");

if (timesToken) {
  void import("./components/times/TimesPage").then(({ TimesRoute }) => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <TimesRoute token={timesToken} />
      </React.StrictMode>,
    );
  });
} else if (showTimesHarness) {
  void import("./components/times/TimesHarness").then(({ default: TimesHarness }) => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <TimesHarness />
      </React.StrictMode>,
    );
  });
} else if (showDeckHarness) {
  void import("./components/ondeck/DeckHarness").then(({ default: DeckHarness }) => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <DeckHarness />
      </React.StrictMode>,
    );
  });
} else if (showDocsHarness) {
  void import("./components/record/DocumentHarness").then(({ default: DocumentHarness }) => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <DocumentHarness />
      </React.StrictMode>,
    );
  });
} else if (showMeetHarness) {
  void import("./components/MeetHarness").then(({ default: MeetHarness }) => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <MeetHarness />
      </React.StrictMode>,
    );
  });
} else if (showEmblemHarness) {
  void import("./components/floors/EmblemHarness").then(({ default: EmblemHarness }) => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <EmblemHarness />
      </React.StrictMode>,
    );
  });
} else if (showCalendarHarness) {
  void import("./components/mobile/CalendarHarness").then(({ default: CalendarHarness }) => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <CalendarHarness />
      </React.StrictMode>,
    );
  });
} else if (showOrientationHarness) {
  void import("./components/orientation/OrientationHarness").then(({ default: OrientationHarness }) => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <OrientationHarness />
      </React.StrictMode>,
    );
  });
} else if (showStatementHarness) {
  void import("./components/statement/StatementHarness").then(({ default: StatementHarness }) => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <StatementHarness />
      </React.StrictMode>,
    );
  });
} else if (showMomentHarness) {
  void import("./components/moment/MomentHarness").then(({ default: MomentHarness }) => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <MomentHarness />
      </React.StrictMode>,
    );
  });
} else if (showMemoryHarness) {
  void import("./components/memory/MemoryHarness").then(({ default: MemoryHarness }) => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <MemoryHarness />
      </React.StrictMode>,
    );
  });
} else if (showSearchHarness) {
  void import("./components/search/SearchHarness").then(({ default: SearchHarness }) => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <SearchHarness />
      </React.StrictMode>,
    );
  });
} else if (showKitHarness) {
  void import("./components/kit/KitHarness").then(({ default: KitHarness }) => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <KitHarness />
      </React.StrictMode>,
    );
  });
} else if (showRailHarness) {
  void import("./components/RailHarness").then(({ default: RailHarness }) => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <RailHarness />
      </React.StrictMode>,
    );
  });
} else if (showSheetsHarness) {
  void import("./components/mobile/SheetsHarness").then(({ default: SheetsHarness }) => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <SheetsHarness />
      </React.StrictMode>,
    );
  });
} else if (showCaptureHarness) {
  void import("./components/mobile/CaptureHarness").then(({ default: CaptureHarness }) => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <CaptureHarness />
      </React.StrictMode>,
    );
  });
} else if (showDomainHarness) {
  void import("./components/mobile/DomainHarness").then(({ default: DomainHarness }) => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <DomainHarness />
      </React.StrictMode>,
    );
  });
} else if (showDraftsHarness) {
  void import("./components/ondeck/DraftsHarness").then(({ default: DraftsHarness }) => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <DraftsHarness />
      </React.StrictMode>,
    );
  });
} else if (showBuildHarness) {
  void import("./components/mobile/BuildFacesHarness").then(({ default: BuildFacesHarness }) => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <BuildFacesHarness />
      </React.StrictMode>,
    );
  });
} else if (showYearHarness) {
  void import("./components/calendar/YearHarness").then(({ default: YearHarness }) => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <YearHarness />
      </React.StrictMode>,
    );
  });
} else if (showWeekCrownHarness) {
  void import("./components/mobile/WeekCrownHarness").then(({ default: WeekCrownHarness }) => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <WeekCrownHarness />
      </React.StrictMode>,
    );
  });
} else if (showFocusHarness) {
  void import("./components/focus/FocusHarness").then(({ default: FocusHarness }) => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <FocusHarness />
      </React.StrictMode>,
    );
  });
} else if (showGatherHarness) {
  void import("./components/GatherHarness").then(({ default: GatherHarness }) => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <GatherHarness />
      </React.StrictMode>,
    );
  });
} else if (showSittingHarness) {
  void import("./components/SittingHarness").then(({ default: SittingHarness }) => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <SittingHarness />
      </React.StrictMode>,
    );
  });
} else if (showLoginHarness) {
  void import("./components/LoginHarness").then(({ default: LoginHarness }) => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <LoginHarness />
      </React.StrictMode>,
    );
  });
} else if (showPlanWeekHarness) {
  void import("./components/mobile/PlanWeekHarness").then(({ default: PlanWeekHarness }) => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <PlanWeekHarness />
      </React.StrictMode>,
    );
  });
} else {
  initPosthog();
  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <PostHogProvider client={posthog}>
        <App />
      </PostHogProvider>
    </React.StrictMode>,
  );
}
