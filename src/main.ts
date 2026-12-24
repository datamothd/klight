import "./styles.css";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open } from "@tauri-apps/plugin-dialog";

interface Track {
  path: string;
  title: string;
  subtitle: string;
  artist?: string | null;
  album?: string | null;
}

interface LyricsLine {
  time: number;
  text: string;
}

interface LyricsData {
  synced: LyricsLine[] | null;
  plain: string | null;
  instrumental: boolean;
}

type VisualizerStyle = "behind" | "card";
type LyricsStyle = "carousel" | "card";

interface Settings {
  gaplessPlayback: boolean;
  pauseWhenHidden: boolean;
  visualizerStyle: VisualizerStyle;
  dynamicAccent: boolean;
  lyricsEnabled: boolean;
  lyricsStyle: LyricsStyle;
}

type RepeatMode = "off" | "all" | "one";
type QueueTab = "queue" | "recent";
type PageId = "home" | "settings";

const AUDIO_EXTENSIONS = ["mp3", "wav", "flac", "ogg", "m4a", "aac", "opus", "webm"];
const SETTINGS_KEY = "klight_settings";

const svgIcon = (body: string, size = 13, stroke = 1.8, fill = "none", roundJoin = true): string =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill}"${stroke ? ` stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round"${roundJoin ? ` stroke-linejoin="round"` : ""}` : ""}>${body}</svg>`;

const NOTE_ICON = `<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>`;
const ICONS = {
  home: svgIcon(`<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5"/>`, 17),
  settings: svgIcon(`<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>`, 17),
  play: svgIcon(`<path d="M6.5 4.2v15.6L19.8 12z"/>`, 32, 0, "currentColor"),
  pause: svgIcon(`<rect x="5" y="4" width="4.8" height="16" rx="1.2"/><rect x="14.2" y="4" width="4.8" height="16" rx="1.2"/>`, 32, 0, "currentColor"),
  prev: svgIcon(`<path d="M6 6h2v12H6zm3.5 6 8.5 6V6z"/>`, 22, 0, "currentColor"),
  next: svgIcon(`<path d="M16 6h2v12h-2zm-1.5 6L6 18V6z"/>`, 22, 0, "currentColor"),
  shuffle: svgIcon(`<path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="m15 15 6 6"/><path d="M4 4l5 5"/>`, 19),
  repeat: svgIcon(`<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>`, 19),
  file: svgIcon(NOTE_ICON),
  importIcon: svgIcon(`<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>`),
  wave: svgIcon(`<path d="M3 10v4"/><path d="M7.5 6v12"/><path d="M12 3v18"/><path d="M16.5 7v10"/><path d="M21 10v4"/>`, 13, 1.8, "none", false),
  lyrics: svgIcon(`<path d="M4 6h16"/><path d="M4 12h12"/><path d="M4 18h8"/>`),
  queue: svgIcon(`<path d="M3 6h14"/><path d="M3 12h14"/><path d="M3 18h10"/><path d="M19 16v6"/><path d="M16 19h6"/>`),
  playNext: svgIcon(`<path d="M4 4v10l8-5z"/><path d="M3 19h18"/><path d="M15 6h6"/><path d="M15 11h6"/>`),
  addQueue: svgIcon(`<path d="M3 6h12"/><path d="M3 12h12"/><path d="M3 18h8"/><path d="M18 9v8"/><path d="M14 13h8"/>`),
  artPlaceholder: svgIcon(NOTE_ICON, 48, 1.2),
  chevron: svgIcon(`<path d="m6 9 6 6 6-6"/>`),
  close: svgIcon(`<path d="M18 6 6 18"/><path d="m6 6 12 12"/>`, 13, 1.8, "none", false),
  plus: svgIcon(`<path d="M12 5v14"/><path d="M5 12h14"/>`, 16),
  winMin: `<svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M1 6h10"/></svg>`,
  winClose: `<svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"><path d="M2 2l8 8"/><path d="M10 2l-8 8"/></svg>`,
  empty: svgIcon(NOTE_ICON, 34, 1.3),
};

const DEFAULT_SETTINGS: Settings = {
  gaplessPlayback: true,
  pauseWhenHidden: true,
  visualizerStyle: "behind",
  dynamicAccent: false,
  lyricsEnabled: true,
  lyricsStyle: "carousel",
};

function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<Settings>;
    return {
      gaplessPlayback: parsed.gaplessPlayback !== false,
      pauseWhenHidden: parsed.pauseWhenHidden !== false,
      visualizerStyle: parsed.visualizerStyle === "card" ? "card" : "behind",
      dynamicAccent: parsed.dynamicAccent === true,
      lyricsEnabled: parsed.lyricsEnabled !== false,
      lyricsStyle: parsed.lyricsStyle === "card" ? "card" : "carousel",
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

const settings: Settings = loadSettings();

function saveSettings(): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {}
}

function settingRow(title: string, desc: string, control: string, id = ""): string {
  return `<div class="setting-row"${id ? ` id="${id}"` : ""}>
    <div class="setting-info">
      <div class="setting-title">${title}</div>
      <div class="setting-desc">${desc}</div>
    </div>
    ${control}
  </div>`;
}

function toggleSetting(id: string, title: string, desc: string): string {
  return settingRow(title, desc, `<button class="toggle" id="${id}" role="switch" aria-label="${title}">
    <span class="toggle-knob"></span>
  </button>`);
}

function dropdownSetting(id: string, title: string, desc: string, options: Record<string, string>, rowId = ""): string {
  return settingRow(title, desc, `<div class="dropdown" id="${id}Dropdown">
    <button class="dropdown-trigger" id="${id}Trigger" aria-haspopup="listbox" aria-expanded="false">
      <span id="${id}Label"></span>
      ${ICONS.chevron}
    </button>
    <div class="dropdown-menu" id="${id}Menu" role="listbox">
      ${Object.entries(options).map(([value, label]) => `<button class="dropdown-option" role="option" data-value="${value}">${label}</button>`).join("")}
    </div>
  </div>`, rowId);
}

const app = document.querySelector<HTMLDivElement>("#app")!;

app.innerHTML = `
  <div class="shell" id="shell">
    <header class="titlebar" data-tauri-drag-region>
      <div class="titlebar-left" data-tauri-drag-region>
        <div class="brand" data-tauri-drag-region>klight</div>
        <span class="titlebar-divider" aria-hidden="true"></span>
        <nav class="titlebar-nav" aria-label="navigation">
          <span class="nav-pill" id="navPill" aria-hidden="true"></span>
          <button class="nav-btn active" id="navHomeBtn" title="home" aria-label="home">${ICONS.home}</button>
          <button class="nav-btn" id="navSettingsBtn" title="settings" aria-label="settings">${ICONS.settings}</button>
        </nav>
      </div>
      <div class="window-controls">
        <button class="win-btn" id="winMinBtn" title="minimize" aria-label="minimize">${ICONS.winMin}</button>
        <button class="win-btn close" id="winCloseBtn" title="close" aria-label="close">${ICONS.winClose}</button>
      </div>
    </header>

    <div class="workspace" id="workspace">
      <div class="pages">
        <main class="page stage" id="homePage">
          <div class="stage-header">
            <div class="header-actions">
              <button class="pill-btn" id="importBtn" title="import track">${ICONS.importIcon}<span>import</span></button>
              <button class="pill-btn" id="toggleVisualBtn" title="toggle visualizer">${ICONS.wave}<span>wave</span></button>
              <button class="pill-btn" id="toggleLyricsBtn" title="toggle lyrics">${ICONS.lyrics}<span>lyrics</span></button>
              <button class="pill-btn" id="toggleQueueBtn" title="toggle queue">${ICONS.queue}<span>queue</span></button>
            </div>
          </div>

          <div class="visual-card" id="visualCard">
            <div class="visualizer-stage">
              <div class="visualizer-dom" id="visualizerDom"></div>
            </div>
            <div class="visual-frame">
              <div class="art-stage" id="artStage">
                <img class="art-img" id="artImg" alt="album art" hidden />
                <div class="art-placeholder" id="artPlaceholder">${ICONS.artPlaceholder}</div>
              </div>
              <div class="lyrics-stage" id="lyricsStage">
                <div class="lyrics-scroll" id="lyricsScroll"></div>
              </div>
            </div>
            <div class="volume-hud" id="volumeHud" aria-hidden="true">
              <div class="volume-hud-fill" id="volumeHudFill"></div>
            </div>
          </div>

          <section class="player-footer">
            <div class="track-meta" id="trackMeta">
              <div class="track-title marquee" id="trackTitleWrap">
                <span class="marquee-inner" id="trackTitle">no track selected</span>
              </div>
              <div class="track-subtitle marquee" id="trackSubtitleWrap">
                <span class="marquee-inner" id="trackSubtitle">import a track or drop audio here</span>
              </div>
            </div>

            <div class="seek-wrap">
              <div class="slider-slot">
                <input class="slider" id="seekSlider" type="range" min="0" max="1000" value="0" aria-label="seek" />
              </div>
              <div class="time-row">
                <span id="currentTime">0:00</span>
                <span id="durationTime">0:00</span>
              </div>
            </div>

            <div class="controls">
              <div class="transport-group">
                <button class="icon-btn" id="shuffleBtn" title="shuffle (s)" aria-label="shuffle">${ICONS.shuffle}</button>
                <button class="icon-btn" id="prevBtn" title="previous (p)" aria-label="previous">${ICONS.prev}</button>
                <button class="play-btn" id="playBtn" title="play/pause (space)" aria-label="play">${ICONS.play}</button>
                <button class="icon-btn" id="nextBtn" title="next (n)" aria-label="next">${ICONS.next}</button>
                <button class="icon-btn" id="repeatBtn" title="repeat (r)" aria-label="repeat">
                  ${ICONS.repeat}
                  <span class="badge-one" id="repeatBadge" hidden>1</span>
                </button>
              </div>
            </div>
          </section>
        </main>

        <section class="page settings-page" id="settingsPage" hidden>
          <div class="settings-heading">playback</div>

          ${toggleSetting("toggleGaplessBtn", "gapless playback", "preload the next track for seamless transitions")}

          <div class="settings-heading">appearance</div>

          ${toggleSetting("toggleDynamicAccentBtn", "adaptive accent color", "tint primary elements using the dominant color from album art")}
          ${dropdownSetting("visStyle", "visualizer style", "choose how the audio visualizer is displayed", { behind: "behind art", card: "full card" })}
          ${toggleSetting("togglePauseHiddenBtn", "pause animations when hidden", "pause visual updates when window is not shown on screen")}

          <div class="settings-heading">lyrics</div>

          ${toggleSetting("toggleLyricsEnabledBtn", "lyrics", "fetch and display lyrics from lrclib")}
          ${dropdownSetting("lyricsStyle", "lyrics style", "choose how synced lyrics are displayed", { carousel: "carousel", card: "combined pill" }, "lyricsStyleRow")}
        </section>
      </div>

      <div class="queue-backdrop" id="queueBackdrop"></div>

      <aside class="queue-panel">
        <div class="queue-header">
          <div class="queue-tabs">
            <button class="queue-tab active" id="tabQueueBtn">
              <span>queue</span>
              <span class="queue-count" id="queueCount">0</span>
            </button>
            <button class="queue-tab" id="tabRecentBtn">
              <span>recent</span>
              <span class="queue-count" id="recentCount">0</span>
            </button>
          </div>
          <div class="queue-header-actions">
            <div class="queue-files-wrap" id="queueFilesWrap">
              <button class="queue-files-btn" id="queueFilesBtn" title="add files or folder">${ICONS.file}<span>files</span></button>
              <div class="queue-files-menu" id="queueFilesMenu">
                <div class="queue-menu-label">play next</div>
                <button class="queue-menu-item" id="menuNextFilesBtn">${ICONS.playNext}<span>add files</span></button>
                <button class="queue-menu-item" id="menuNextFolderBtn">${ICONS.playNext}<span>add folder</span></button>
                <div class="queue-menu-divider"></div>
                <div class="queue-menu-label">add to queue</div>
                <button class="queue-menu-item" id="menuAddFilesBtn">${ICONS.addQueue}<span>add files</span></button>
                <button class="queue-menu-item" id="menuAddFolderBtn">${ICONS.addQueue}<span>add folder</span></button>
              </div>
            </div>
            <button class="text-btn" id="clearBtn" disabled>clear</button>
            <button class="queue-close-btn" id="closeQueueBtn" title="close queue" aria-label="close queue">${ICONS.close}</button>
          </div>
        </div>
        <div class="queue-list" id="queueList"></div>
        <div class="queue-drop-pill" id="queueDropPill">${ICONS.plus}<span>add to queue</span></div>
      </aside>
    </div>

    <div class="drop-overlay" id="dropOverlay">
      <div class="drop-zone" id="dropZoneNext">
        ${ICONS.plus}
        <span>add file to play next</span>
      </div>
      <div class="drop-zone" id="dropZoneQueue">
        ${ICONS.plus}
        <span>add file to queue</span>
      </div>
    </div>
  </div>
`;

const appWindow = getCurrentWindow();

const shell = document.getElementById("shell") as HTMLDivElement;
const workspace = document.getElementById("workspace") as HTMLDivElement;
const navPill = document.getElementById("navPill") as HTMLSpanElement;
const navHomeBtn = document.getElementById("navHomeBtn") as HTMLButtonElement;
const navSettingsBtn = document.getElementById("navSettingsBtn") as HTMLButtonElement;
const homePage = document.getElementById("homePage") as HTMLElement;
const settingsPage = document.getElementById("settingsPage") as HTMLElement;
const toggleGaplessBtn = document.getElementById("toggleGaplessBtn") as HTMLButtonElement;
const togglePauseHiddenBtn = document.getElementById("togglePauseHiddenBtn") as HTMLButtonElement;
const toggleDynamicAccentBtn = document.getElementById("toggleDynamicAccentBtn") as HTMLButtonElement;
const visStyleDropdown = document.getElementById("visStyleDropdown") as HTMLDivElement;
const visStyleTrigger = document.getElementById("visStyleTrigger") as HTMLButtonElement;
const visStyleLabel = document.getElementById("visStyleLabel") as HTMLSpanElement;
const visStyleOptions = Array.from(visStyleDropdown.querySelectorAll<HTMLButtonElement>(".dropdown-option"));
const toggleLyricsEnabledBtn = document.getElementById("toggleLyricsEnabledBtn") as HTMLButtonElement;
const lyricsStyleRow = document.getElementById("lyricsStyleRow") as HTMLDivElement;
const lyricsStyleDropdown = document.getElementById("lyricsStyleDropdown") as HTMLDivElement;
const lyricsStyleTrigger = document.getElementById("lyricsStyleTrigger") as HTMLButtonElement;
const lyricsStyleLabel = document.getElementById("lyricsStyleLabel") as HTMLSpanElement;
const lyricsStyleOptions = Array.from(lyricsStyleDropdown.querySelectorAll<HTMLButtonElement>(".dropdown-option"));
const winMinBtn = document.getElementById("winMinBtn") as HTMLButtonElement;
const winCloseBtn = document.getElementById("winCloseBtn") as HTMLButtonElement;
const importBtn = document.getElementById("importBtn") as HTMLButtonElement;
const toggleVisualBtn = document.getElementById("toggleVisualBtn") as HTMLButtonElement;
const toggleLyricsBtn = document.getElementById("toggleLyricsBtn") as HTMLButtonElement;
const toggleQueueBtn = document.getElementById("toggleQueueBtn") as HTMLButtonElement;
const closeQueueBtn = document.getElementById("closeQueueBtn") as HTMLButtonElement;
const queueBackdrop = document.getElementById("queueBackdrop") as HTMLDivElement;
const tabQueueBtn = document.getElementById("tabQueueBtn") as HTMLButtonElement;
const tabRecentBtn = document.getElementById("tabRecentBtn") as HTMLButtonElement;
const queueFilesWrap = document.getElementById("queueFilesWrap") as HTMLDivElement;
const queueFilesBtn = document.getElementById("queueFilesBtn") as HTMLButtonElement;
const queueFilesMenu = document.getElementById("queueFilesMenu") as HTMLDivElement;
const menuNextFilesBtn = document.getElementById("menuNextFilesBtn") as HTMLButtonElement;
const menuNextFolderBtn = document.getElementById("menuNextFolderBtn") as HTMLButtonElement;
const menuAddFilesBtn = document.getElementById("menuAddFilesBtn") as HTMLButtonElement;
const menuAddFolderBtn = document.getElementById("menuAddFolderBtn") as HTMLButtonElement;
const visualCard = document.getElementById("visualCard") as HTMLDivElement;
const artStage = document.getElementById("artStage") as HTMLDivElement;
const artImg = document.getElementById("artImg") as HTMLImageElement;
const artPlaceholder = document.getElementById("artPlaceholder") as HTMLDivElement;
const lyricsStage = document.getElementById("lyricsStage") as HTMLDivElement;
const lyricsScroll = document.getElementById("lyricsScroll") as HTMLDivElement;
const visualizerDom = document.getElementById("visualizerDom") as HTMLDivElement;
const volumeHud = document.getElementById("volumeHud") as HTMLDivElement;
const volumeHudFill = document.getElementById("volumeHudFill") as HTMLDivElement;
const seekSlider = document.getElementById("seekSlider") as HTMLInputElement;
const trackMeta = document.getElementById("trackMeta") as HTMLDivElement;
const trackTitleWrap = document.getElementById("trackTitleWrap") as HTMLDivElement;
const trackTitle = document.getElementById("trackTitle") as HTMLSpanElement;
const trackSubtitleWrap = document.getElementById("trackSubtitleWrap") as HTMLDivElement;
const trackSubtitle = document.getElementById("trackSubtitle") as HTMLSpanElement;
const currentTimeEl = document.getElementById("currentTime") as HTMLSpanElement;
const durationTimeEl = document.getElementById("durationTime") as HTMLSpanElement;
const shuffleBtn = document.getElementById("shuffleBtn") as HTMLButtonElement;
const prevBtn = document.getElementById("prevBtn") as HTMLButtonElement;
const playBtn = document.getElementById("playBtn") as HTMLButtonElement;
const nextBtn = document.getElementById("nextBtn") as HTMLButtonElement;
const repeatBtn = document.getElementById("repeatBtn") as HTMLButtonElement;
const repeatBadge = document.getElementById("repeatBadge") as HTMLSpanElement;
const queueCount = document.getElementById("queueCount") as HTMLSpanElement;
const recentCount = document.getElementById("recentCount") as HTMLSpanElement;
const queuePanel = workspace.querySelector(".queue-panel") as HTMLElement;
const queueList = document.getElementById("queueList") as HTMLDivElement;
const queueDropPill = document.getElementById("queueDropPill") as HTMLDivElement;
const clearBtn = document.getElementById("clearBtn") as HTMLButtonElement;
const dropOverlay = document.getElementById("dropOverlay") as HTMLDivElement;
const dropZoneNext = document.getElementById("dropZoneNext") as HTMLDivElement;
const dropZoneQueue = document.getElementById("dropZoneQueue") as HTMLDivElement;

let activeAudio = new Audio();
let standbyAudio = new Audio();
activeAudio.crossOrigin = "anonymous";
activeAudio.preload = "metadata";
standbyAudio.crossOrigin = "anonymous";
standbyAudio.preload = "auto";
let preloadedPath: string | null = null;
let gaplessSwapping = false;

let tracks: Track[] = [];
let recentTracks: Track[] = [];
let activeQueueTab: QueueTab = "queue";
let currentIndex = -1;
let isPlaying = false;
let isShuffle = false;
let repeatMode: RepeatMode = "off";
let volume = 0.8;
let isMuted = false;
let isQueueOpen = false;
let isFilesMenuOpen = false;
let isVisStyleMenuOpen = false;
let isLyricsStyleMenuOpen = false;
let lastRenderedPaths = new Set<string>();
let showVisualizer = settings.visualizerStyle === "behind";
let showLyrics = false;
let lyricsBeforeCardWave = false;
let lyricsRequestId = 0;
let activeLyricIndex = -1;
let currentSyncedLines: LyricsLine[] = [];
const lyricsCache = new Map<string, LyricsData | null>();
let visualizerActive = showVisualizer;
let visualizerHideTimer = 0;
let artRequestId = 0;
let currentArtData: string | null = null;
let artSwapTimer = 0;
let accentRgb = "255, 255, 255";
const accentCache = new Map<string, [number, number, number] | null>();

let seekDragging = false;
let seekProgress = 0;
let volumeHudTimer = 0;
let animFrameId: number | null = null;
let isDocHidden = document.hidden;

let audioCtx: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let freqData: Uint8Array<ArrayBuffer> | null = null;
const BAR_COUNT = 56;
const EXTRA_RIGHT_BARS = 8;
const TOTAL_BARS = BAR_COUNT + EXTRA_RIGHT_BARS;
const barHeights = new Float32Array(TOTAL_BARS);
const domBars: HTMLSpanElement[] = [];
let idlePhase = 0;

const visLeftWrap = document.createElement("div");
visLeftWrap.className = "vis-half vis-half-left";
const visRightWrap = document.createElement("div");
visRightWrap.className = "vis-half vis-half-right";
visualizerDom.append(visLeftWrap, visRightWrap);

for (let i = 0; i < TOTAL_BARS; i++) {
  const bar = document.createElement("span");
  bar.className = "vis-bar";
  if (i >= BAR_COUNT) bar.classList.add("vis-extra");
  (i < BAR_COUNT / 2 ? visLeftWrap : visRightWrap).append(bar);
  domBars.push(bar);
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function updateSliderFill(el: HTMLInputElement, pct: number): void {
  const clamped = Math.max(0, Math.min(100, pct));
  el.style.setProperty("--progress", `${clamped}%`);
}

function applyVolume(): void {
  const effective = isMuted ? 0 : volume;
  activeAudio.volume = effective;
  standbyAudio.volume = effective;
  volumeHudFill.style.setProperty("--vol", `${Math.round(effective * 100)}%`);
}

function showVolumeHud(): void {
  volumeHud.classList.add("visible");
  if (volumeHudTimer) {
    window.clearTimeout(volumeHudTimer);
  }
  volumeHudTimer = window.setTimeout(() => {
    volumeHud.classList.remove("visible");
    volumeHudTimer = 0;
  }, 1100);
}

function setToggleUI(btn: HTMLButtonElement, on: boolean): void {
  btn.classList.toggle("on", on);
  btn.setAttribute("aria-checked", String(on));
}

function updateDropdownSelection(options: HTMLButtonElement[], label: HTMLElement, value: string): void {
  options.forEach((opt) => {
    const selected = opt.dataset.value === value;
    opt.classList.toggle("selected", selected);
    opt.setAttribute("aria-selected", String(selected));
    if (selected) label.textContent = opt.textContent;
  });
}

function updateSettingsUI(): void {
  setToggleUI(toggleGaplessBtn, settings.gaplessPlayback);
  setToggleUI(togglePauseHiddenBtn, settings.pauseWhenHidden);
  setToggleUI(toggleDynamicAccentBtn, settings.dynamicAccent);
  setToggleUI(toggleLyricsEnabledBtn, settings.lyricsEnabled);
  updateDropdownSelection(visStyleOptions, visStyleLabel, settings.visualizerStyle);
  toggleLyricsBtn.hidden = !settings.lyricsEnabled;
  lyricsStyleRow.hidden = !settings.lyricsEnabled;
  updateDropdownSelection(lyricsStyleOptions, lyricsStyleLabel, settings.lyricsStyle);
}

function positionDropdown(dropdown: HTMLElement): void {
  const menu = dropdown.querySelector<HTMLElement>(".dropdown-menu");
  if (!menu) return;
  const rect = dropdown.getBoundingClientRect();
  const needed = menu.offsetHeight + 16;
  const spaceBelow = window.innerHeight - rect.bottom;
  const spaceAbove = rect.top;
  dropdown.classList.toggle("drop-up", spaceBelow < needed && spaceAbove > spaceBelow);
}

function setDropdownOpen(dropdown: HTMLElement, trigger: HTMLButtonElement, openState: boolean): void {
  if (openState) positionDropdown(dropdown);
  dropdown.classList.toggle("open", openState);
  trigger.setAttribute("aria-expanded", String(openState));
}

function setVisStyleMenuOpen(openState: boolean): void {
  isVisStyleMenuOpen = openState;
  setDropdownOpen(visStyleDropdown, visStyleTrigger, openState);
}

function setLyricsStyleMenuOpen(openState: boolean): void {
  isLyricsStyleMenuOpen = openState;
  setDropdownOpen(lyricsStyleDropdown, lyricsStyleTrigger, openState);
}

function isCarouselActive(): boolean {
  return (
    settings.lyricsEnabled &&
    showLyrics &&
    settings.lyricsStyle === "carousel" &&
    currentSyncedLines.length > 0
  );
}

let dragTargetMode: "next" | "queue" = "queue";
let queueDropIndex: number | null = null;
let dragAutoScrollDir: -1 | 0 | 1 = 0;
let dragAutoScrollRaf: number | null = null;
const queueDropIndicator = document.createElement("div");
queueDropIndicator.className = "queue-drop-indicator";
queueDropIndicator.hidden = true;

function isCarouselWaveActive(): boolean {
  return isCarouselActive() && settings.visualizerStyle === "behind";
}

function updateVisualizerLoop(): void {
  window.clearTimeout(visualizerHideTimer);
  if (showVisualizer) {
    visualizerActive = true;
    ensureAnimLoop();
  } else {
    visualizerHideTimer = window.setTimeout(() => {
      visualizerActive = false;
    }, 360);
  }
}

function syncLyricsUI(): void {
  const hasCarousel =
    settings.lyricsEnabled &&
    settings.lyricsStyle === "carousel" &&
    currentSyncedLines.length > 0;
  const carousel = showLyrics && hasCarousel;
  if (carousel) lyricsScroll.scrollTop = 0;
  visualCard.classList.toggle("show-lyrics", showLyrics);
  visualCard.classList.toggle("lyrics-carousel", hasCarousel);
  visualCard.classList.toggle("lyrics-card", showLyrics && !carousel);
  toggleLyricsBtn.classList.toggle("active", showLyrics);
  updateVisualizerLoop();
}

function syncVisualizerUI(): void {
  visualCard.classList.toggle("show-visualizer", showVisualizer);
  visualCard.classList.toggle("style-behind", settings.visualizerStyle === "behind");
  toggleVisualBtn.classList.toggle("active", showVisualizer);
  syncLyricsUI();
}

function parseLrc(lrc: string): LyricsLine[] {
  const lines: LyricsLine[] = [];
  const tagRe = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;
  for (const rawLine of lrc.split(/\r?\n/)) {
    tagRe.lastIndex = 0;
    const matches = Array.from(rawLine.matchAll(tagRe));
    if (matches.length === 0) continue;
    const text = rawLine.replace(tagRe, "").trim();
    for (const m of matches) {
      const mins = Number(m[1]);
      const secs = Number(m[2]);
      const frac = m[3] ? Number(m[3]) / Math.pow(10, m[3].length) : 0;
      lines.push({ time: mins * 60 + secs + frac, text });
    }
  }
  lines.sort((a, b) => a.time - b.time);
  return lines;
}

async function fetchLyrics(track: Track): Promise<LyricsData | null> {
  if (lyricsCache.has(track.path)) return lyricsCache.get(track.path)!;
  const toData = (item: { syncedLyrics?: string | null; plainLyrics?: string | null; instrumental?: boolean }): LyricsData | null => {
    const synced = item.syncedLyrics ? parseLrc(item.syncedLyrics) : null;
    const plain = item.plainLyrics?.trim() || null;
    const instrumental = item.instrumental === true;
    if (instrumental || (synced && synced.length > 0) || plain) {
      return { synced: synced && synced.length > 0 ? synced : null, plain, instrumental };
    }
    return null;
  };
  let result: LyricsData | null = null;
  try {
    if (track.artist) {
      const params = new URLSearchParams({ track_name: track.title, artist_name: track.artist });
      if (track.album) params.set("album_name", track.album);
      if (Number.isFinite(activeAudio.duration) && activeAudio.duration > 0) {
        params.set("duration", String(Math.round(activeAudio.duration)));
      }
      const res = await fetch(`https://lrclib.net/api/get?${params.toString()}`);
      if (res.ok) {
        result = toData(await res.json());
      }
    }
    if (!result) {
      const params = new URLSearchParams({ track_name: track.title });
      if (track.artist) params.set("artist_name", track.artist);
      const res = await fetch(`https://lrclib.net/api/search?${params.toString()}`);
      if (res.ok) {
        const items = (await res.json()) as { syncedLyrics?: string | null; plainLyrics?: string | null; instrumental?: boolean }[];
        if (Array.isArray(items)) {
          for (const item of items) {
            const candidate = toData(item);
            if (candidate) {
              result = candidate;
              if (candidate.synced) break;
            }
          }
        }
      }
    }
  } catch {
    return null;
  }
  lyricsCache.set(track.path, result);
  return result;
}

function renderLyricsStatus(text: string): void {
  activeLyricIndex = -1;
  currentSyncedLines = [];
  const el = document.createElement("div");
  el.className = "lyrics-status";
  el.textContent = text;
  lyricsScroll.replaceChildren(el);
}

function updateCarouselOffsets(centerIdx: number): void {
  const children = lyricsScroll.children;
  for (let i = 0; i < children.length; i++) {
    const el = children[i] as HTMLElement;
    const diff = i - centerIdx;
    el.dataset.offset = diff < -2 ? "above" : diff > 2 ? "below" : String(diff);
    el.classList.toggle("active", diff === 0);
  }
  const gap = 14;
  const h = (idx: number): number => {
    const el = children[idx] as HTMLElement | undefined;
    return el?.offsetHeight || 28;
  };
  const h0 = h(centerIdx);
  const hm1 = h(centerIdx - 1);
  const hm2 = h(centerIdx - 2);
  const hp1 = h(centerIdx + 1);
  const hp2 = h(centerIdx + 2);
  const ym1 = -(h0 / 2 + hm1 / 2 + gap);
  const ym2 = ym1 - (hm1 / 2 + hm2 / 2 + gap);
  const yp1 = h0 / 2 + hp1 / 2 + gap;
  const yp2 = yp1 + (hp1 / 2 + hp2 / 2 + gap);
  const offsets: Record<number, number> = {
    [-2]: ym2,
    [-1]: ym1,
    [0]: 0,
    [1]: yp1,
    [2]: yp2,
  };
  for (let i = 0; i < children.length; i++) {
    const el = children[i] as HTMLElement;
    const diff = i - centerIdx;
    const y = diff < -2 ? ym2 - 36 : diff > 2 ? yp2 + 36 : offsets[diff];
    el.style.setProperty("--carousel-y", `${Math.round(y)}px`);
  }
}

function updateActiveLyricProgress(time: number): void {
  if (!settings.lyricsEnabled || !showLyrics || activeLyricIndex < 0 || currentSyncedLines.length === 0) return;
  const start = currentSyncedLines[activeLyricIndex].time;
  const end =
    activeLyricIndex + 1 < currentSyncedLines.length
      ? currentSyncedLines[activeLyricIndex + 1].time
      : Number.isFinite(activeAudio.duration)
        ? activeAudio.duration
        : start + 4;
  const span = end - start;
  const dur = Math.max(0.3, span - Math.min(0.75, span * 0.3));
  const pct = span > 0 ? Math.max(0, Math.min(1, (time - start) / dur)) : 1;
  (lyricsScroll.children[activeLyricIndex] as HTMLElement | undefined)?.style.setProperty(
    "--line-progress",
    pct.toFixed(3)
  );
}

function syncActiveLyric(time: number, instant = false): void {
  if (!settings.lyricsEnabled || !showLyrics || currentSyncedLines.length === 0) return;
  let nextIdx = -1;
  for (let i = 0; i < currentSyncedLines.length; i++) {
    if (currentSyncedLines[i].time <= time + 0.15) {
      nextIdx = i;
    } else {
      break;
    }
  }
  if (nextIdx === activeLyricIndex) {
    updateActiveLyricProgress(time);
    return;
  }
  const carousel = isCarouselActive();
  if (carousel) {
    activeLyricIndex = nextIdx;
    updateCarouselOffsets(nextIdx < 0 ? 0 : nextIdx);
    updateActiveLyricProgress(time);
    return;
  }
  const children = lyricsScroll.children;
  if (activeLyricIndex >= 0 && children[activeLyricIndex]) {
    children[activeLyricIndex].classList.remove("active");
  }
  activeLyricIndex = nextIdx;
  if (nextIdx >= 0 && children[nextIdx]) {
    const el = children[nextIdx] as HTMLElement;
    el.classList.add("active");
    lyricsScroll.scrollTo({
      top: Math.max(0, el.offsetTop - lyricsScroll.clientHeight / 2 + el.clientHeight / 2),
      behavior: instant ? "auto" : "smooth",
    });
  }
  updateActiveLyricProgress(time);
}

function renderLyrics(data: LyricsData | null): void {
  activeLyricIndex = -1;
  currentSyncedLines = [];
  if (!data) {
    renderLyricsStatus("no lyrics found");
    syncLyricsUI();
    return;
  }
  if (data.instrumental) {
    renderLyricsStatus("instrumental");
    syncLyricsUI();
    return;
  }
  const fragment = document.createDocumentFragment();
  if (data.synced && data.synced.length > 0) {
    currentSyncedLines = data.synced;
    data.synced.forEach((line) => {
      const btn = document.createElement("button");
      btn.className = "lyric-line synced";
      btn.textContent = line.text || "···";
      btn.addEventListener("click", () => {
        if (!Number.isFinite(activeAudio.duration) || activeAudio.duration <= 0) return;
        activeAudio.currentTime = Math.min(activeAudio.duration, Math.max(0, line.time));
        seekProgress = activeAudio.currentTime / activeAudio.duration;
        updateSeekUI();
        currentTimeEl.textContent = formatTime(activeAudio.currentTime);
        syncActiveLyric(activeAudio.currentTime, true);
      });
      fragment.append(btn);
    });
    lyricsScroll.replaceChildren(fragment);
    syncLyricsUI();
    if (isCarouselActive()) {
      updateCarouselOffsets(0);
    }
    syncActiveLyric(activeAudio.currentTime, true);
    return;
  }
  if (data.plain) {
    for (const line of data.plain.split(/\r?\n/)) {
      const div = document.createElement("div");
      div.className = "lyric-line plain";
      div.textContent = line || "\u00a0";
      fragment.append(div);
    }
    lyricsScroll.replaceChildren(fragment);
    syncLyricsUI();
    return;
  }
  renderLyricsStatus("no lyrics found");
  syncLyricsUI();
}

function loadLyricsForCurrent(): void {
  if (!settings.lyricsEnabled || !showLyrics) return;
  if (currentIndex < 0 || currentIndex >= tracks.length) {
    renderLyricsStatus("no track selected");
    syncLyricsUI();
    return;
  }
  const track = tracks[currentIndex];
  const reqId = ++lyricsRequestId;
  if (!lyricsCache.has(track.path)) {
    renderLyricsStatus("loading lyrics...");
    syncLyricsUI();
  }
  fetchLyrics(track).then((data) => {
    if (reqId !== lyricsRequestId || !showLyrics || !settings.lyricsEnabled) return;
    renderLyrics(data);
  });
}

function isAnimationPaused(): boolean {
  return settings.pauseWhenHidden && isDocHidden;
}

function syncAnimationPause(): void {
  const paused = isAnimationPaused();
  shell.classList.toggle("animations-paused", paused);
  if (paused) {
    if (animFrameId !== null) {
      cancelAnimationFrame(animFrameId);
      animFrameId = null;
    }
  } else {
    ensureAnimLoop();
  }
}

function setPage(page: PageId): void {
  const isHome = page === "home";
  homePage.hidden = !isHome;
  settingsPage.hidden = isHome;
  navHomeBtn.classList.toggle("active", isHome);
  navSettingsBtn.classList.toggle("active", !isHome);
  navPill.style.transform = isHome ? "translateX(0px)" : "translateX(30px)";
  if (!isHome && isQueueOpen) {
    setQueueOpen(false);
  }
  if (isHome) {
    window.setTimeout(refreshMarquees, 20);
    requestAnimationFrame(() => {
      if (isCarouselActive()) {
        updateCarouselOffsets(activeLyricIndex < 0 ? 0 : activeLyricIndex);
      }
    });
  } else {
    requestAnimationFrame(() => {
      positionDropdown(visStyleDropdown);
      positionDropdown(lyricsStyleDropdown);
    });
  }
}

function updateMarquee(container: HTMLElement, inner: HTMLElement): void {
  container.classList.remove("is-scrolling");
  container.style.removeProperty("--marquee-distance");
  container.style.removeProperty("--marquee-duration");
  void inner.offsetWidth;
  const overflow = Math.ceil(
    inner.getBoundingClientRect().width - container.getBoundingClientRect().width
  );
  if (overflow > 0) {
    const duration = Math.max(6, overflow / 28 + 3.2);
    container.style.setProperty("--marquee-distance", `-${overflow}px`);
    container.style.setProperty("--marquee-duration", `${duration.toFixed(2)}s`);
    container.classList.add("is-scrolling");
  }
}

function refreshMarquees(): void {
  updateMarquee(trackTitleWrap, trackTitle);
  updateMarquee(trackSubtitleWrap, trackSubtitle);
}

function setQueueOpen(openState: boolean): void {
  isQueueOpen = openState;
  workspace.classList.toggle("queue-open", isQueueOpen);
  toggleQueueBtn.classList.toggle("active", isQueueOpen);
  if (!isQueueOpen) {
    setFilesMenuOpen(false);
  }
  window.setTimeout(refreshMarquees, 280);
}

function setFilesMenuOpen(openState: boolean): void {
  isFilesMenuOpen = openState;
  queueFilesMenu.classList.toggle("open", openState);
  queueFilesBtn.classList.toggle("active", openState);
}

function setActiveTab(tab: QueueTab): void {
  activeQueueTab = tab;
  tabQueueBtn.classList.toggle("active", tab === "queue");
  tabRecentBtn.classList.toggle("active", tab === "recent");
  queueList.classList.remove("switching");
  void queueList.offsetWidth;
  queueList.classList.add("switching");
  lastRenderedPaths.clear();
  renderQueue();
}

function archiveTrack(track: Track): void {
  recentTracks = recentTracks.filter((t) => t.path !== track.path);
  recentTracks.unshift(track);
  if (recentTracks.length > 50) {
    recentTracks.length = 50;
  }
}

function ensureAnalyser(): void {
  if (audioCtx) {
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return;
  }
  try {
    const AudioContextCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return;
    audioCtx = new AudioContextCtor();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.8;
    analyser.minDecibels = -85;
    analyser.maxDecibels = -15;
    const srcA = audioCtx.createMediaElementSource(activeAudio);
    const srcB = audioCtx.createMediaElementSource(standbyAudio);
    srcA.connect(analyser);
    srcB.connect(analyser);
    analyser.connect(audioCtx.destination);
    freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
  } catch {
    analyser = null;
    freqData = null;
  }
}

function updatePlayState(playing: boolean): void {
  isPlaying = playing;
  shell.classList.toggle("is-playing", playing);
  playBtn.innerHTML = playing ? ICONS.pause : ICONS.play;
  playBtn.setAttribute("aria-label", playing ? "pause" : "play");
}

function updateRepeatUI(): void {
  repeatBtn.classList.toggle("active", repeatMode !== "off");
  repeatBadge.hidden = repeatMode !== "one";
}

function updateSeekUI(): void {
  const pct = seekProgress * 100;
  seekSlider.value = String(Math.round(pct * 10));
  updateSliderFill(seekSlider, pct);
}

function setTrackMeta(title: string, subtitle: string): void {
  trackMeta.classList.add("swapping");
  window.setTimeout(() => {
    trackTitle.textContent = title;
    trackSubtitle.textContent = subtitle;
    refreshMarquees();
    trackMeta.classList.remove("swapping");
  }, 90);
}

function applyArtTransition(nextArt: string | null): void {
  if (nextArt === currentArtData) return;
  currentArtData = nextArt;
  updateAccentColor(nextArt);
  artStage.classList.add("swapping");
  if (artSwapTimer) {
    window.clearTimeout(artSwapTimer);
  }
  artSwapTimer = window.setTimeout(() => {
    if (nextArt) {
      artImg.src = nextArt;
      artImg.hidden = false;
      artPlaceholder.hidden = true;
    } else {
      artImg.hidden = true;
      artImg.removeAttribute("src");
      artPlaceholder.hidden = false;
    }
    artStage.classList.remove("swapping");
    artSwapTimer = 0;
  }, 140);
}

function applyAccent(rgb: [number, number, number] | null): void {
  const root = document.documentElement.style;
  if (!rgb || !settings.dynamicAccent) {
    accentRgb = "255, 255, 255";
    root.setProperty("--accent", "#ffffff");
    root.setProperty("--accent-rgb", "255, 255, 255");
    root.setProperty("--on-accent", "#000000");
    return;
  }
  const [r, g, b] = rgb;
  accentRgb = `${r}, ${g}, ${b}`;
  root.setProperty("--accent", `rgb(${r}, ${g}, ${b})`);
  root.setProperty("--accent-rgb", accentRgb);
  root.setProperty("--on-accent", 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#000000" : "#ffffff");
}

function extractAccentColor(src: string): Promise<[number, number, number] | null> {
  if (accentCache.has(src)) return Promise.resolve(accentCache.get(src)!);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const size = 32;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        accentCache.set(src, null);
        resolve(null);
        return;
      }
      ctx.drawImage(img, 0, 0, size, size);
      const data = ctx.getImageData(0, 0, size, size).data;
      const buckets = new Map<number, [number, number, number, number]>();
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 128) continue;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        if (max < 35 || min > 235) continue;
        const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
        const bucket = buckets.get(key);
        if (bucket) {
          bucket[0] += 1;
          bucket[1] += r;
          bucket[2] += g;
          bucket[3] += b;
        } else {
          buckets.set(key, [1, r, g, b]);
        }
      }
      let best: [number, number, number] | null = null;
      let bestScore = -1;
      for (const [count, sr, sg, sb] of buckets.values()) {
        const r = sr / count;
        const g = sg / count;
        const b = sb / count;
        const max = Math.max(r, g, b) / 255;
        const min = Math.min(r, g, b) / 255;
        const lum = (max + min) / 2;
        const sat = max === min ? 0 : (max - min) / (1 - Math.abs(2 * lum - 1));
        const score = count * (0.2 + sat * 2.2) * (1 - Math.abs(lum - 0.55));
        if (score > bestScore) {
          bestScore = score;
          best = [r, g, b];
        }
      }
      if (!best) {
        accentCache.set(src, null);
        resolve(null);
        return;
      }
      let [r, g, b] = best;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum < 95 && lum > 0) {
        const scale = 115 / lum;
        r = Math.min(255, r * scale);
        g = Math.min(255, g * scale);
        b = Math.min(255, b * scale);
      }
      const rgb: [number, number, number] = [Math.round(r), Math.round(g), Math.round(b)];
      accentCache.set(src, rgb);
      resolve(rgb);
    };
    img.onerror = () => {
      accentCache.set(src, null);
      resolve(null);
    };
    img.src = src;
  });
}

function updateAccentColor(art: string | null): void {
  if (!settings.dynamicAccent || !art) {
    applyAccent(null);
    return;
  }
  extractAccentColor(art).then((rgb) => {
    if (art === currentArtData && settings.dynamicAccent) {
      applyAccent(rgb);
    }
  });
}

const artCache = new Map<string, string | null>();

function getTrackArt(path: string): Promise<string | null> {
  if (artCache.has(path)) return Promise.resolve(artCache.get(path)!);
  return invoke<string | null>("get_track_art", { path })
    .catch(() => null)
    .then((art) => {
      artCache.set(path, art);
      return art;
    });
}

function fetchTrackArt(path: string): void {
  const reqId = ++artRequestId;
  getTrackArt(path)
    .then((art) => {
      if (reqId !== artRequestId) return;
      applyArtTransition(art);
    })
    .catch(() => {
      if (reqId !== artRequestId) return;
      applyArtTransition(null);
    });
}

function resetEmptyPlayer(): void {
  activeAudio.pause();
  activeAudio.removeAttribute("src");
  activeAudio.load();
  standbyAudio.pause();
  standbyAudio.removeAttribute("src");
  standbyAudio.load();
  preloadedPath = null;
  currentIndex = -1;
  seekProgress = 0;
  updateSeekUI();
  updatePlayState(false);
  currentTimeEl.textContent = "0:00";
  durationTimeEl.textContent = "0:00";
  setTrackMeta("no track selected", "import a track or drop audio here");
  artRequestId += 1;
  applyArtTransition(null);
  loadLyricsForCurrent();
}

function updateCurrentTrackUI(duration = "0:00"): void {
  const track = tracks[currentIndex];
  seekProgress = 0;
  updateSeekUI();
  currentTimeEl.textContent = "0:00";
  durationTimeEl.textContent = duration;
  setTrackMeta(track.title, track.subtitle);
  fetchTrackArt(track.path);
  loadLyricsForCurrent();
}

function loadTrack(index: number, autoPlay: boolean): void {
  if (index < 0 || index >= tracks.length) return;
  currentIndex = index;
  const track = tracks[index];
  activeAudio.src = convertFileSrc(track.path);
  activeAudio.currentTime = 0;
  updateCurrentTrackUI();
  renderQueue();
  if (autoPlay) {
    playAudio();
  }
  preloadNextTrack();
}

function pickNextCandidate(fromEnded: boolean): number {
  if (tracks.length === 0) return -1;
  if (tracks.length === 1) {
    if (repeatMode === "all" || !fromEnded) return 0;
    return -1;
  }
  if (isShuffle) {
    let idx = currentIndex;
    while (idx === currentIndex) {
      idx = Math.floor(Math.random() * tracks.length);
    }
    return idx;
  }
  if (currentIndex + 1 < tracks.length) return currentIndex + 1;
  if (repeatMode === "all" || !fromEnded) return 0;
  return -1;
}

function preloadNextTrack(): void {
  if (!settings.gaplessPlayback || repeatMode === "one" || currentIndex < 0) {
    preloadedPath = null;
    return;
  }
  const nextIdx = pickNextCandidate(true);
  if (nextIdx === -1 || nextIdx === currentIndex) {
    preloadedPath = null;
    return;
  }
  const nextTrack = tracks[nextIdx];
  if (preloadedPath === nextTrack.path) return;
  standbyAudio.pause();
  standbyAudio.src = convertFileSrc(nextTrack.path);
  standbyAudio.preload = "auto";
  standbyAudio.currentTime = 0;
  standbyAudio.volume = isMuted ? 0 : volume;
  standbyAudio.load();
  preloadedPath = nextTrack.path;
}

function performGaplessSwap(): boolean {
  if (gaplessSwapping || !settings.gaplessPlayback || !preloadedPath) return false;
  const nextIdx = tracks.findIndex((t) => t.path === preloadedPath);
  if (nextIdx === -1 || nextIdx === currentIndex || standbyAudio.readyState < 2) {
    return false;
  }
  gaplessSwapping = true;
  const oldAudio = activeAudio;
  const newAudio = standbyAudio;
  newAudio.volume = isMuted ? 0 : volume;
  newAudio.play().catch(() => updatePlayState(false));
  oldAudio.pause();
  oldAudio.currentTime = 0;
  activeAudio = newAudio;
  standbyAudio = oldAudio;
  preloadedPath = null;

  const finished = tracks[currentIndex];
  archiveTrack(finished);
  tracks.splice(currentIndex, 1);
  currentIndex = nextIdx > currentIndex ? nextIdx - 1 : nextIdx;

  updateCurrentTrackUI(formatTime(activeAudio.duration));
  updatePlayState(true);
  renderQueue();
  preloadNextTrack();
  gaplessSwapping = false;
  return true;
}

function playAudio(): void {
  ensureAnalyser();
  activeAudio.play().catch(() => updatePlayState(false));
}

function togglePlay(): void {
  if (tracks.length === 0) return;
  if (currentIndex === -1) {
    loadTrack(0, true);
    return;
  }
  if (isPlaying) {
    activeAudio.pause();
  } else {
    playAudio();
  }
}

function advanceToTrack(targetIndex: number): void {
  if (targetIndex < 0 || targetIndex >= tracks.length) return;
  if (currentIndex >= 0 && currentIndex < tracks.length && targetIndex !== currentIndex) {
    const finished = tracks[currentIndex];
    archiveTrack(finished);
    tracks.splice(currentIndex, 1);
    const adjusted = targetIndex > currentIndex ? targetIndex - 1 : targetIndex;
    loadTrack(adjusted, true);
  } else {
    loadTrack(targetIndex, true);
  }
}

function playNext(fromEnded = false): void {
  if (tracks.length === 0) return;
  if (tracks.length === 1 && currentIndex === 0) {
    if (repeatMode === "off") {
      archiveTrack(tracks[0]);
      tracks.splice(0, 1);
      resetEmptyPlayer();
      renderQueue();
      return;
    }
    activeAudio.currentTime = 0;
    seekProgress = 0;
    updateSeekUI();
    playAudio();
    return;
  }
  if (fromEnded && performGaplessSwap()) {
    return;
  }
  const idx = pickNextCandidate(fromEnded);
  if (idx === -1) {
    if (currentIndex >= 0 && currentIndex < tracks.length) {
      archiveTrack(tracks[currentIndex]);
      tracks.splice(currentIndex, 1);
    }
    resetEmptyPlayer();
    renderQueue();
    return;
  }
  advanceToTrack(idx);
}

function playPrev(): void {
  if (activeAudio.currentTime > 3) {
    activeAudio.currentTime = 0;
    seekProgress = 0;
    updateSeekUI();
    return;
  }
  if (recentTracks.length > 0) {
    const prev = recentTracks.shift()!;
    const existingIdx = tracks.findIndex((t) => t.path === prev.path);
    if (existingIdx !== -1) {
      tracks.splice(existingIdx, 1);
    }
    tracks.unshift(prev);
    loadTrack(0, true);
    return;
  }
  if (tracks.length > 0) {
    activeAudio.currentTime = 0;
    seekProgress = 0;
    updateSeekUI();
  }
}

function addTracks(incoming: Track[], insertNext = false, insertIndex?: number): void {
  if (incoming.length === 0) return;
  const existing = new Set(tracks.map((t) => t.path));
  const added = incoming.filter((t) => !existing.has(t.path));
  if (added.length === 0) return;
  if (insertIndex !== undefined) {
    const idx = Math.max(0, Math.min(tracks.length, insertIndex));
    tracks.splice(idx, 0, ...added);
    if (currentIndex >= idx) currentIndex += added.length;
  } else if (insertNext && currentIndex >= 0) {
    tracks.splice(currentIndex + 1, 0, ...added);
  } else {
    tracks.push(...added);
  }
  renderQueue();
  if (currentIndex === -1) {
    loadTrack(0, true);
  } else {
    preloadNextTrack();
  }
}

function removeTrack(index: number): void {
  if (index < 0 || index >= tracks.length) return;
  const removingCurrent = index === currentIndex;
  tracks.splice(index, 1);

  if (tracks.length === 0) {
    resetEmptyPlayer();
  } else if (removingCurrent) {
    const next = index >= tracks.length ? 0 : index;
    loadTrack(next, isPlaying);
  } else {
    if (index < currentIndex) currentIndex -= 1;
    preloadNextTrack();
  }
  renderQueue();
}

function removeRecent(index: number): void {
  if (index < 0 || index >= recentTracks.length) return;
  recentTracks.splice(index, 1);
  renderQueue();
}

function clearQueue(): void {
  if (activeQueueTab === "recent") {
    recentTracks = [];
    renderQueue();
    return;
  }
  if (currentIndex >= 0 && currentIndex < tracks.length) {
    tracks = [tracks[currentIndex]];
    currentIndex = 0;
    preloadedPath = null;
    renderQueue();
    return;
  }
  tracks = [];
  resetEmptyPlayer();
  renderQueue();
}

function renderQueue(): void {
  queueCount.textContent = String(tracks.length);
  recentCount.textContent = String(recentTracks.length);

  if (activeQueueTab === "queue") {
    clearBtn.disabled = tracks.length === 0 || (tracks.length === 1 && currentIndex === 0);
  } else {
    clearBtn.disabled = recentTracks.length === 0;
  }

  const list = activeQueueTab === "queue" ? tracks : recentTracks;

  if (list.length === 0) {
    const msg =
      activeQueueTab === "queue"
        ? "your queue is empty. add files, select a folder, or drag audio here."
        : "no recently played tracks yet.";
    queueList.innerHTML = `
      <div class="queue-empty">
        ${ICONS.empty}
        <p>${msg}</p>
      </div>
    `;
    return;
  }

  queueList.innerHTML = "";
  const fragment = document.createDocumentFragment();

  list.forEach((track, idx) => {
    const isCurrent = activeQueueTab === "queue" && idx === currentIndex;
    const item = document.createElement("div");
    item.className = isCurrent ? "track-item current" : "track-item";
    if (lastRenderedPaths.has(track.path)) {
      item.classList.add("no-anim");
    }
    item.dataset.index = String(idx);

    const indexEl = document.createElement("div");
    indexEl.className = "track-index";
    if (isCurrent) {
      indexEl.innerHTML = `<div class="eq-bars"><span></span><span></span><span></span></div>`;
    } else {
      indexEl.textContent = String(idx + 1);
    }

    const artEl = document.createElement("div");
    artEl.className = "track-art";
    const showArt = (art: string): void => {
      const img = document.createElement("img");
      img.src = art;
      img.alt = "";
      artEl.replaceChildren(img);
    };
    const cachedArt = artCache.get(track.path);
    if (cachedArt) {
      showArt(cachedArt);
    } else {
      artEl.innerHTML = ICONS.file;
      getTrackArt(track.path).then((art) => {
        if (art && artEl.isConnected) showArt(art);
      });
    }

    const info = document.createElement("div");
    info.className = "track-info";
    const title = document.createElement("div");
    title.className = "track-info-title";
    title.textContent = track.title;
    const sub = document.createElement("div");
    sub.className = "track-info-sub";
    sub.textContent = track.subtitle;
    info.append(title, sub);

    const remove = document.createElement("button");
    remove.className = "remove-btn";
    remove.title = "remove";
    remove.setAttribute("aria-label", `remove ${track.title}`);
    remove.innerHTML = ICONS.close;
    remove.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (activeQueueTab === "queue") {
        removeTrack(idx);
      } else {
        removeRecent(idx);
      }
    });

    item.addEventListener("click", () => {
      if (activeQueueTab === "queue") {
        if (idx === currentIndex) {
          togglePlay();
        } else {
          advanceToTrack(idx);
        }
      } else {
        const picked = recentTracks.splice(idx, 1)[0];
        if (currentIndex >= 0 && currentIndex < tracks.length) {
          archiveTrack(tracks[currentIndex]);
          tracks.splice(currentIndex, 1);
        }
        tracks.unshift(picked);
        loadTrack(0, true);
      }
    });

    item.append(indexEl, artEl, info, remove);
    fragment.append(item);
  });

  queueList.append(fragment);
  lastRenderedPaths = new Set(list.map((t) => t.path));
}

async function handleImport(): Promise<void> {
  const result = await open({
    multiple: false,
    filters: [{ name: "Audio", extensions: AUDIO_EXTENSIONS }],
  });
  if (!result || Array.isArray(result)) return;
  const inspected = await invoke<Track[]>("inspect_files", { paths: [result] });
  if (inspected.length === 0) return;
  const track = inspected[0];
  if (currentIndex >= 0 && currentIndex < tracks.length) {
    tracks[currentIndex] = track;
    loadTrack(currentIndex, true);
  } else {
    tracks.unshift(track);
    loadTrack(0, true);
  }
}

async function handleAddFiles(insertNext = false): Promise<void> {
  setFilesMenuOpen(false);
  const result = await open({
    multiple: true,
    filters: [{ name: "Audio", extensions: AUDIO_EXTENSIONS }],
  });
  if (!result) return;
  const paths = Array.isArray(result) ? result : [result];
  const inspected = await invoke<Track[]>("inspect_files", { paths });
  addTracks(inspected, insertNext);
}

async function handleAddFolder(insertNext = false): Promise<void> {
  setFilesMenuOpen(false);
  const folder = await open({
    directory: true,
    multiple: false,
  });
  if (!folder || Array.isArray(folder)) return;
  const scanned = await invoke<Track[]>("scan_folder", { folder });
  addTracks(scanned, insertNext);
}

function behindDistance(k: number): { t0: number; t1: number } {
  const half = BAR_COUNT / 2;
  const halfWidth = visualizerDom.clientWidth / 2 || 240;
  const span = Math.max(1, halfWidth - 110);
  const t0 = Math.min(1, Math.max(0, (((k + 0.5) / half) * halfWidth - 110) / span));
  return { t0, t1: Math.min(1, t0 + halfWidth / half / span) };
}

function frequencyTarget(data: Uint8Array, fftSize: number, t0: number, t1: number, sampleRate: number, freqRatio: number, tilt: number, power: number): number {
  const f0 = 40 * Math.pow(freqRatio, t0);
  const f1 = 40 * Math.pow(freqRatio, t1);
  const binStart = Math.max(0, Math.min(data.length - 1, Math.round((f0 * fftSize) / sampleRate)));
  const binEnd = Math.max(binStart, Math.min(data.length - 1, Math.round((f1 * fftSize) / sampleRate)));
  let sum = 0;
  let peak = 0;
  for (let b = binStart; b <= binEnd; b++) {
    const v = data[b];
    sum += v;
    if (v > peak) peak = v;
  }
  const avg = sum / (binEnd - binStart + 1);
  const combined = (avg * 0.55 + peak * 0.45) / 255;
  return Math.min(0.96, Math.max(0.06, Math.pow(Math.min(1, combined * tilt), power)));
}

function stepVisualizerBars(): void {
  idlePhase += isPlaying ? 0.045 : 0.02;

  if (analyser && freqData && isPlaying) {
    analyser.getByteFrequencyData(freqData);
  }

  const carousel = isCarouselWaveActive();
  const minFreq = 40;
  const sampleRate = audioCtx?.sampleRate ?? 44100;
  const maxFreq = Math.min(14000, sampleRate / 2);
  const freqRatio = maxFreq / minFreq;

  if (carousel) {
    const half = BAR_COUNT / 2;
    const rightCount = TOTAL_BARS - half;
    for (let i = 0; i < half; i++) {
      barHeights[i] += (0 - barHeights[i]) * 0.05;
    }
    for (let i = 0; i < rightCount; i++) {
      let target = 0.08 + 0.05 * Math.sin(idlePhase + i * 0.28);
      const t0 = i / rightCount;
      const t1 = (i + 1) / rightCount;
      if (isPlaying && freqData && analyser) {
        target = frequencyTarget(freqData, analyser.fftSize, t0, Math.max(t0 + 0.015, t1), sampleRate, freqRatio, 0.72 + 0.85 * t0, 1.45);
      } else if (isPlaying) {
        target = 0.22 + 0.35 * Math.abs(Math.sin(idlePhase * 1.6 + i * 0.32));
      }
      target *= 0.56 + 0.44 * Math.cos(t0 * Math.PI * 0.5);
      const idx = half + i;
      const smoothing = target > barHeights[idx] ? 0.38 : 0.14;
      barHeights[idx] += (target - barHeights[idx]) * smoothing;
    }
    return;
  }

  const behind = settings.visualizerStyle === "behind";
  const count = behind ? BAR_COUNT / 2 : BAR_COUNT;

  for (let i = 0; i < count; i++) {
    let target = 0.08 + 0.05 * Math.sin(idlePhase + i * 0.36);
    const { t0, t1 } = behind ? behindDistance(i) : { t0: i / count, t1: (i + 1) / count };

    if (isPlaying && freqData && analyser) {
      const tilt = behind ? 0.72 + 0.85 * t0 : 0.65 + 0.75 * (i / (count - 1));
      target = frequencyTarget(freqData, analyser.fftSize, t0, behind ? Math.max(t0 + 0.02, t1) : t1, sampleRate, freqRatio, tilt, behind ? 1.45 : 1.65);
    } else if (isPlaying) {
      target = 0.22 + 0.35 * Math.abs(Math.sin(idlePhase * 1.6 + i * 0.42));
    }

    if (behind) target *= 0.52 + 0.48 * Math.cos(t0 * Math.PI * 0.5);

    const idx = behind ? count - 1 - i : i;
    const smoothing = target > barHeights[idx] ? 0.38 : 0.14;
    barHeights[idx] += (target - barHeights[idx]) * smoothing;
    if (behind) barHeights[count + i] = barHeights[idx];
  }
}

function drawVisualizerDom(): void {
  stepVisualizerBars();
  const carousel = isCarouselWaveActive();
  const behind = settings.visualizerStyle === "behind";
  const half = BAR_COUNT / 2;
  const count = carousel ? TOTAL_BARS : BAR_COUNT;
  for (let i = 0; i < count; i++) {
    const bar = domBars[i];
    const h = barHeights[i];
    if (carousel && i < half) {
      bar.style.transform = `scaleY(${Math.max(0, h).toFixed(3)})`;
      bar.style.boxShadow = "none";
      continue;
    }
    const t0 = carousel ? (i - half) / (TOTAL_BARS - half) : behind ? behindDistance(i < half ? half - 1 - i : i - half).t0 : 0;
    const alpha = carousel ? 1 - t0 * 0.72 : behind ? 1 - t0 * 0.78 : isPlaying ? 0.38 + h * 0.62 : 0.2 + h * 0.3;
    const glow = isPlaying ? Math.max(0, (h - 0.12) / 0.88) : 0;
    const atten = behind ? 1 - t0 * 0.25 : 1;
    bar.style.transform = `scaleY(${Math.max(0.04, h).toFixed(3)})`;
    bar.style.opacity = alpha.toFixed(3);
    bar.style.boxShadow =
      glow > 0.02
        ? `0 0 ${(6 + glow * 8).toFixed(1)}px ${(glow * 1.5).toFixed(1)}px rgba(${accentRgb}, ${(glow * 0.9 * atten).toFixed(3)}), 0 0 ${(14 + glow * 18).toFixed(1)}px ${(glow * 3).toFixed(1)}px rgba(${accentRgb}, ${(glow * 0.55 * atten).toFixed(3)})`
        : "none";
  }
  if (!carousel) {
    for (let i = BAR_COUNT; i < TOTAL_BARS; i++) {
      domBars[i].style.opacity = "0";
      domBars[i].style.boxShadow = "none";
    }
  }
}

function drawFrame(): void {
  if (isAnimationPaused() || !visualizerActive) {
    animFrameId = null;
    return;
  }
  drawVisualizerDom();
  animFrameId = requestAnimationFrame(drawFrame);
}

function ensureAnimLoop(): void {
  if (isAnimationPaused()) return;
  if (animFrameId === null && visualizerActive) {
    animFrameId = requestAnimationFrame(drawFrame);
  }
}

function bindAudioEvents(el: HTMLAudioElement): void {
  el.addEventListener("play", () => {
    if (el !== activeAudio) return;
    updatePlayState(true);
  });
  el.addEventListener("pause", () => {
    if (el !== activeAudio || gaplessSwapping) return;
    updatePlayState(false);
  });
  el.addEventListener("loadedmetadata", () => {
    if (el !== activeAudio) return;
    durationTimeEl.textContent = formatTime(el.duration);
  });
  el.addEventListener("timeupdate", () => {
    if (el !== activeAudio) return;
    if (
      settings.gaplessPlayback &&
      isPlaying &&
      repeatMode !== "one" &&
      preloadedPath &&
      Number.isFinite(el.duration) &&
      el.duration > 0 &&
      el.duration - el.currentTime <= 0.04
    ) {
      if (performGaplessSwap()) return;
    }
    if (seekDragging || !Number.isFinite(el.duration) || el.duration <= 0) return;
    seekProgress = el.currentTime / el.duration;
    updateSeekUI();
    currentTimeEl.textContent = formatTime(el.currentTime);
    syncActiveLyric(el.currentTime);
  });
  el.addEventListener("ended", () => {
    if (el !== activeAudio || gaplessSwapping) return;
    if (repeatMode === "one") {
      el.currentTime = 0;
      seekProgress = 0;
      updateSeekUI();
      el.play().catch(() => updatePlayState(false));
      return;
    }
    playNext(true);
  });
}

bindAudioEvents(activeAudio);
bindAudioEvents(standbyAudio);

winMinBtn.addEventListener("click", () => void appWindow.minimize());
winCloseBtn.addEventListener("click", () => void appWindow.close());

navHomeBtn.addEventListener("click", () => setPage("home"));
navSettingsBtn.addEventListener("click", () => setPage("settings"));

toggleGaplessBtn.addEventListener("click", () => {
  settings.gaplessPlayback = !settings.gaplessPlayback;
  saveSettings();
  updateSettingsUI();
  preloadNextTrack();
});

togglePauseHiddenBtn.addEventListener("click", () => {
  settings.pauseWhenHidden = !settings.pauseWhenHidden;
  saveSettings();
  updateSettingsUI();
  syncAnimationPause();
});

toggleDynamicAccentBtn.addEventListener("click", () => {
  settings.dynamicAccent = !settings.dynamicAccent;
  saveSettings();
  updateSettingsUI();
  updateAccentColor(currentArtData);
});

toggleLyricsEnabledBtn.addEventListener("click", () => {
  settings.lyricsEnabled = !settings.lyricsEnabled;
  saveSettings();
  if (!settings.lyricsEnabled) {
    showLyrics = false;
    lyricsRequestId += 1;
    lyricsCache.clear();
    currentSyncedLines = [];
    activeLyricIndex = -1;
    lyricsScroll.replaceChildren();
    syncLyricsUI();
  }
  updateSettingsUI();
  if (settings.lyricsEnabled) {
    requestAnimationFrame(() => positionDropdown(lyricsStyleDropdown));
  }
});

function triggerStyleCycleAnim(btn: HTMLButtonElement): void {
  btn.classList.remove("style-cycling");
  void btn.offsetWidth;
  btn.classList.add("style-cycling");
  btn.addEventListener("animationend", () => btn.classList.remove("style-cycling"), { once: true });
}

function setVisualizerStyle(style: VisualizerStyle): void {
  settings.visualizerStyle = style;
  saveSettings();
  updateSettingsUI();
  syncVisualizerUI();
}

function setLyricsStyle(style: LyricsStyle): void {
  settings.lyricsStyle = style;
  saveSettings();
  updateSettingsUI();
  syncLyricsUI();
  if (showLyrics && currentSyncedLines.length > 0) {
    if (isCarouselActive()) {
      updateCarouselOffsets(activeLyricIndex < 0 ? 0 : activeLyricIndex);
      requestAnimationFrame(() => {
        if (isCarouselActive()) {
          updateCarouselOffsets(activeLyricIndex < 0 ? 0 : activeLyricIndex);
        }
      });
    } else {
      const idx = activeLyricIndex;
      activeLyricIndex = -1;
      syncActiveLyric(activeAudio.currentTime, true);
      if (activeLyricIndex === -1 && idx >= 0) {
        activeLyricIndex = idx;
      }
    }
  }
}

importBtn.addEventListener("click", () => void handleImport());
toggleVisualBtn.addEventListener("click", () => {
  if (lyricsBeforeCardWave || (settings.visualizerStyle === "card" && showVisualizer)) {
    lyricsBeforeCardWave = false;
    showLyrics = false;
    showVisualizer = true;
    setVisualizerStyle("behind");
  } else if (showLyrics && settings.visualizerStyle === "card") {
    showLyrics = false;
    showVisualizer = true;
    syncVisualizerUI();
  } else {
    showVisualizer = !showVisualizer;
    syncVisualizerUI();
  }
});
toggleVisualBtn.addEventListener("contextmenu", (ev) => {
  ev.preventDefault();
  if (showLyrics && settings.visualizerStyle === "behind") {
    lyricsBeforeCardWave = true;
    showLyrics = false;
    showVisualizer = true;
    setVisualizerStyle("card");
  } else if (lyricsBeforeCardWave && settings.visualizerStyle === "card") {
    lyricsBeforeCardWave = false;
    showLyrics = true;
    showVisualizer = true;
    setVisualizerStyle("behind");
  } else {
    lyricsBeforeCardWave = false;
    setVisualizerStyle(settings.visualizerStyle === "behind" ? "card" : "behind");
  }
  triggerStyleCycleAnim(toggleVisualBtn);
});
toggleLyricsBtn.addEventListener("click", () => {
  if (!settings.lyricsEnabled) return;
  lyricsBeforeCardWave = false;
  showLyrics = !showLyrics;
  if (showLyrics && settings.visualizerStyle === "card") {
    showVisualizer = false;
  }
  syncVisualizerUI();
  if (showLyrics) {
    loadLyricsForCurrent();
  }
});
toggleLyricsBtn.addEventListener("contextmenu", (ev) => {
  ev.preventDefault();
  if (!settings.lyricsEnabled) return;
  setLyricsStyle(settings.lyricsStyle === "carousel" ? "card" : "carousel");
  triggerStyleCycleAnim(toggleLyricsBtn);
});
visStyleTrigger.addEventListener("click", (ev) => {
  ev.stopPropagation();
  setVisStyleMenuOpen(!isVisStyleMenuOpen);
});
visStyleOptions.forEach((opt) => {
  opt.addEventListener("click", () => {
    setVisualizerStyle(opt.dataset.value === "card" ? "card" : "behind");
    setVisStyleMenuOpen(false);
  });
});
lyricsStyleTrigger.addEventListener("click", (ev) => {
  ev.stopPropagation();
  setLyricsStyleMenuOpen(!isLyricsStyleMenuOpen);
});
lyricsStyleOptions.forEach((opt) => {
  opt.addEventListener("click", () => {
    setLyricsStyle(opt.dataset.value === "card" ? "card" : "carousel");
    setLyricsStyleMenuOpen(false);
  });
});
toggleQueueBtn.addEventListener("click", () => setQueueOpen(!isQueueOpen));
closeQueueBtn.addEventListener("click", () => setQueueOpen(false));
queueBackdrop.addEventListener("click", () => setQueueOpen(false));
tabQueueBtn.addEventListener("click", () => setActiveTab("queue"));
tabRecentBtn.addEventListener("click", () => setActiveTab("recent"));

queueFilesBtn.addEventListener("click", (ev) => {
  ev.stopPropagation();
  setFilesMenuOpen(!isFilesMenuOpen);
});
menuNextFilesBtn.addEventListener("click", () => void handleAddFiles(true));
menuNextFolderBtn.addEventListener("click", () => void handleAddFolder(true));
menuAddFilesBtn.addEventListener("click", () => void handleAddFiles());
menuAddFolderBtn.addEventListener("click", () => void handleAddFolder());

document.addEventListener("contextmenu", (ev) => ev.preventDefault());

document.addEventListener("click", (ev) => {
  if (isFilesMenuOpen && !queueFilesWrap.contains(ev.target as Node)) {
    setFilesMenuOpen(false);
  }
  if (isVisStyleMenuOpen && !visStyleDropdown.contains(ev.target as Node)) {
    setVisStyleMenuOpen(false);
  }
  if (isLyricsStyleMenuOpen && !lyricsStyleDropdown.contains(ev.target as Node)) {
    setLyricsStyleMenuOpen(false);
  }
});

settingsPage.addEventListener("scroll", () => {
  if (isVisStyleMenuOpen) setVisStyleMenuOpen(false);
  if (isLyricsStyleMenuOpen) setLyricsStyleMenuOpen(false);
});

playBtn.addEventListener("click", togglePlay);
nextBtn.addEventListener("click", () => playNext(false));
prevBtn.addEventListener("click", playPrev);
clearBtn.addEventListener("click", clearQueue);

function toggleShuffle(): void {
  isShuffle = !isShuffle;
  shuffleBtn.classList.toggle("active", isShuffle);
  preloadNextTrack();
}

function cycleRepeat(): void {
  repeatMode = repeatMode === "off" ? "all" : repeatMode === "all" ? "one" : "off";
  updateRepeatUI();
  preloadNextTrack();
}

shuffleBtn.addEventListener("click", toggleShuffle);
repeatBtn.addEventListener("click", cycleRepeat);

homePage.addEventListener(
  "wheel",
  (ev) => {
    if (!ev.ctrlKey) {
      if (isQueueOpen) return;
      if (showLyrics && !isCarouselActive() && lyricsStage.contains(ev.target as Node)) return;
    }
    ev.preventDefault();
    const delta = ev.deltaY < 0 ? 0.05 : -0.05;
    volume = Math.min(1, Math.max(0, Number((volume + delta).toFixed(2))));
    isMuted = volume === 0;
    applyVolume();
    showVolumeHud();
  },
  { passive: false }
);

seekSlider.addEventListener("input", () => {
  seekDragging = true;
  seekProgress = Number(seekSlider.value) / 1000;
  updateSliderFill(seekSlider, seekProgress * 100);
  if (Number.isFinite(activeAudio.duration) && activeAudio.duration > 0) {
    currentTimeEl.textContent = formatTime(seekProgress * activeAudio.duration);
  }
});

seekSlider.addEventListener("change", () => {
  if (Number.isFinite(activeAudio.duration) && activeAudio.duration > 0) {
    activeAudio.currentTime = seekProgress * activeAudio.duration;
  }
  seekDragging = false;
});

window.addEventListener("keydown", (ev) => {
  if (ev.code === "Escape") {
    if (isVisStyleMenuOpen) {
      setVisStyleMenuOpen(false);
      return;
    }
    if (isLyricsStyleMenuOpen) {
      setLyricsStyleMenuOpen(false);
      return;
    }
    if (isFilesMenuOpen) {
      setFilesMenuOpen(false);
      return;
    }
    if (isQueueOpen) {
      setQueueOpen(false);
      return;
    }
    if (showLyrics) {
      showLyrics = false;
      syncVisualizerUI();
      return;
    }
  }
  const target = ev.target as HTMLElement | null;
  if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
    if (ev.code !== "Space") return;
  }
  switch (ev.code) {
    case "Space":
      ev.preventDefault();
      togglePlay();
      break;
    case "ArrowLeft":
      if (Number.isFinite(activeAudio.duration)) {
        activeAudio.currentTime = Math.max(0, activeAudio.currentTime - 5);
      }
      break;
    case "ArrowRight":
      if (Number.isFinite(activeAudio.duration)) {
        activeAudio.currentTime = Math.min(activeAudio.duration, activeAudio.currentTime + 5);
      }
      break;
    case "ArrowUp":
      ev.preventDefault();
      volume = Math.min(1, Number((volume + 0.05).toFixed(2)));
      isMuted = false;
      applyVolume();
      showVolumeHud();
      break;
    case "ArrowDown":
      ev.preventDefault();
      volume = Math.max(0, Number((volume - 0.05).toFixed(2)));
      isMuted = volume === 0;
      applyVolume();
      showVolumeHud();
      break;
    case "KeyN":
      playNext(false);
      break;
    case "KeyP":
      playPrev();
      break;
    case "KeyM":
      isMuted = !isMuted;
      applyVolume();
      showVolumeHud();
      break;
    case "KeyS":
      toggleShuffle();
      break;
    case "KeyR":
      cycleRepeat();
      break;
  }
});

window.addEventListener("resize", () => {
  refreshMarquees();
  if (isCarouselActive()) {
    updateCarouselOffsets(activeLyricIndex < 0 ? 0 : activeLyricIndex);
  }
});

document.addEventListener("visibilitychange", () => {
  isDocHidden = document.hidden;
  syncAnimationPause();
});

function stopDragAutoScroll(): void {
  dragAutoScrollDir = 0;
  if (dragAutoScrollRaf !== null) {
    cancelAnimationFrame(dragAutoScrollRaf);
    dragAutoScrollRaf = null;
  }
}

function stepDragAutoScroll(): void {
  if (dragAutoScrollDir === 0) {
    dragAutoScrollRaf = null;
    return;
  }
  queueList.scrollTop += dragAutoScrollDir * 6;
  dragAutoScrollRaf = requestAnimationFrame(stepDragAutoScroll);
}

function setDragAutoScroll(dir: -1 | 0 | 1): void {
  dragAutoScrollDir = dir;
  if (dir !== 0 && dragAutoScrollRaf === null) {
    dragAutoScrollRaf = requestAnimationFrame(stepDragAutoScroll);
  } else if (dir === 0) {
    stopDragAutoScroll();
  }
}

function clearDragUI(): void {
  dropOverlay.classList.remove("visible");
  dropZoneNext.classList.remove("active");
  dropZoneQueue.classList.remove("active");
  queuePanel.classList.remove("drag-active");
  queueDropPill.classList.remove("active");
  queueDropIndicator.hidden = true;
  queueDropIndicator.remove();
  queueDropIndex = null;
  stopDragAutoScroll();
}

function updateDragPosition(pos: { x: number; y: number }): void {
  const scale = window.devicePixelRatio || 1;
  const x = pos.x / scale;
  const y = pos.y / scale;
  if (isQueueOpen) {
    dropOverlay.classList.remove("visible");
    queuePanel.classList.add("drag-active");
    if (!queueDropIndicator.parentElement) {
      queueList.append(queueDropIndicator);
    }
    const pillRect = queueDropPill.getBoundingClientRect();
    if (x >= pillRect.left && x <= pillRect.right && y >= pillRect.top && y <= pillRect.bottom) {
      queueDropPill.classList.add("active");
      queueDropIndicator.hidden = true;
      queueDropIndex = tracks.length;
      setDragAutoScroll(0);
      return;
    }
    queueDropPill.classList.remove("active");
    const listRect = queueList.getBoundingClientRect();
    if (x >= listRect.left && x <= listRect.right) {
      if (y >= listRect.top && y < listRect.top + 36) setDragAutoScroll(-1);
      else if (y > listRect.bottom - 36 && y <= listRect.bottom) setDragAutoScroll(1);
      else setDragAutoScroll(0);
    } else {
      setDragAutoScroll(0);
    }
    const items = Array.from(queueList.querySelectorAll<HTMLElement>(".track-item"));
    let idx = items.length;
    let top = 0;
    for (let i = 0; i < items.length; i++) {
      const rect = items[i].getBoundingClientRect();
      if (y < rect.top + rect.height / 2) {
        idx = i;
        top = items[i].offsetTop - 2;
        break;
      }
      if (i === items.length - 1) {
        top = items[i].offsetTop + items[i].offsetHeight + 1;
      }
    }
    queueDropIndex = idx;
    queueDropIndicator.style.top = `${Math.max(0, top)}px`;
    queueDropIndicator.hidden = items.length === 0;
    return;
  }
  queuePanel.classList.remove("drag-active");
  queueDropIndicator.hidden = true;
  dropOverlay.classList.add("visible");
  const rect = dropOverlay.getBoundingClientRect();
  dragTargetMode = y < rect.top + rect.height / 2 ? "next" : "queue";
  dropZoneNext.classList.toggle("active", dragTargetMode === "next");
  dropZoneQueue.classList.toggle("active", dragTargetMode === "queue");
}

getCurrentWebview()
  .onDragDropEvent(async (event) => {
    if (event.payload.type === "enter") {
      if (isQueueOpen && activeQueueTab !== "queue") {
        setActiveTab("queue");
      }
      updateDragPosition(event.payload.position);
    } else if (event.payload.type === "over") {
      updateDragPosition(event.payload.position);
    } else if (event.payload.type === "leave") {
      clearDragUI();
    } else if (event.payload.type === "drop") {
      const insertIdx = queueDropIndex ?? tracks.length;
      const insertNext = dragTargetMode === "next";
      const toQueue = isQueueOpen;
      clearDragUI();
      const paths = event.payload.paths;
      if (paths.length > 0) {
        const inspected = await invoke<Track[]>("inspect_files", { paths });
        if (toQueue) {
          addTracks(inspected, false, insertIdx);
        } else {
          addTracks(inspected, insertNext);
        }
      }
    }
  })
  .catch(() => {});

applyVolume();
updateSettingsUI();
syncVisualizerUI();
ensureAnimLoop();
renderQueue();
updateRepeatUI();
refreshMarquees();
