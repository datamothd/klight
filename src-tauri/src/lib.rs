use lofty::config::WriteOptions;
use lofty::file::TaggedFileExt;
use lofty::picture::{MimeType, Picture, PictureType};
use lofty::tag::{Accessor, Tag, TagExt};
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::Manager;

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
            .is_some_and(|ext| {
                AUDIO_EXTENSIONS
                    .iter()
                    .any(|allowed| ext.eq_ignore_ascii_case(allowed))
            })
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

fn collect_audio_files(path: PathBuf, out: &mut Vec<PathBuf>) {
    if path.is_dir() {
        if let Ok(entries) = fs::read_dir(&path) {
            for entry in entries.flatten() {
                collect_audio_files(entry.path(), out);
            }
        }
    } else if is_audio_file(&path) {
        out.push(path);
    }
}

#[tauri::command]
fn scan_folder(folder: String) -> Vec<TrackInfo> {
    let root = PathBuf::from(folder);
    let mut files = Vec::new();
    if root.is_dir() {
        collect_audio_files(root, &mut files);
    }
    files.sort();
    files.into_iter().map(|p| track_from_path(&p)).collect()
}

#[tauri::command]
fn inspect_files(paths: Vec<String>) -> Vec<TrackInfo> {
    let mut files: Vec<PathBuf> = Vec::new();
    for raw in paths {
        collect_audio_files(PathBuf::from(raw), &mut files);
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

fn base64_decode(input: &str) -> Option<Vec<u8>> {
    fn val(b: u8) -> Option<u8> {
        match b {
            b'A'..=b'Z' => Some(b - b'A'),
            b'a'..=b'z' => Some(b - b'a' + 26),
            b'0'..=b'9' => Some(b - b'0' + 52),
            b'+' => Some(62),
            b'/' => Some(63),
            _ => None,
        }
    }
    let bytes: Vec<u8> = input.bytes().filter(|b| !b.is_ascii_whitespace()).collect();
    if bytes.is_empty() || bytes.len() % 4 != 0 {
        return None;
    }
    let mut out = Vec::with_capacity(bytes.len() / 4 * 3);
    for chunk in bytes.chunks(4) {
        let a = val(chunk[0])?;
        let b = val(chunk[1])?;
        out.push((a << 2) | (b >> 4));
        if chunk[2] != b'=' {
            let c = val(chunk[2])?;
            out.push((b << 4) | (c >> 2));
            if chunk[3] != b'=' {
                let d = val(chunk[3])?;
                out.push((c << 6) | d);
            }
        }
    }
    Some(out)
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

#[tauri::command]
fn write_track_metadata(
    path: String,
    title: Option<String>,
    artist: Option<String>,
    album: Option<String>,
    artwork_base64: Option<String>,
    artwork_mime: Option<String>,
) -> Result<(), String> {
    let mut tagged = lofty::read_from_path(&path).map_err(|e| e.to_string())?;
    if tagged.primary_tag().is_none() {
        tagged.insert_tag(Tag::new(tagged.primary_tag_type()));
    }
    let tag = tagged
        .primary_tag_mut()
        .ok_or_else(|| "no writable tag".to_string())?;
    let nonempty = |value: Option<String>| value.filter(|s| !s.trim().is_empty());
    if let Some(t) = nonempty(title) {
        tag.set_title(t);
    }
    if let Some(a) = nonempty(artist) {
        tag.set_artist(a);
    }
    if let Some(al) = nonempty(album) {
        tag.set_album(al);
    }
    if let Some(b64) = artwork_base64 {
        let bytes = base64_decode(&b64).ok_or_else(|| "invalid artwork data".to_string())?;
        let mime = artwork_mime.as_deref().unwrap_or("image/jpeg");
        let pic = Picture::new_unchecked(
            PictureType::CoverFront,
            Some(MimeType::from_str(mime)),
            None,
            bytes,
        );
        if tag.pictures().is_empty() {
            tag.push_picture(pic);
        } else {
            let idx = tag
                .pictures()
                .iter()
                .position(|p| p.pic_type() == PictureType::CoverFront)
                .unwrap_or(0);
            tag.set_picture(idx, pic);
        }
    }
    tag.save_to_path(&path, WriteOptions::default())
        .map_err(|e| e.to_string())
}

fn prefs_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("preferences.ini"))
}

#[tauri::command]
fn read_preferences(app: tauri::AppHandle) -> Option<String> {
    fs::read_to_string(prefs_path(&app).ok()?).ok()
}

#[tauri::command]
fn write_preferences(app: tauri::AppHandle, content: String) -> Result<(), String> {
    fs::write(prefs_path(&app)?, content).map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            scan_folder,
            inspect_files,
            get_track_art,
            write_track_metadata,
            read_preferences,
            write_preferences
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
