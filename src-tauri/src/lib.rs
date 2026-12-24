use lofty::file::TaggedFileExt;
use lofty::tag::Accessor;
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};

const AUDIO_EXTENSIONS: [&str; 8] = ["mp3", "wav", "flac", "ogg", "m4a", "aac", "opus", "webm"];

#[derive(Serialize)]
struct TrackInfo {
    path: String,
    title: String,
    subtitle: String,
    artist: Option<String>,
    album: Option<String>,
}

fn is_audio_file(path: &Path) -> bool {
    path.is_file()
        && path
            .extension()
            .and_then(|ext| ext.to_str())
            .is_some_and(|ext| AUDIO_EXTENSIONS.contains(&ext.to_ascii_lowercase().as_str()))
}

fn clean_tag(value: Option<std::borrow::Cow<'_, str>>) -> Option<String> {
    value
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

fn track_from_path(path: &Path) -> TrackInfo {
    let (title, artist, album) = lofty::read_from_path(path)
        .ok()
        .and_then(|tagged| {
            let tag = tagged.primary_tag().or_else(|| tagged.first_tag())?;
            Some((
                clean_tag(tag.title()),
                clean_tag(tag.artist()),
                clean_tag(tag.album()),
            ))
        })
        .unwrap_or_default();
    let title = title.unwrap_or_else(|| {
        path.file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("Unknown")
            .to_string()
    });
    let subtitle = match (artist.as_deref(), album.as_deref()) {
        (Some(a), Some(b)) => format!("{} — {}", a, b),
        (Some(a), None) | (None, Some(a)) => a.to_string(),
        (None, None) => "(no artist found)".to_string(),
    };

    TrackInfo {
        path: path.to_string_lossy().into_owned(),
        title,
        subtitle,
        artist,
        album,
    }
}

fn collect_audio_files(dir: &Path, out: &mut Vec<PathBuf>) {
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };

    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            collect_audio_files(&path, out);
        } else if is_audio_file(&path) {
            out.push(path);
        }
    }
}

#[tauri::command]
fn scan_folder(folder: String) -> Vec<TrackInfo> {
    let root = Path::new(&folder);
    let mut files = Vec::new();
    collect_audio_files(root, &mut files);
    files.sort();
    files.into_iter().map(|p| track_from_path(&p)).collect()
}

#[tauri::command]
fn inspect_files(paths: Vec<String>) -> Vec<TrackInfo> {
    let mut files: Vec<PathBuf> = Vec::new();
    for raw in paths {
        let path = PathBuf::from(raw);
        if path.is_dir() {
            collect_audio_files(&path, &mut files);
        } else if is_audio_file(&path) {
            files.push(path);
        }
    }
    files.into_iter().map(|p| track_from_path(&p)).collect()
}

fn base64_encode(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity((input.len() + 2) / 3 * 4);
    for chunk in input.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = chunk.get(1).copied().unwrap_or_default() as u32;
        let b2 = chunk.get(2).copied().unwrap_or_default() as u32;
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((n >> 18) & 0x3f) as usize] as char);
        out.push(TABLE[((n >> 12) & 0x3f) as usize] as char);
        out.push(if chunk.len() > 1 {
            TABLE[((n >> 6) & 0x3f) as usize] as char
        } else {
            '='
        });
        out.push(if chunk.len() > 2 {
            TABLE[(n & 0x3f) as usize] as char
        } else {
            '='
        });
    }
    out
}

#[tauri::command]
fn get_track_art(path: String) -> Option<String> {
    let tagged = lofty::read_from_path(&path).ok()?;
    let tag = tagged.primary_tag().or_else(|| tagged.first_tag())?;
    let pic = tag.pictures().first()?;
    let mime = pic.mime_type().map(|m| m.as_str()).unwrap_or("image/jpeg");
    Some(format!(
        "data:{};base64,{}",
        mime,
        base64_encode(pic.data())
    ))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            scan_folder,
            inspect_files,
            get_track_art
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
