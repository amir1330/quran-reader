use std::fs;
use std::path::PathBuf;
use tauri::{Emitter, Manager};

fn state_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("app_data_dir error: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("create_dir_all error: {e}"))?;
    Ok(dir.join("reader-state.json"))
}

#[tauri::command]
fn load_reader_state(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let path = state_path(&app)?;
    if !path.exists() {
        return Ok(None);
    }
    fs::read_to_string(path)
        .map(Some)
        .map_err(|e| format!("read error: {e}"))
}

#[tauri::command]
fn save_reader_state(app: tauri::AppHandle, json: String) -> Result<(), String> {
    let path = state_path(&app)?;
    fs::write(path, json).map_err(|e| format!("write error: {e}"))
}

#[cfg(target_os = "linux")]
fn dms_colors_path() -> Option<PathBuf> {
    if let Ok(xdg) = std::env::var("XDG_CACHE_HOME") {
        let p = PathBuf::from(xdg).join("dms").join("dms-colors.json");
        if p.exists() {
            return Some(p);
        }
    }
    if let Ok(home) = std::env::var("HOME") {
        let p = PathBuf::from(home).join(".cache").join("dms").join("dms-colors.json");
        if p.exists() {
            return Some(p);
        }
    }
    None
}

#[tauri::command]
fn read_dms_colors() -> Option<String> {
    #[cfg(target_os = "linux")]
    {
        let path = dms_colors_path()?;
        return fs::read_to_string(path).ok();
    }
    #[cfg(not(target_os = "linux"))]
    {
        None
    }
}

#[cfg(target_os = "linux")]
fn start_dms_theme_watcher(app: &tauri::App) {
    let handle = app.handle().clone();
    std::thread::spawn(move || {
        let mut last_content = String::new();
        loop {
            if let Some(path) = dms_colors_path() {
                if let Ok(content) = fs::read_to_string(&path) {
                    if !content.is_empty() && content != last_content {
                        last_content = content.clone();
                        let _ = handle.emit("dms-theme-changed", content);
                    }
                }
            }
            std::thread::sleep(std::time::Duration::from_millis(800));
        }
    });
}

#[cfg(target_os = "linux")]
#[derive(Clone, serde::Serialize)]
struct PinchPayload {
    phase: &'static str,
    scale: f64,
}

#[cfg(target_os = "linux")]
fn setup_linux_pinch_isolation(app: &tauri::App) {
    use gtk::prelude::WidgetExt;
    use std::cell::Cell;
    use webkit2gtk::WebViewExt;

    if let Some(window) = app.get_webview_window("main") {
        let handle = app.handle().clone();
        let _ = window.with_webview(move |wv| {
            let webview = wv.inner();

            // Keep WebKitGTK's page zoom level strictly locked at 1.0 so chrome/UI never scales
            webview.set_zoom_level(1.0);
            webview.connect_zoom_level_notify(|view| {
                if (view.zoom_level() - 1.0).abs() > 0.001 {
                    view.set_zoom_level(1.0);
                }
            });

            // Intercept native Wayland/GTK touchpad pinch gestures BEFORE WebKitGTK zooms the viewport
            // GdkTouchpadGesturePhase: 0 = Begin, 1 = Update, 2 = End, 3 = Cancel
            let in_pinch = Cell::new(false);
            let handle_for_event = handle.clone();
            webview.connect_event(move |_, event| {
                if event.event_type() == gdk::EventType::TouchpadPinch {
                    if let Some(pinch) = event.downcast_ref::<gdk::EventTouchpadPinch>() {
                        let scale = pinch.scale();
                        match pinch.as_ref().phase {
                            0 => {
                                in_pinch.set(true);
                                let _ = handle_for_event.emit(
                                    "mushaf-pinch",
                                    PinchPayload { phase: "begin", scale: 1.0 },
                                );
                            }
                            1 => {
                                if scale.is_finite() && scale > 0.05 {
                                    if !in_pinch.get() {
                                        in_pinch.set(true);
                                        let _ = handle_for_event.emit(
                                            "mushaf-pinch",
                                            PinchPayload { phase: "begin", scale: 1.0 },
                                        );
                                    }
                                    let _ = handle_for_event.emit(
                                        "mushaf-pinch",
                                        PinchPayload { phase: "update", scale },
                                    );
                                }
                            }
                            _ => {
                                if in_pinch.replace(false) {
                                    let _ = handle_for_event.emit(
                                        "mushaf-pinch",
                                        PinchPayload { phase: "end", scale },
                                    );
                                }
                            }
                        }
                    }
                    return glib::Propagation::Stop;
                }
                glib::Propagation::Proceed
            });
        });
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            #[cfg(target_os = "linux")]
            {
                setup_linux_pinch_isolation(app);
                start_dms_theme_watcher(app);
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load_reader_state,
            save_reader_state,
            read_dms_colors
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
