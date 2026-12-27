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

interface ExternalMetadata {
  title: string;
  artist: string;
  album: string | null;
  artworkData: string | null;
}

type VisualizerStyle = "behind" | "card";
type LyricsStyle = "carousel" | "card";

interface Settings {
  gaplessPlayback: boolean;
  rememberVolume: boolean;
  defaultVolume: number;
  pauseWhenHidden: boolean;
  visualizerStyle: VisualizerStyle;
  dynamicAccent: boolean;
  lyricsEnabled: boolean;
  autoHideLyrics: boolean;
  lyricsStyle: LyricsStyle;
  externalMetadata: boolean;
  overwriteMetadata: boolean;
  fillMissingMetadata: boolean;
  writeMetadataToFile: boolean;
}

type RepeatMode = "off" | "all" | "one";
type QueueTab = "queue" | "recent";
type PageId = "home" | "settings";

const AUDIO_EXTENSIONS = ["mp3", "wav", "flac", "ogg", "m4a", "aac", "opus", "webm"];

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
  info: svgIcon(`<circle cx="12" cy="12" r="9"/><path d="M12 16v-4"/><path d="M12 8h.01"/>`, 13, 1.8),
  plus: svgIcon(`<path d="M12 5v14"/><path d="M5 12h14"/>`, 16),
  winMin: `<svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M1 6h10"/></svg>`,
  winClose: `<svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"><path d="M2 2l8 8"/><path d="M10 2l-8 8"/></svg>`,
  empty: svgIcon(NOTE_ICON, 34, 1.3),
};

const DEFAULT_SETTINGS: Settings = {
  gaplessPlayback: true,
  rememberVolume: false,
  defaultVolume: 80,
  pauseWhenHidden: true,
  visualizerStyle: "behind",
  dynamicAccent: true,
  lyricsEnabled: true,
  autoHideLyrics: true,
  lyricsStyle: "carousel",
  externalMetadata: false,
  overwriteMetadata: false,
  fillMissingMetadata: true,
  writeMetadataToFile: false,
};

const settings: Settings = { ...DEFAULT_SETTINGS };

function parseIni(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith(";") || trimmed.startsWith("#") || trimmed.startsWith("[")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    out[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return out;
}

function serializePreferences(): string {
  return [
    "[playback]",
    `gaplessPlayback=${settings.gaplessPlayback}`,
    `defaultVolume=${settings.defaultVolume}`,
    `rememberVolume=${settings.rememberVolume}`,
    `volume=${volume}`,
    "",
    "[appearance]",
    `dynamicAccent=${settings.dynamicAccent}`,
    `visualizerStyle=${settings.visualizerStyle}`,
    `pauseWhenHidden=${settings.pauseWhenHidden}`,
    "",
    "[lyrics]",
    `lyricsEnabled=${settings.lyricsEnabled}`,
    `lyricsStyle=${settings.lyricsStyle}`,
    `autoHideLyrics=${settings.autoHideLyrics}`,
    "",
    "[metadata]",
    `externalMetadata=${settings.externalMetadata}`,
    `fillMissingMetadata=${settings.fillMissingMetadata}`,
    `overwriteMetadata=${settings.overwriteMetadata}`,
    `writeMetadataToFile=${settings.writeMetadataToFile}`,
    "",
  ].join("\n");
}

function saveSettings(): void {
  void invoke("write_preferences", { content: serializePreferences() }).catch(() => {});
}

async function loadPreferences(): Promise<void> {
  try {
    const raw = await invoke<string | null>("read_preferences");
    if (!raw) return;
    const data = parseIni(raw);
    const overwriteMetadata = data.overwriteMetadata === "true";
    const parsedDefault = Number(data.defaultVolume);
    settings.gaplessPlayback = data.gaplessPlayback !== "false";
    settings.rememberVolume = data.rememberVolume === "true";
    settings.defaultVolume =
      data.defaultVolume !== undefined && Number.isFinite(parsedDefault)
        ? Math.min(100, Math.max(0, Math.round(parsedDefault)))
        : 80;
    settings.pauseWhenHidden = data.pauseWhenHidden !== "false";
    settings.visualizerStyle = data.visualizerStyle === "card" ? "card" : "behind";
    settings.dynamicAccent = data.dynamicAccent !== "false";
    settings.lyricsEnabled = data.lyricsEnabled !== "false";
    settings.autoHideLyrics = data.autoHideLyrics !== "false";
    settings.lyricsStyle = data.lyricsStyle === "card" ? "card" : "carousel";
    settings.externalMetadata = data.externalMetadata === "true";
    settings.overwriteMetadata = overwriteMetadata;
    settings.fillMissingMetadata =
      data.fillMissingMetadata !== undefined ? data.fillMissingMetadata === "true" : !overwriteMetadata;
    settings.writeMetadataToFile = data.writeMetadataToFile === "true";
    const savedVol = Number(data.volume);
    if (settings.rememberVolume && data.volume !== undefined && Number.isFinite(savedVol) && savedVol >= 0 && savedVol <= 1) {
      volume = savedVol;
    } else {
      volume = settings.defaultVolume / 100;
    }
    isMuted = volume === 0;
    showVisualizer = settings.visualizerStyle === "behind";
    visualizerActive = showVisualizer;
    applyVolume(false);
    updateSettingsUI();
    syncVisualizerUI();
  } catch {}
}

function settingRow(title: string, desc: string, control: string, id = "", info = ""): string {
  const tip = info ? `<span class="info-tip" tabindex="0">${ICONS.info}<span class="info-tip-bubble">${info}</span></span>` : "";
  return `<div class="setting-row"${id ? ` id="${id}"` : ""}>
    <div class="setting-info">
      <div class="setting-title">${title}${tip}</div>
      <div class="setting-desc">${desc}</div>
    </div>
    ${control}
  </div>`;
}

function toggleSetting(id: string, title: string, desc: string, rowId = "", info = ""): string {
  return settingRow(title, desc, `<button class="toggle" id="${id}" role="switch" aria-label="${title}">
    <span class="toggle-knob"></span>
  </button>`, rowId, info);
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
        <div class="brand" data-tauri-drag-region>
          <span class="brand-icon" data-tauri-drag-region>${ICONS.wave}</span>
          <span data-tauri-drag-region>klight</span>
        </div>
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
          ${settingRow("default volume", "starting volume on launch when not remembered", `<div class="number-input" id="defaultVolumeControl">
            <div class="number-input-field" id="defaultVolumeField">
              <input class="number-input-el" id="defaultVolumeInput" type="text" inputmode="numeric" maxlength="3" aria-label="default volume" />
              <span class="number-input-unit">%</span>
            </div>
            <div class="number-input-arrows">
              <button class="number-input-arrow" id="defaultVolumeUp" type="button" tabindex="-1" aria-label="increase default volume">${ICONS.chevron}</button>
              <button class="number-input-arrow" id="defaultVolumeDown" type="button" tabindex="-1" aria-label="decrease default volume">${ICONS.chevron}</button>
            </div>
          </div>`, "defaultVolumeRow")}
          ${toggleSetting("toggleRememberVolumeBtn", "remember volume", "restore the last selected volume on launch")}

          <div class="settings-heading">appearance</div>

          ${toggleSetting("toggleDynamicAccentBtn", "adaptive accent color", "tint primary elements using the dominant color from album art")}
          ${dropdownSetting("visStyle", "visualizer style", "choose how the audio visualizer is displayed", { behind: "behind art", card: "full card" })}
          ${toggleSetting("togglePauseHiddenBtn", "pause animations when hidden", "pause visual updates when window is not shown on screen")}

          <div class="settings-heading">lyrics</div>

          ${toggleSetting("toggleLyricsEnabledBtn", "lyrics", "fetch and display lyrics from lrclib")}
          ${dropdownSetting("lyricsStyle", "lyrics style", "choose how synced lyrics are displayed", { carousel: "carousel", card: "combined pill" }, "lyricsStyleRow")}
          ${toggleSetting("toggleAutoHideLyricsBtn", "auto-hide unavailable lyrics", "hide lyrics when unavailable and restore them on the next supported song", "autoHideLyricsRow")}

          <div class="settings-heading">metadata</div>

          ${toggleSetting("toggleExternalMetadataBtn", "external metadata", "fetch missing song metadata and artwork online", "", "fetched metadata can occasionally be incorrect due to small differences between music services")}
          ${toggleSetting("toggleFillMissingBtn", "fill in the blanks", "supply missing metadata rather than replacing existing tags", "fillMissingRow")}
          ${toggleSetting("toggleOverwriteMetadataBtn", "replace existing metadata", "overwrite embedded tags with fetched metadata", "overwriteMetadataRow")}
          ${toggleSetting("toggleWriteMetadataBtn", "write metadata to file", "save fetched metadata and artwork to the audio file", "writeMetadataRow")}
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
const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const shell = byId<HTMLDivElement>("shell");
const workspace = byId<HTMLDivElement>("workspace");
const navPill = byId<HTMLSpanElement>("navPill");
const navHomeBtn = byId<HTMLButtonElement>("navHomeBtn");
const navSettingsBtn = byId<HTMLButtonElement>("navSettingsBtn");
const homePage = byId<HTMLElement>("homePage");
const settingsPage = byId<HTMLElement>("settingsPage");
const toggleGaplessBtn = byId<HTMLButtonElement>("toggleGaplessBtn");
const toggleRememberVolumeBtn = byId<HTMLButtonElement>("toggleRememberVolumeBtn");
const defaultVolumeRow = byId<HTMLDivElement>("defaultVolumeRow");
const defaultVolumeField = byId<HTMLDivElement>("defaultVolumeField");
const defaultVolumeInput = byId<HTMLInputElement>("defaultVolumeInput");
const defaultVolumeUp = byId<HTMLButtonElement>("defaultVolumeUp");
const defaultVolumeDown = byId<HTMLButtonElement>("defaultVolumeDown");
const togglePauseHiddenBtn = byId<HTMLButtonElement>("togglePauseHiddenBtn");
const toggleDynamicAccentBtn = byId<HTMLButtonElement>("toggleDynamicAccentBtn");
const visStyleDropdown = byId<HTMLDivElement>("visStyleDropdown");
const visStyleTrigger = byId<HTMLButtonElement>("visStyleTrigger");
const visStyleLabel = byId<HTMLSpanElement>("visStyleLabel");
const visStyleOptions = Array.from(visStyleDropdown.querySelectorAll<HTMLButtonElement>(".dropdown-option"));
const toggleLyricsEnabledBtn = byId<HTMLButtonElement>("toggleLyricsEnabledBtn");
const autoHideLyricsRow = byId<HTMLDivElement>("autoHideLyricsRow");
const toggleAutoHideLyricsBtn = byId<HTMLButtonElement>("toggleAutoHideLyricsBtn");
const lyricsStyleRow = byId<HTMLDivElement>("lyricsStyleRow");
const lyricsStyleDropdown = byId<HTMLDivElement>("lyricsStyleDropdown");
const lyricsStyleTrigger = byId<HTMLButtonElement>("lyricsStyleTrigger");
const lyricsStyleLabel = byId<HTMLSpanElement>("lyricsStyleLabel");
const lyricsStyleOptions = Array.from(lyricsStyleDropdown.querySelectorAll<HTMLButtonElement>(".dropdown-option"));
const toggleExternalMetadataBtn = byId<HTMLButtonElement>("toggleExternalMetadataBtn");
const overwriteMetadataRow = byId<HTMLDivElement>("overwriteMetadataRow");
const toggleOverwriteMetadataBtn = byId<HTMLButtonElement>("toggleOverwriteMetadataBtn");
const fillMissingRow = byId<HTMLDivElement>("fillMissingRow");
const toggleFillMissingBtn = byId<HTMLButtonElement>("toggleFillMissingBtn");
const writeMetadataRow = byId<HTMLDivElement>("writeMetadataRow");
const toggleWriteMetadataBtn = byId<HTMLButtonElement>("toggleWriteMetadataBtn");
const winMinBtn = byId<HTMLButtonElement>("winMinBtn");
const winCloseBtn = byId<HTMLButtonElement>("winCloseBtn");
const importBtn = byId<HTMLButtonElement>("importBtn");
const toggleVisualBtn = byId<HTMLButtonElement>("toggleVisualBtn");
const toggleLyricsBtn = byId<HTMLButtonElement>("toggleLyricsBtn");
const toggleQueueBtn = byId<HTMLButtonElement>("toggleQueueBtn");
const closeQueueBtn = byId<HTMLButtonElement>("closeQueueBtn");
const queueBackdrop = byId<HTMLDivElement>("queueBackdrop");
const tabQueueBtn = byId<HTMLButtonElement>("tabQueueBtn");
const tabRecentBtn = byId<HTMLButtonElement>("tabRecentBtn");
const queueFilesWrap = byId<HTMLDivElement>("queueFilesWrap");
const queueFilesBtn = byId<HTMLButtonElement>("queueFilesBtn");
const queueFilesMenu = byId<HTMLDivElement>("queueFilesMenu");
const menuNextFilesBtn = byId<HTMLButtonElement>("menuNextFilesBtn");
const menuNextFolderBtn = byId<HTMLButtonElement>("menuNextFolderBtn");
const menuAddFilesBtn = byId<HTMLButtonElement>("menuAddFilesBtn");
const menuAddFolderBtn = byId<HTMLButtonElement>("menuAddFolderBtn");
const visualCard = byId<HTMLDivElement>("visualCard");
const artStage = byId<HTMLDivElement>("artStage");
const artImg = byId<HTMLImageElement>("artImg");
const artPlaceholder = byId<HTMLDivElement>("artPlaceholder");
const lyricsStage = byId<HTMLDivElement>("lyricsStage");
const lyricsScroll = byId<HTMLDivElement>("lyricsScroll");
const visualizerDom = byId<HTMLDivElement>("visualizerDom");
const volumeHud = byId<HTMLDivElement>("volumeHud");
const volumeHudFill = byId<HTMLDivElement>("volumeHudFill");
const seekSlider = byId<HTMLInputElement>("seekSlider");
const trackMeta = byId<HTMLDivElement>("trackMeta");
const trackTitleWrap = byId<HTMLDivElement>("trackTitleWrap");
const trackTitle = byId<HTMLSpanElement>("trackTitle");
const trackSubtitleWrap = byId<HTMLDivElement>("trackSubtitleWrap");
const trackSubtitle = byId<HTMLSpanElement>("trackSubtitle");
const currentTimeEl = byId<HTMLSpanElement>("currentTime");
const durationTimeEl = byId<HTMLSpanElement>("durationTime");
const shuffleBtn = byId<HTMLButtonElement>("shuffleBtn");
const prevBtn = byId<HTMLButtonElement>("prevBtn");
const playBtn = byId<HTMLButtonElement>("playBtn");
const nextBtn = byId<HTMLButtonElement>("nextBtn");
const repeatBtn = byId<HTMLButtonElement>("repeatBtn");
const repeatBadge = byId<HTMLSpanElement>("repeatBadge");
const queueCount = byId<HTMLSpanElement>("queueCount");
const recentCount = byId<HTMLSpanElement>("recentCount");
const queuePanel = workspace.querySelector(".queue-panel") as HTMLElement;
const queueList = byId<HTMLDivElement>("queueList");
const queueDropPill = byId<HTMLDivElement>("queueDropPill");
const clearBtn = byId<HTMLButtonElement>("clearBtn");
const dropOverlay = byId<HTMLDivElement>("dropOverlay");
const dropZoneNext = byId<HTMLDivElement>("dropZoneNext");
const dropZoneQueue = byId<HTMLDivElement>("dropZoneQueue");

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
let volume = settings.defaultVolume / 100;
let isMuted = volume === 0;
let isQueueOpen = false;
let isFilesMenuOpen = false;
let isVisStyleMenuOpen = false;
let isLyricsStyleMenuOpen = false;
let lastRenderedPaths = new Set<string>();
let showVisualizer = settings.visualizerStyle === "behind";
let showLyrics = false;
let lyricsAutoHidden = false;
let lyricsBeforeCardWave = false;
let lyricsRequestId = 0;
let activeLyricIndex = -1;
let currentSyncedLines: LyricsLine[] = [];
let lyricsSwitchTimer = 0;
const lyricsCache = new Map<string, LyricsData | null>();
let metadataRequestId = 0;
const metadataCache = new Map<string, ExternalMetadata | null>();
interface PendingMetadataWrite {
  path: string;
  title: string | null;
  artist: string | null;
  album: string | null;
  artworkBase64: string | null;
  artworkMime: string | null;
}
const pendingMetadataWrites = new Map<string, PendingMetadataWrite>();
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

function applyVolume(persist = true): void {
  const effective = isMuted ? 0 : volume;
  activeAudio.volume = effective;
  standbyAudio.volume = effective;
  volumeHudFill.style.setProperty("--vol", `${Math.round(effective * 100)}%`);
  if (persist && settings.rememberVolume) {
    saveSettings();
  }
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

function syncDefaultVolumeInput(): void {
  defaultVolumeInput.value = String(settings.defaultVolume);
  defaultVolumeInput.style.width = `${Math.max(1, defaultVolumeInput.value.length)}ch`;
}

function updateSettingsUI(): void {
  setToggleUI(toggleGaplessBtn, settings.gaplessPlayback);
  setToggleUI(toggleRememberVolumeBtn, settings.rememberVolume);
  defaultVolumeRow.hidden = settings.rememberVolume;
  if (document.activeElement !== defaultVolumeInput) syncDefaultVolumeInput();
  setToggleUI(togglePauseHiddenBtn, settings.pauseWhenHidden);
  setToggleUI(toggleDynamicAccentBtn, settings.dynamicAccent);
  setToggleUI(toggleLyricsEnabledBtn, settings.lyricsEnabled);
  setToggleUI(toggleAutoHideLyricsBtn, settings.autoHideLyrics);
  updateDropdownSelection(visStyleOptions, visStyleLabel, settings.visualizerStyle);
  toggleLyricsBtn.hidden = !settings.lyricsEnabled;
  lyricsStyleRow.hidden = !settings.lyricsEnabled;
  autoHideLyricsRow.hidden = !settings.lyricsEnabled;
  updateDropdownSelection(lyricsStyleOptions, lyricsStyleLabel, settings.lyricsStyle);
  setToggleUI(toggleExternalMetadataBtn, settings.externalMetadata);
  setToggleUI(toggleOverwriteMetadataBtn, settings.overwriteMetadata);
  setToggleUI(toggleFillMissingBtn, settings.fillMissingMetadata);
  setToggleUI(toggleWriteMetadataBtn, settings.writeMetadataToFile);
  overwriteMetadataRow.hidden = !settings.externalMetadata;
  fillMissingRow.hidden = !settings.externalMetadata;
  writeMetadataRow.hidden = !settings.externalMetadata;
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

function hasCarouselLyrics(): boolean {
  return settings.lyricsEnabled && settings.lyricsStyle === "carousel" && currentSyncedLines.length > 0;
}

function isCarouselActive(): boolean {
  return showLyrics && hasCarouselLyrics();
}

let dragTargetMode: "next" | "queue" = "queue";
let queueDropIndex: number | null = null;
let dragAutoScrollDir: -1 | 0 | 1 = 0;
let dragAutoScrollRaf: number | null = null;
const queueDropIndicator = document.createElement("div");
queueDropIndicator.className = "queue-drop-indicator";
queueDropIndicator.hidden = true;

function isCarouselWaveActive(): boolean {
  return showLyrics && settings.visualizerStyle === "behind";
}

function updateVisualizerLoop(): void {
  window.clearTimeout(visualizerHideTimer);
  if (showVisualizer && !(showLyrics && !hasCarouselLyrics())) {
    visualizerActive = true;
    ensureAnimLoop();
  } else {
    visualizerHideTimer = window.setTimeout(() => {
      visualizerActive = false;
    }, 450);
  }
}

function syncLyricsUI(): void {
  const hasCarousel = hasCarouselLyrics();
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
  if (lines.length > 0 && lines[0].time >= 2) {
    if (lines[0].text) {
      lines.unshift({ time: 0, text: "" });
    } else {
      lines[0].time = 0;
    }
  }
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
  syncLyricsUI();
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

function refreshCarouselOffsets(): void {
  if (isCarouselActive()) updateCarouselOffsets(Math.max(0, activeLyricIndex));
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
  if (!data || data.instrumental || (!data.synced?.length && !data.plain)) {
    renderLyricsStatus(data?.instrumental ? "instrumental" : "no lyrics found");
    return;
  }
  activeLyricIndex = -1;
  currentSyncedLines = [];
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
  } else if (data.plain) {
    for (const line of data.plain.split(/\r?\n/)) {
      const div = document.createElement("div");
      div.className = "lyric-line plain";
      div.textContent = line || "\u00a0";
      fragment.append(div);
    }
  }
  lyricsScroll.replaceChildren(fragment);
  syncLyricsUI();
  if (currentSyncedLines.length > 0) {
    refreshCarouselOffsets();
    syncActiveLyric(activeAudio.currentTime, true);
  }
}

function loadLyricsForCurrent(fromTrackChange = false): void {
  if (!settings.lyricsEnabled || (!showLyrics && !lyricsAutoHidden)) return;
  if (currentIndex < 0 || currentIndex >= tracks.length) {
    if (showLyrics) renderLyricsStatus("no track selected");
    return;
  }
  const track = tracks[currentIndex];
  const reqId = ++lyricsRequestId;
  if (showLyrics && !lyricsCache.has(track.path)) {
    renderLyricsStatus("loading lyrics...");
  }
  fetchLyrics(track).then((data) => {
    if (reqId !== lyricsRequestId || (!showLyrics && !lyricsAutoHidden) || !settings.lyricsEnabled) return;
    const hasLyrics = Boolean(data && !data.instrumental && (data.synced?.length || data.plain));
    if (settings.autoHideLyrics && !hasLyrics && fromTrackChange) {
      showLyrics = false;
      lyricsAutoHidden = true;
      activeLyricIndex = -1;
      currentSyncedLines = [];
      syncLyricsUI();
      return;
    }
    if (hasLyrics && lyricsAutoHidden) {
      showLyrics = true;
      lyricsAutoHidden = false;
      if (settings.visualizerStyle === "card" && showVisualizer) {
        if (settings.lyricsStyle === "carousel" && data?.synced?.length) {
          setVisualizerStyle("behind");
        } else {
          showVisualizer = false;
          syncVisualizerUI();
        }
      }
    }
    renderLyrics(data);
  });
}

function cleanSearchQuery(raw: string): string {
  let normalized = raw.replace(/\.[a-z0-9]{2,5}$/i, "");
  const parts = normalized.split(/\s+-\s+/);
  if (parts.length >= 2) {
    const left = parts[0].trim().toLowerCase();
    const right = parts.slice(1).join(" ").trim();
    if (left && right.toLowerCase().startsWith(left)) {
      normalized = right;
    }
  }
  return normalized
    .replace(/^\d+[\s._-]+/, "")
    .replace(/[\[(][^\])]*(official|video|audio|lyrics?|hd|hq|remaster(ed)?|explicit|clean|visualizer|mv|live|feat\.?|ft\.?)[^\])]*[\])]/gi, " ")
    .replace(/\b(feat\.?|ft\.?)\b.*/gi, " ")
    .replace(/[_]+/g, " ")
    .replace(/\s*-\s*/g, " ")
    .replace(/[^\p{L}\p{N}\s'&]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .split(/\s+/)
    .filter((t) => t.length > 0);
}

function scoreMatch(query: string, title: string, artist: string, candidateDur?: number, trackDur?: number): number | null {
  const qTokens = tokenize(query);
  if (qTokens.length === 0) return null;
  const targetTokens = new Set(tokenize(`${title} ${artist}`));
  const titleTokens = tokenize(title);
  let matched = 0;
  for (const tok of qTokens) {
    if (targetTokens.has(tok)) matched += 1;
  }
  const queryRatio = matched / qTokens.length;
  const qSet = new Set(qTokens);
  let titleMatched = 0;
  for (const tok of titleTokens) {
    if (qSet.has(tok)) titleMatched += 1;
  }
  const titleRatio = titleTokens.length > 0 ? titleMatched / titleTokens.length : 0;
  if (!(matched >= 1 && queryRatio >= 0.6) && !(titleRatio >= 0.8 && (qTokens.length < 2 || matched >= 2))) return null;
  let score = queryRatio * 0.6 + titleRatio * 0.4;
  if (trackDur && candidateDur && trackDur > 0 && candidateDur > 0) {
    const diff = Math.abs(trackDur - candidateDur);
    if (diff <= 4) score += 0.3;
    else if (diff <= 10) score += 0.15;
    else if (diff > 25) score -= 0.35;
  }
  return score;
}

function formatSubtitle(artist: string | null | undefined, album: string | null | undefined): string {
  if (artist && album) return `${artist} — ${album}`;
  return artist || album || "(no artist found)";
}

async function fetchArtworkData(url: string, fallbackUrl?: string | null): Promise<string | null> {
  const tryUrl = async (target: string): Promise<string | null> => {
    try {
      const res = await fetch(target);
      if (!res.ok) return null;
      const blob = await res.blob();
      return await new Promise<string | null>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  };
  const primary = await tryUrl(url);
  if (primary) return primary;
  return (fallbackUrl && fallbackUrl !== url ? await tryUrl(fallbackUrl) : null) || url;
}

interface RawMetaMatch {
  title: string;
  artist: string;
  album: string | null;
  artworkUrl: string | null;
  artworkFallbackUrl?: string | null;
}

function bestMetadataMatch<T>(items: T[], rank: (item: T) => { score: number; match: () => RawMetaMatch } | null): RawMetaMatch | null {
  let best: RawMetaMatch | null = null;
  let bestScore = -1;
  for (const item of items) {
    const candidate = rank(item);
    if (candidate && candidate.score > bestScore) {
      bestScore = candidate.score;
      best = candidate.match();
    }
  }
  return bestScore >= 0.45 ? best : null;
}

async function searchItunes(term: string, durationSec?: number): Promise<RawMetaMatch | null> {
  try {
    const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=10`);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      results?: { trackName?: string; artistName?: string; collectionName?: string; artworkUrl100?: string; trackTimeMillis?: number; trackCount?: number }[];
    };
    const results = data.results;
    if (!Array.isArray(results)) return null;
    return bestMetadataMatch(results, (item) => {
      const title = item.trackName?.trim();
      const artist = item.artistName?.trim();
      if (!title || !artist) return null;
      const dur = item.trackTimeMillis ? item.trackTimeMillis / 1000 : undefined;
      let score = scoreMatch(term, title, artist, dur, durationSec);
      if (score === null) return null;
      const colName = item.collectionName?.trim() || "";
      const isSingleOrEp = /-\s*(single|ep)\b/i.test(colName) || (item.trackCount !== undefined && item.trackCount <= 3);
      if (isSingleOrEp) score -= 0.2;
      else if (item.trackCount !== undefined && item.trackCount >= 5) score += 0.15;
      return {
        score,
        match: () => ({
          title,
          artist,
          album: colName || null,
          artworkUrl: item.artworkUrl100 ? item.artworkUrl100.replace(/100x100bb/i, "600x600bb") : null,
          artworkFallbackUrl: item.artworkUrl100 ?? null,
        }),
      };
    });
  } catch {
    return null;
  }
}

let jsonpSeq = 0;

function fetchJsonp<T>(url: string): Promise<T | null> {
  return new Promise((resolve) => {
    const cbName = `__klightJsonp_${++jsonpSeq}`;
    const script = document.createElement("script");
    const win = window as unknown as Record<string, unknown>;
    let done = false;
    const finish = (value: T | null): void => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      script.remove();
      delete win[cbName];
      resolve(value);
    };
    const timer = window.setTimeout(() => finish(null), 8000);
    win[cbName] = (data: T) => finish(data);
    script.onerror = () => finish(null);
    script.src = `${url}&output=jsonp&callback=${cbName}`;
    document.head.append(script);
  });
}

async function searchDeezer(term: string, durationSec?: number): Promise<RawMetaMatch | null> {
  const data = await fetchJsonp<{
    data?: {
      title?: string;
      duration?: number;
      artist?: { name?: string };
      album?: { title?: string; cover_xl?: string; cover_big?: string; cover_medium?: string };
    }[];
  }>(`https://api.deezer.com/search?q=${encodeURIComponent(term)}&limit=10`);
  if (!Array.isArray(data?.data)) return null;
  return bestMetadataMatch(data.data, (item) => {
    const title = item.title?.trim();
    const artist = item.artist?.name?.trim();
    if (!title || !artist) return null;
    let score = scoreMatch(term, title, artist, item.duration, durationSec);
    if (score === null) return null;
    const album = item.album?.title?.trim() || null;
    if (album) {
      if (/-\s*(single|ep)\b/i.test(album)) score -= 0.2;
      else if (album.toLowerCase() !== title.toLowerCase()) score += 0.15;
    }
    return {
      score,
      match: () => ({
        title,
        artist,
        album,
        artworkUrl: item.album?.cover_xl || item.album?.cover_big || null,
        artworkFallbackUrl: item.album?.cover_big || item.album?.cover_medium || null,
      }),
    };
  });
}

async function searchItunesArtwork(artist: string, title: string, album: string | null, durationSec?: number): Promise<RawMetaMatch | null> {
  const byTrack = await searchItunes(cleanSearchQuery(`${artist} ${title}`), durationSec);
  if (byTrack?.artworkUrl) return byTrack;
  if (!album) return byTrack;
  try {
    const albumTerm = cleanSearchQuery(`${artist} ${album}`);
    const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(albumTerm)}&media=music&entity=album&limit=5`);
    if (!res.ok) return byTrack;
    const data = (await res.json()) as {
      results?: { collectionName?: string; artistName?: string; artworkUrl100?: string }[];
    };
    const results = data.results;
    if (!Array.isArray(results)) return byTrack;
    for (const item of results) {
      const colName = item.collectionName?.trim();
      const artName = item.artistName?.trim();
      if (!colName || !artName || !item.artworkUrl100) continue;
      if (scoreMatch(albumTerm, colName, artName) === null) continue;
      return {
        title,
        artist,
        album,
        artworkUrl: item.artworkUrl100.replace(/100x100bb/i, "600x600bb"),
        artworkFallbackUrl: item.artworkUrl100,
      };
    }
  } catch {}
  return byTrack;
}

async function fetchExternalMetadata(track: Track): Promise<ExternalMetadata | null> {
  if (metadataCache.has(track.path)) return metadataCache.get(track.path)!;
  const query = track.artist ? cleanSearchQuery(`${track.artist} ${track.title}`) : cleanSearchQuery(track.title);
  if (query.length < 2) {
    metadataCache.set(track.path, null);
    return null;
  }
  const durationSec = Number.isFinite(activeAudio.duration) && activeAudio.duration > 0 ? activeAudio.duration : undefined;
  let match = (await searchItunes(query, durationSec)) ?? (await searchDeezer(query, durationSec));
  if (!match) {
    try {
      const res = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(query)}`);
      if (res.ok) {
        const items = (await res.json()) as { trackName?: string; artistName?: string; albumName?: string; duration?: number }[];
        if (Array.isArray(items)) {
          const bestLrc = bestMetadataMatch(items, (item) => {
            const title = item.trackName?.trim();
            const artist = item.artistName?.trim();
            if (!title || !artist) return null;
            const score = scoreMatch(query, title, artist, item.duration, durationSec);
            if (score === null) return null;
            return { score, match: () => ({ title, artist, album: item.albumName?.trim() || null, artworkUrl: null }) };
          });
          if (bestLrc) {
            const itunesMatch = await searchItunesArtwork(bestLrc.artist, bestLrc.title, bestLrc.album, durationSec);
            match = itunesMatch?.artworkUrl
              ? itunesMatch
              : (await searchDeezer(cleanSearchQuery(`${bestLrc.artist} ${bestLrc.title}`), durationSec)) ?? itunesMatch ?? bestLrc;
          }
        }
      }
    } catch {}
  }
  if (!match) {
    metadataCache.set(track.path, null);
    return null;
  }
  const artworkData = match.artworkUrl ? await fetchArtworkData(match.artworkUrl, match.artworkFallbackUrl) : null;
  const result: ExternalMetadata = {
    title: match.title,
    artist: match.artist,
    album: match.album,
    artworkData,
  };
  metadataCache.set(track.path, result);
  return result;
}

function setMetadataFetching(metaFetching: boolean, artFetching = metaFetching): void {
  trackMeta.classList.toggle("fetching-meta", metaFetching);
  artStage.classList.toggle("fetching-meta", artFetching);
}

function flushPendingMetadataWrite(path: string): void {
  const pending = pendingMetadataWrites.get(path);
  if (!pending) return;
  pendingMetadataWrites.delete(path);
  invoke("write_track_metadata", { ...pending }).catch(() => {});
}

async function fetchExternalMetadataForCurrent(): Promise<void> {
  if (!settings.externalMetadata || (!settings.overwriteMetadata && !settings.fillMissingMetadata) || currentIndex < 0 || currentIndex >= tracks.length) return;
  const track = tracks[currentIndex];
  const reqId = ++metadataRequestId;
  const isCurrent = () => reqId === metadataRequestId && settings.externalMetadata && tracks[currentIndex]?.path === track.path;
  const uncached = !metadataCache.has(track.path);
  const metaFetching = uncached && (settings.overwriteMetadata || (!track.artist && !track.album));
  const artFetching = uncached && (settings.overwriteMetadata || !artCache.get(track.path));
  if (metaFetching || artFetching) setMetadataFetching(metaFetching, artFetching);
  let existingArt: string | null = null;
  let meta: ExternalMetadata | null = null;
  try {
    existingArt = await getTrackArt(track.path);
    if (!isCurrent() || (!settings.overwriteMetadata && track.artist && track.album && existingArt)) return;
    meta = await fetchExternalMetadata(track);
  } finally {
    if (reqId === metadataRequestId) setMetadataFetching(false);
  }
  if (!meta || !isCurrent()) return;

  const nextTitle = settings.overwriteMetadata || !track.artist ? meta.title : track.title;
  const nextArtist = settings.overwriteMetadata || !track.artist ? meta.artist : track.artist;
  const nextAlbum = settings.overwriteMetadata || !track.album ? (meta.album ?? track.album ?? null) : track.album;

  const textChanged = nextTitle !== track.title || nextArtist !== track.artist || nextAlbum !== track.album;
  const artChanged = Boolean(meta.artworkData && (settings.overwriteMetadata || !existingArt));
  if (textChanged) {
    track.title = nextTitle;
    track.artist = nextArtist;
    track.album = nextAlbum;
    track.subtitle = formatSubtitle(track.artist, track.album);
  }
  if (artChanged) artCache.set(track.path, meta.artworkData);
  if (textChanged) setTrackMeta(track.title, track.subtitle);
  if (artChanged) applyArtTransition(meta.artworkData);
  if (textChanged || artChanged) renderQueue();
  if (textChanged && settings.lyricsEnabled && (showLyrics || lyricsAutoHidden)) {
    lyricsCache.delete(track.path);
    loadLyricsForCurrent(true);
  }
  if (settings.writeMetadataToFile && (textChanged || artChanged)) {
    const artwork = artChanged && meta.artworkData ? /^data:([^;]+);base64,(.+)$/.exec(meta.artworkData) : null;
    pendingMetadataWrites.set(track.path, {
      path: track.path,
      title: textChanged ? track.title : null,
      artist: textChanged ? track.artist ?? null : null,
      album: textChanged ? track.album ?? null : null,
      artworkBase64: artwork?.[2] ?? null,
      artworkMime: artwork?.[1] ?? null,
    });
  }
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
    for (const anim of marqueeAnims.values()) anim.pause();
  } else {
    ensureAnimLoop();
    for (const anim of marqueeAnims.values()) anim.play();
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
    requestAnimationFrame(refreshCarouselOffsets);
  } else {
    requestAnimationFrame(() => {
      positionDropdown(visStyleDropdown);
      positionDropdown(lyricsStyleDropdown);
    });
  }
}

const marqueeAnims = new Map<HTMLElement, Animation>();

function updateMarquee(container: HTMLElement, inner: HTMLElement): void {
  marqueeAnims.get(inner)?.cancel();
  marqueeAnims.delete(inner);
  container.classList.remove("is-scrolling");
  void inner.offsetWidth;
  const overflow = Math.ceil(
    inner.getBoundingClientRect().width - container.getBoundingClientRect().width
  );
  if (overflow > 0) {
    const startPause = 1.3;
    const scrollTime = overflow / 26;
    const endPause = 3;
    const fadeTime = 0.26;
    const total = startPause + scrollTime + endPause + fadeTime * 2;
    const oStart = startPause / total;
    const oEnd = (startPause + scrollTime) / total;
    const oFadeOutStart = (startPause + scrollTime + endPause) / total;
    const oFadeOutEnd = (startPause + scrollTime + endPause + fadeTime) / total;
    const oReset = Math.min(1, oFadeOutEnd + 0.0001);
    const anim = inner.animate(
      [
        { offset: 0, transform: "translateX(0px)", opacity: 1 },
        { offset: oStart, transform: "translateX(0px)", opacity: 1 },
        { offset: oEnd, transform: `translateX(-${overflow}px)`, opacity: 1 },
        { offset: oFadeOutStart, transform: `translateX(-${overflow}px)`, opacity: 1 },
        { offset: oFadeOutEnd, transform: `translateX(-${overflow}px)`, opacity: 0 },
        { offset: oReset, transform: "translateX(0px)", opacity: 0 },
        { offset: 1, transform: "translateX(0px)", opacity: 1 },
      ],
      { duration: total * 1000, iterations: Infinity, easing: "linear" }
    );
    container.classList.add("is-scrolling");
    marqueeAnims.set(inner, anim);
    if (isAnimationPaused()) anim.pause();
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
    img.crossOrigin = "anonymous";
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
  for (const audio of [activeAudio, standbyAudio]) {
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
  }
  preloadedPath = null;
  currentIndex = -1;
  seekProgress = 0;
  updateSeekUI();
  updatePlayState(false);
  currentTimeEl.textContent = "0:00";
  durationTimeEl.textContent = "0:00";
  setTrackMeta("no track selected", "import a track or drop audio here");
  artRequestId += 1;
  setMetadataFetching(false);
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
  loadLyricsForCurrent(true);
  void fetchExternalMetadataForCurrent();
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
  oldAudio.removeAttribute("src");
  oldAudio.load();
  activeAudio = newAudio;
  standbyAudio = oldAudio;
  preloadedPath = null;

  const finished = tracks[currentIndex];
  archiveTrack(finished);
  tracks.splice(currentIndex, 1);
  currentIndex = nextIdx > currentIndex ? nextIdx - 1 : nextIdx;

  flushPendingMetadataWrite(finished.path);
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

function advanceToTrack(targetIndex: number, clearSkipped = false): void {
  if (targetIndex < 0 || targetIndex >= tracks.length) return;
  if (clearSkipped && targetIndex > currentIndex) {
    const skipped = tracks.splice(0, targetIndex);
    for (const track of skipped) {
      archiveTrack(track);
    }
    loadTrack(0, true);
    return;
  }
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

function restartTrack(): void {
  activeAudio.currentTime = 0;
  seekProgress = 0;
  updateSeekUI();
}

function playNext(fromEnded = false): void {
  if (tracks.length === 0) return;
  if (tracks.length === 1 && currentIndex === 0) {
    if (repeatMode === "off") {
      const finished = tracks[0];
      archiveTrack(finished);
      tracks.splice(0, 1);
      resetEmptyPlayer();
      if (fromEnded) flushPendingMetadataWrite(finished.path);
      renderQueue();
      return;
    }
    restartTrack();
    playAudio();
    return;
  }
  if (fromEnded && performGaplessSwap()) {
    return;
  }
  const idx = pickNextCandidate(fromEnded);
  if (idx === -1) {
    const finished = currentIndex >= 0 && currentIndex < tracks.length ? tracks[currentIndex] : null;
    if (finished) {
      archiveTrack(finished);
      tracks.splice(currentIndex, 1);
    }
    resetEmptyPlayer();
    if (fromEnded && finished) flushPendingMetadataWrite(finished.path);
    renderQueue();
    return;
  }
  const finished = fromEnded && currentIndex >= 0 && currentIndex < tracks.length ? tracks[currentIndex] : null;
  advanceToTrack(idx);
  if (finished) flushPendingMetadataWrite(finished.path);
}

function playPrev(): void {
  if (activeAudio.currentTime > 3) {
    restartTrack();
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
    restartTrack();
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

  const isQueue = activeQueueTab === "queue";
  const list = isQueue ? tracks : recentTracks;
  clearBtn.disabled = list.length === 0 || (isQueue && list.length === 1 && currentIndex === 0);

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
    const isCurrent = isQueue && idx === currentIndex;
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
          advanceToTrack(idx, true);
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
      restartTrack();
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

function bindSettingToggle(btn: HTMLButtonElement, key: Exclude<keyof Settings, "visualizerStyle" | "lyricsStyle" | "defaultVolume">, onChange?: () => void): void {
  btn.addEventListener("click", () => {
    settings[key] = !settings[key];
    saveSettings();
    updateSettingsUI();
    onChange?.();
  });
}

bindSettingToggle(toggleGaplessBtn, "gaplessPlayback", preloadNextTrack);
bindSettingToggle(toggleRememberVolumeBtn, "rememberVolume", () => {
  if (settings.rememberVolume) applyVolume();
});

function commitDefaultVolume(raw: number): void {
  settings.defaultVolume = Math.min(100, Math.max(0, Math.round(raw)));
  saveSettings();
  syncDefaultVolumeInput();
}

defaultVolumeField.addEventListener("click", () => defaultVolumeInput.focus());
defaultVolumeInput.addEventListener("input", () => {
  defaultVolumeInput.value = defaultVolumeInput.value.replace(/\D/g, "");
  defaultVolumeInput.style.width = `${Math.max(1, defaultVolumeInput.value.length)}ch`;
});
defaultVolumeInput.addEventListener("blur", () => {
  if (defaultVolumeInput.value === "") {
    syncDefaultVolumeInput();
  } else {
    commitDefaultVolume(Number(defaultVolumeInput.value));
  }
});
defaultVolumeInput.addEventListener("keydown", (ev) => {
  if (ev.key === "Enter") {
    defaultVolumeInput.blur();
  } else if (ev.key === "ArrowUp") {
    ev.preventDefault();
    commitDefaultVolume(settings.defaultVolume + 1);
  } else if (ev.key === "ArrowDown") {
    ev.preventDefault();
    commitDefaultVolume(settings.defaultVolume - 1);
  }
});
defaultVolumeUp.addEventListener("click", () => commitDefaultVolume(settings.defaultVolume + 1));
defaultVolumeDown.addEventListener("click", () => commitDefaultVolume(settings.defaultVolume - 1));
defaultVolumeUp.parentElement!.addEventListener(
  "wheel",
  (ev) => {
    ev.preventDefault();
    commitDefaultVolume(settings.defaultVolume + (ev.deltaY < 0 ? 1 : -1));
  },
  { passive: false }
);
bindSettingToggle(togglePauseHiddenBtn, "pauseWhenHidden", syncAnimationPause);
bindSettingToggle(toggleDynamicAccentBtn, "dynamicAccent", () => updateAccentColor(currentArtData));
bindSettingToggle(toggleAutoHideLyricsBtn, "autoHideLyrics", () => {
  if (!settings.autoHideLyrics) lyricsAutoHidden = false;
});

toggleLyricsEnabledBtn.addEventListener("click", () => {
  settings.lyricsEnabled = !settings.lyricsEnabled;
  saveSettings();
  if (!settings.lyricsEnabled) {
    showLyrics = false;
    lyricsAutoHidden = false;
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

bindSettingToggle(toggleExternalMetadataBtn, "externalMetadata", () => {
  if (!settings.externalMetadata) {
    metadataRequestId += 1;
    metadataCache.clear();
    setMetadataFetching(false);
  } else {
    void fetchExternalMetadataForCurrent();
  }
});

bindSettingToggle(toggleOverwriteMetadataBtn, "overwriteMetadata", () => {
  if (settings.overwriteMetadata) settings.fillMissingMetadata = false;
  saveSettings();
  updateSettingsUI();
  metadataCache.clear();
  if (settings.externalMetadata) {
    void fetchExternalMetadataForCurrent();
  }
});

bindSettingToggle(toggleFillMissingBtn, "fillMissingMetadata", () => {
  if (settings.fillMissingMetadata) settings.overwriteMetadata = false;
  saveSettings();
  updateSettingsUI();
  metadataCache.clear();
  if (settings.externalMetadata) {
    void fetchExternalMetadataForCurrent();
  }
});

bindSettingToggle(toggleWriteMetadataBtn, "writeMetadataToFile");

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
  if (showLyrics && currentSyncedLines.length > 0) {
    window.clearTimeout(lyricsSwitchTimer);
    lyricsScroll.classList.add("lyrics-switching");
    lyricsSwitchTimer = window.setTimeout(() => {
      settings.lyricsStyle = style;
      saveSettings();
      updateSettingsUI();
      syncLyricsUI();
      if (isCarouselActive()) {
        refreshCarouselOffsets();
      } else {
        const idx = activeLyricIndex;
        activeLyricIndex = -1;
        syncActiveLyric(activeAudio.currentTime, true);
        if (activeLyricIndex === -1 && idx >= 0) {
          activeLyricIndex = idx;
        }
      }
      void lyricsScroll.offsetWidth;
      lyricsScroll.classList.remove("lyrics-switching");
    }, 140);
  } else {
    settings.lyricsStyle = style;
    saveSettings();
    updateSettingsUI();
    syncLyricsUI();
  }
}

importBtn.addEventListener("click", () => void handleImport());
toggleVisualBtn.addEventListener("click", () => {
  if (lyricsBeforeCardWave || (settings.visualizerStyle === "card" && showVisualizer)) {
    lyricsBeforeCardWave = false;
    showLyrics = false;
    lyricsAutoHidden = false;
    showVisualizer = true;
    setVisualizerStyle("behind");
  } else if (showLyrics && settings.visualizerStyle === "card") {
    showLyrics = false;
    lyricsAutoHidden = false;
    showVisualizer = true;
    syncVisualizerUI();
  } else {
    showVisualizer = !showVisualizer;
    syncVisualizerUI();
  }
});
toggleVisualBtn.addEventListener("contextmenu", (ev) => {
  ev.preventDefault();
  if (toggleVisualBtn.classList.contains("style-cycling") || !showVisualizer) return;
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
  lyricsAutoHidden = false;
  if (showLyrics && settings.visualizerStyle === "card") {
    if (showVisualizer && settings.lyricsStyle === "carousel") {
      setVisualizerStyle("behind");
    } else {
      showVisualizer = false;
      syncVisualizerUI();
    }
  } else {
    syncVisualizerUI();
  }
  if (showLyrics) {
    loadLyricsForCurrent(false);
  }
});
toggleLyricsBtn.addEventListener("contextmenu", (ev) => {
  ev.preventDefault();
  if (
    !settings.lyricsEnabled ||
    !showLyrics ||
    currentSyncedLines.length === 0 ||
    toggleLyricsBtn.classList.contains("style-cycling") ||
    lyricsScroll.classList.contains("lyrics-switching")
  ) return;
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
  if (ev.altKey && ev.key === "F4") return;
  if (/^F([1-9]|1[0-2])$/.test(ev.key) || ev.ctrlKey || ev.metaKey || ev.altKey) {
    ev.preventDefault();
    return;
  }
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
      lyricsAutoHidden = false;
      syncVisualizerUI();
      return;
    }
  }
  const target = ev.target as HTMLElement | null;
  if (target && (target.tagName === "TEXTAREA" || (target.tagName === "INPUT" && ((target as HTMLInputElement).type !== "range" || ev.code !== "Space")))) {
    return;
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
  refreshCarouselOffsets();
});

document.addEventListener("visibilitychange", () => {
  isDocHidden = document.hidden;
  syncAnimationPause();
});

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
  if (dir === 0) {
    if (dragAutoScrollRaf !== null) cancelAnimationFrame(dragAutoScrollRaf);
    dragAutoScrollRaf = null;
  } else if (dragAutoScrollRaf === null) {
    dragAutoScrollRaf = requestAnimationFrame(stepDragAutoScroll);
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
  setDragAutoScroll(0);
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
    let scrollDir: -1 | 0 | 1 = 0;
    if (x >= listRect.left && x <= listRect.right) {
      if (y >= listRect.top && y < listRect.top + 36) scrollDir = -1;
      else if (y > listRect.bottom - 36 && y <= listRect.bottom) scrollDir = 1;
    }
    setDragAutoScroll(scrollDir);
    const items = Array.from(queueList.querySelectorAll<HTMLElement>(".track-item"));
    const before = items.findIndex((item) => {
      const rect = item.getBoundingClientRect();
      return y < rect.top + rect.height / 2;
    });
    const idx = before < 0 ? items.length : before;
    const last = items[items.length - 1];
    const top = before >= 0 ? items[before].offsetTop - 2 : last ? last.offsetTop + last.offsetHeight + 1 : 0;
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
    if (event.payload.type === "enter" || event.payload.type === "over") {
      if (event.payload.type === "enter" && isQueueOpen && activeQueueTab !== "queue") {
        setActiveTab("queue");
      }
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
        addTracks(inspected, !toQueue && insertNext, toQueue ? insertIdx : undefined);
      }
    }
  })
  .catch(() => {});

applyVolume(false);
updateSettingsUI();
syncVisualizerUI();
ensureAnimLoop();
renderQueue();
updateRepeatUI();
refreshMarquees();
void loadPreferences();
