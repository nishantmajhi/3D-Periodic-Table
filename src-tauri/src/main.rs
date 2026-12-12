// No console window behind the app in a release build.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

// The in-app test suite (`npm run test:app`) sets this to a port number and
// drives the window over WebView2's DevTools protocol on it. WebView2 does
// not always honour WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS once the app passes
// browser arguments of its own (it ignored it on the GitHub Windows runner),
// so the app opens the port itself. Unset, nothing changes.
#[cfg(windows)]
const DEVTOOLS_PORT_ENV: &str = "PERIODIC_TABLE_DEVTOOLS_PORT";

// wry's own default; setting browser arguments replaces it, so keep it.
#[cfg(windows)]
const WRY_DEFAULT_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection";

fn main() {
    #[allow(unused_mut)]
    let mut context = tauri::generate_context!();
    #[cfg(windows)]
    {
        if let Some(port) = std::env::var(DEVTOOLS_PORT_ENV)
            .ok()
            .and_then(|v| v.trim().parse::<u16>().ok())
        {
            for window in &mut context.config_mut().app.windows {
                window.additional_browser_args =
                    Some(format!("{WRY_DEFAULT_ARGS} --remote-debugging-port={port}"));
            }
        }
    }

    tauri::Builder::default()
        .setup(|app| {
            #[cfg(windows)]
            {
                use tauri::Manager;
                if let Some(window) = app.get_webview_window("main") {
                    window.with_webview(|webview| {
                        // Without pinch the app still works, so a failure
                        // here is not worth stopping for.
                        let _ = allow_touchpad_pinch(&webview.controller());
                    })?;
                }
            }
            Ok(())
        })
        .run(context)
        .expect("error while running the 3D Periodic Table");
}

// WebView2 drops a touchpad pinch before the page sees it unless pinch zoom
// is enabled, and wry enables it only together with the Ctrl+/- zoom keys
// (`zoomHotkeysEnabled`), which would let the whole window be zoomed. With
// pinch on, the page receives the pinch as ctrl+wheel events and zooms the
// camera; it cancels them, so the page itself never scales.
#[cfg(windows)]
fn allow_touchpad_pinch(
    controller: &webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Controller,
) -> windows::core::Result<()> {
    use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Settings5;
    use windows::core::Interface;
    unsafe {
        let settings: ICoreWebView2Settings5 = controller.CoreWebView2()?.Settings()?.cast()?;
        settings.SetIsPinchZoomEnabled(true)
    }
}
