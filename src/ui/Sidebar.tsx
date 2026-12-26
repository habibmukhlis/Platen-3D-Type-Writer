import { useEffect, useRef } from "react";
import { Download, ShieldCheck, Video, Smartphone } from "lucide-react";
import { useStore } from "../app/store";
import { getCore } from "../app/core";
import { promptInstallApp } from "../app/pwa";
import { getCanvasVideoRecorder } from "../recorder/CanvasVideoRecorder";

export function Sidebar() {
  const state = useStore();
  const core = getCore();
  const sidebarRef = useRef<HTMLElement>(null);
  const sidebarOpen = state.sidebarOpen;
  const setSidebarOpen = state.setSidebarOpen;

  // Close sidebar on click outside or ESC key
  useEffect(() => {
    if (!sidebarOpen) return;

    const handleOutsideClick = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest(".menu-trigger-btn")) return;
      if (sidebarRef.current && !sidebarRef.current.contains(target)) {
        setSidebarOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSidebarOpen(false);
      }
    };

    const timer = setTimeout(() => {
      window.addEventListener("mousedown", handleOutsideClick);
      window.addEventListener("touchstart", handleOutsideClick);
      window.addEventListener("keydown", handleKeyDown);
    }, 50);

    return () => {
      clearTimeout(timer);
      window.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("touchstart", handleOutsideClick);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [sidebarOpen, setSidebarOpen]);

  const handleNewManuscript = () => {
    state.setSidebarOpen(false);
    if (state.mainMenuOpen) {
      state.setMainMenuOpen(false);
    }
    if (!core.manuscript.isEmpty) {
      state.setClearConfirm(true);
    } else {
      state.setCameraMode("paper");
      state.showPlaque("FRESH MANUSCRIPT SHEET LOADED", 3000);
    }
  };

  const handleOpenLibrary = () => {
    state.setSidebarOpen(false);
    state.setMainMenuTab("library");
    state.setMainMenuOpen(true);
  };

  const handleOpenArchive = () => {
    state.setSidebarOpen(false);
    state.setMainMenuTab("editor");
    state.setMainMenuOpen(true);
  };

  const handleOpenSettings = () => {
    state.setSidebarOpen(false);
    state.setCustomizeOpen(true);
  };

  const handleOpenAbout = () => {
    state.setSidebarOpen(false);
    state.setMainMenuTab("about");
    state.setMainMenuOpen(true);
  };

  const isWritingActive = !state.mainMenuOpen && !state.customizeOpen && !state.exportOpen && !state.verifyOpen;
  const isLibraryActive = state.mainMenuOpen && state.mainMenuTab === "library";
  const isArchiveActive = state.mainMenuOpen && state.mainMenuTab === "editor";
  const isSettingsActive = state.customizeOpen || (state.mainMenuOpen && state.mainMenuTab === "options");
  const isAboutActive = state.mainMenuOpen && state.mainMenuTab === "about";

  return (
    <>
      {/* Backdrop overlay for smooth window click-to-close */}
      <div
        className={`sidebar-backdrop ${state.sidebarOpen ? "open" : ""}`}
        onClick={() => state.setSidebarOpen(false)}
        aria-hidden={!state.sidebarOpen}
      />

      <aside
        ref={sidebarRef}
        className={`sidebar sidebar-drawer ${state.sidebarOpen ? "open" : ""}`}
        aria-label="Platen Navigation Drawer"
        aria-hidden={!state.sidebarOpen}
      >
        <div className="top-meta">
          <div className="brand-section">
            <div className="brand-header-row">
              <h1 className="brand-logo">PLATEN</h1>
              <button
                className="drawer-close-btn"
                onClick={() => state.setSidebarOpen(false)}
                aria-label="Close menu drawer"
                title="Close drawer (ESC)"
              >
                ✕
              </button>
            </div>
            <span className="brand-version">Mechanical Interface v.01</span>
          </div>

          <nav className="main-nav" aria-label="Main Navigation">
            <div className="nav-group">
              <span className="nav-label">Writing</span>
              <button
                className={`nav-item ${isWritingActive ? "active" : ""}`}
                onClick={handleNewManuscript}
                title="Start or focus typewriter manuscript"
              >
                <span className="nav-icon">✎</span> New Manuscript
              </button>
              <button
                className={`nav-item ${isLibraryActive ? "active" : ""}`}
                onClick={handleOpenLibrary}
                title="Open manuscripts library and drafts"
              >
                <span className="nav-icon">🗄</span> Library Files
              </button>
              <button
                className={`nav-item ${isArchiveActive ? "active" : ""}`}
                onClick={handleOpenArchive}
                title="Open distraction-free document editor & archive"
              >
                <span className="nav-icon">⏳</span> Document Editor / Archive
              </button>
            </div>

            <div className="nav-group">
              <span className="nav-label">Tools &amp; Export</span>
              <button
                className={`nav-item ${state.exportOpen ? "active" : ""}`}
                onClick={() => {
                  state.setSidebarOpen(false);
                  state.setExportOpen(true);
                }}
                title="Export manuscript (PDF, DOCX, HTML, TXT, ZIP)"
              >
                <span className="nav-icon"><Download size={14} aria-hidden="true" /></span> Export
              </button>
              <button
                className={`nav-item ${state.verifyOpen ? "active" : ""}`}
                onClick={() => {
                  state.setSidebarOpen(false);
                  state.setVerifyOpen(true);
                }}
                title="Verify authorship seal and keystroke ledger"
              >
                <span className="nav-icon"><ShieldCheck size={14} aria-hidden="true" /></span> Verify
              </button>
              <button
                className={`nav-item ${state.recording ? "active" : ""}`}
                onClick={() => {
                  state.setSidebarOpen(false);
                  const recorder = getCanvasVideoRecorder();
                  if (state.recording) {
                    recorder.stop();
                    state.setRecording(false);
                  } else {
                    const canvas = document.querySelector("canvas");
                    if (canvas) {
                      recorder.start(canvas);
                      state.setRecording(true);
                    }
                  }
                }}
                title="Toggle proof-of-authorship video recording"
              >
                <span className="nav-icon"><Video size={14} aria-hidden="true" /></span> {state.recording ? "Stop REC" : "Record Proof"}
              </button>
              <button
                className="nav-item"
                onClick={() => {
                  state.setSidebarOpen(false);
                  void promptInstallApp();
                }}
                title="Install Platen as an offline app"
              >
                <span className="nav-icon"><Smartphone size={14} aria-hidden="true" /></span> Install App
              </button>
            </div>

            <div className="nav-group">
              <span className="nav-label">System</span>
              <button
                className={`nav-item ${isSettingsActive ? "active" : ""}`}
                onClick={handleOpenSettings}
                title="Customize finishes, audio, and lighting"
              >
                <span className="nav-icon">⚙</span> Settings & Chassis
              </button>
              <button
                className={`nav-item ${isAboutActive ? "active" : ""}`}
                onClick={handleOpenAbout}
                title="About Platen and Sovereign Typing Manifesto"
              >
                <span className="nav-icon">ⓘ</span> About & Manifesto
              </button>
            </div>
          </nav>
        </div>

        <div className="sidebar-footer">
          Platen System [Secure Mode]<br />
          Writing resides locally.
        </div>
      </aside>
    </>
  );
}
