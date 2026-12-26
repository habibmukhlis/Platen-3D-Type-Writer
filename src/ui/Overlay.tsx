import { useEffect, useState } from "react";
import { getCore } from "../app/core";
import { useStore } from "../app/store";
import { t } from "../app/i18n";
import { discardDraft, loadDraft } from "../document/draftStorage";
import type { InputManager } from "../input/InputManager";
import { getCanvasVideoRecorder } from "../recorder/CanvasVideoRecorder";
import { promptInstallApp, isAppInstalled, subscribeToInstallPrompt } from "../app/pwa";
import { ControlDesk } from "./ControlDesk";
import { PartInfo } from "./PartInfo";
import { ExportDrawer } from "./ExportDrawer";
import { CustomizeDrawer } from "./CustomizeDrawer";
import { VerifyDrawer } from "./VerifyDrawer";
import { MainMenuModal } from "./MainMenuModal";

export function Overlay({ manager }: { manager: InputManager | null }) {
  const state = useStore();
  const core = getCore();
  const [hasTyped, setHasTyped] = useState(false);
  const [imePreview, setImePreview] = useState("");
  const [canInstall, setCanInstall] = useState(false);
  const [isInstalled, setIsInstalled] = useState(isAppInstalled());

  useEffect(() => {
    return subscribeToInstallPrompt((avail) => {
      setCanInstall(avail);
      setIsInstalled(isAppInstalled());
    });
  }, []);

  const recorder = getCanvasVideoRecorder();
  const recording = useStore((s) => s.recording);
  const setRecording = useStore((s) => s.setRecording);
  const recordingDuration = useStore((s) => s.recordingDuration);
  const setRecordingDuration = useStore((s) => s.setRecordingDuration);
  const setHasRecordedVideo = useStore((s) => s.setHasRecordedVideo);

  useEffect(() => {
    const unsubStatus = recorder.onStatusChange((status) => {
      setRecording(status === "recording");
    });
    const unsubTick = recorder.onTick((duration) => {
      setRecordingDuration(duration);
    });
    return () => {
      unsubStatus();
      unsubTick();
    };
  }, [recorder, setRecording, setRecordingDuration]);

  const toggleRecording = async () => {
    if (recorder.isRecording()) {
      const blob = await recorder.stop();
      if (blob && blob.size > 0) {
        setHasRecordedVideo(true);
        state.showPlaqueKey("plaque.recStopped", 4500);
      }
    } else {
      const canvas = document.querySelector("canvas");
      if (!canvas) {
        state.showPlaque("CANVAS NOT AVAILABLE");
        return;
      }
      const audioNodes = core.sound.getAudioNodes();
      const started = recorder.start(canvas, audioNodes, { fps: 60 });
      if (started) {
        state.showPlaqueKey("plaque.recStarted", 3500);
      }
    }
  };

  useEffect(() => core.machine.bus.on("impact", () => setHasTyped(true)), [core]);
  useEffect(() => {
    if (!manager) return;
    return manager.imeBus.on("preview", ({ text }) => setImePreview(text as string));
  }, [manager]);

  // Zen mode: fade out HUD chrome while actively typing, reveal cleanly on pointer activity.
  useEffect(() => {
    const enterZen = () => {
      const s = useStore.getState();
      if (
        !s.zenEnabled ||
        s.sidebarOpen ||
        s.mainMenuOpen ||
        s.exportOpen ||
        s.customizeOpen ||
        s.verifyOpen ||
        s.clearConfirm ||
        !s.panelHidden ||
        s.cameraMode === "inspect"
      ) {
        return;
      }
      s.setZenActive(true);
    };
    const revealHud = () => {
      if (useStore.getState().zenActive) {
        useStore.getState().setZenActive(false);
      }
    };
    const offImpact = core.machine.bus.on("impact", enterZen);
    const offKey = core.machine.bus.on("keyTravel", enterZen);
    window.addEventListener("pointermove", revealHud, { passive: true });
    window.addEventListener("pointerdown", revealHud, { passive: true });
    return () => {
      offImpact();
      offKey();
      window.removeEventListener("pointermove", revealHud);
      window.removeEventListener("pointerdown", revealHud);
    };
  }, [core]);

  const exploded = state.explodeCurrent > 0.08;
  const atMargin = state.stats.col >= core.manuscript.bellCol && !state.stats.pageFull && !exploded;
  const pageFull = state.stats.pageFull && !exploded;
  const isInspect = state.cameraMode === "inspect";
  const isModalOpen =
    state.sidebarOpen ||
    state.mainMenuOpen ||
    state.exportOpen ||
    state.customizeOpen ||
    state.verifyOpen ||
    state.clearConfirm ||
    !state.panelHidden;
  const zenHidden = state.zenActive && !isInspect && !isModalOpen;

  const toggleInspectMode = () => {
    if (state.cameraMode === "inspect") {
      state.setCameraMode("paper");
      state.showPlaque("PAPER VIEW", 1800);
    } else {
      state.setZenActive(false);
      state.setCameraMode("inspect");
      state.showPlaque("INSPECT VIEW (FREE ORBIT) · PRESS ESC TO EXIT", 2600);
    }
  };

  const resumeDraft = () => {
    const draft = loadDraft();
    if (draft) {
      core.manuscript.restore(draft);
      state.showPlaqueKey("plaque.draftRestored");
    }
    state.setDraftExists(false);
  };

  const handleOverlayDoubleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null;
    if (
      target &&
      target.closest(
        "button, input, select, textarea, label, .panel, .drawer, .main-menu-modal, .part-info, .confirm-card",
      )
    ) {
      return;
    }
    if (state.cameraMode !== "inspect") {
      state.setZenActive(false);
      state.setCameraMode("inspect");
      state.showPlaque("INSPECT VIEW (FREE ORBIT) · PRESS ESC TO EXIT", 2600);
    }
  };

  return (
    <div
      className={`overlay ${zenHidden ? "zen-mode" : ""}`}
      data-zen={zenHidden ? "true" : "false"}
      onDoubleClick={handleOverlayDoubleClick}
    >
      {/* Top-Left Corner: Menu Button & Clean Minimal Brand */}
      <div className="top-left-actions zen-chrome">
        <button
          className={`hud-btn menu-trigger-btn ${state.sidebarOpen ? "active" : ""}`}
          onClick={() => state.toggleSidebar()}
          aria-label={state.sidebarOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={state.sidebarOpen}
          title="Toggle Navigation Menu (ESC)"
        >
          <span className="menu-icon-bars">☰</span>
          <span className="menu-btn-label">MENU</span>
        </button>

        <div className="hud-minimal-brand">
          <span className="brand-name">PLATEN</span>
          <span className="brand-ver">v.01</span>
        </div>
      </div>

      {/* Top-Right HUD Actions */}
      <div className="top-actions zen-chrome">
        <button
          className={`hud-btn btn-inspect-top ${isInspect ? "active" : ""}`}
          onClick={toggleInspectMode}
          aria-label={isInspect ? "Exit inspect mode" : "Explore and inspect 3D typewriter"}
          aria-pressed={isInspect}
          title={isInspect ? "Return to Paper View (ESC)" : "Free-orbit Inspect / Explore View (Double-click scene)"}
        >
          <span>{isInspect ? "Exit Inspect" : "Explore"}</span>
        </button>

        <button
          className={`hud-btn btn-zen-top ${state.zenEnabled ? "active" : ""}`}
          onClick={() => state.toggleZenEnabled()}
          aria-label={state.zenEnabled ? "Disable Zen auto-hide while typing" : "Enable Zen auto-hide while typing"}
          aria-pressed={state.zenEnabled}
          title={state.zenEnabled ? "Zen Mode: ON (HUD hides while typing)" : "Zen Mode: OFF"}
        >
          <span>Zen</span>
        </button>

        <button
          className={`hud-btn btn-rec ${recording ? "recording" : ""}`}
          onClick={toggleRecording}
          aria-label={recording ? "Stop Recording Proof" : "Start Recording Proof"}
          title={
            recording
              ? "Stop 60 FPS video recording"
              : "Record 60 FPS video with synchronized mechanical sound effects"
          }
        >
          <span className="rec-dot" />
          <span>{recording ? t("btn.stopRec") : t("btn.rec")}</span>
          {recording && (
            <span className="hud-rec-timer">
              {String(Math.floor(recordingDuration / 60)).padStart(2, "0")}:
              {String(recordingDuration % 60).padStart(2, "0")}
            </span>
          )}
        </button>

        <button
          className="hud-btn"
          onClick={() => promptInstallApp()}
          title={canInstall ? "Install Platen as an offline Desktop or Mobile app" : "Install as Web App"}
        >
          {isInstalled ? "App Installed" : "Install App"}
        </button>

        <button
          className="hud-btn"
          onClick={() => state.setExportOpen(true)}
          title="Export Manuscript as PDF, Markdown, Plain Text, or Crypto Proof"
        >
          Export
        </button>

        <button
          className="hud-btn"
          onClick={() => state.setVerifyOpen(true)}
          title="Verify Cryptographic Keystroke Ledger"
        >
          Verify
        </button>
      </div>

      {/* Floating In-Viewport Quick Explore / Exit Inspect Control */}
      <div className={`viewport-inspect-anchor ${isInspect ? "is-inspect" : "zen-chrome"}`}>
        <button
          className={`hud-btn viewport-inspect-btn ${isInspect ? "accent exit" : ""}`}
          onClick={toggleInspectMode}
          aria-label={isInspect ? "Exit inspect mode and return to paper view" : "Inspect 3D view"}
          title={isInspect ? "Exit Inspect View (ESC)" : "Switch to Explore / Inspect View"}
        >
          <span className="viewport-inspect-dot" aria-hidden="true" />
          <span>{isInspect ? "Exit Inspect · ESC" : "Inspect View"}</span>
        </button>
      </div>

      {!hasTyped && !isInspect && <div className="hud-hint zen-chrome">{t("hint")}</div>}

      <div className="plaque-stack" aria-live="polite">
        {exploded && <div className="plaque warn">{t("plaque.assemble")}</div>}
        {atMargin && <div className="plaque">{t("plaque.margin")}</div>}
        {pageFull && <div className="plaque">{t("plaque.pageFull")}</div>}
        {state.plaque && <div className="plaque transient">{state.plaque}</div>}
        {state.plaqueKey && <div className="plaque transient">{t(state.plaqueKey)}</div>}
        {state.unicodeAdapter && <div className="plaque note">{t("plaque.unicode")}</div>}
        {state.autoReturn && <div className="plaque note">{t("plaque.autoreturn")}</div>}
      </div>

      {imePreview && (
        <div className="ime-preview" aria-hidden={true}>
          {imePreview}
        </div>
      )}

      {state.draftExists && core.manuscript.isEmpty && (
        <div className="confirm-card" role="dialog" aria-label="Restore local draft">
          <p>{t("confirm.draft")}</p>
          <div>
            <button className="hud-btn accent" onClick={resumeDraft}>
              {t("confirm.resume")}
            </button>
            <button
              className="hud-btn"
              onClick={() => {
                discardDraft();
                state.setDraftExists(false);
              }}
            >
              {t("confirm.discard")}
            </button>
          </div>
        </div>
      )}

      {state.clearConfirm && (
        <div className="confirm-card" role="alertdialog" aria-label="Confirm clearing the manuscript">
          <p>{t("confirm.clear")}</p>
          <div>
            <button
              className="hud-btn danger"
              onClick={() => {
                core.manuscript.clear();
                state.setClearConfirm(false);
                state.showPlaqueKey("plaque.cleared");
              }}
            >
              {t("confirm.confirm")}
            </button>
            <button className="hud-btn" onClick={() => state.setClearConfirm(false)}>
              {t("confirm.cancel")}
            </button>
          </div>
        </div>
      )}

      <PartInfo />
      <ExportDrawer />
      <VerifyDrawer />
      <CustomizeDrawer />
      <ControlDesk />
      <MainMenuModal />

      <footer className="hud-footer footer-meta zen-chrome">
        Platen System [Secure Mode]<br />
        Your writing never leaves this device.
      </footer>
      <div className="sr-only" aria-live="polite" aria-label="Manuscript text">
        {core.manuscript.getText().replace(/\f/g, "\n\n— new sheet —\n\n")}
      </div>
    </div>
  );
}
