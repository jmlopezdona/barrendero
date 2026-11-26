//! Windows: the elevation of the process token and `ShellExecuteExW` with the `runas` verb.
#![allow(unsafe_code)]

use std::os::windows::ffi::OsStrExt;
use std::path::Path;

use windows::Win32::Foundation::{CloseHandle, HANDLE};
use windows::Win32::Security::{GetTokenInformation, TOKEN_ELEVATION, TOKEN_QUERY, TokenElevation};
use windows::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};
use windows::Win32::UI::Shell::{SEE_MASK_NOASYNC, SHELLEXECUTEINFOW, ShellExecuteExW};
use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
use windows::core::{PCWSTR, w};

use crate::permissions::RelaunchError;

/// `ERROR_CANCELLED`: the user declined the UAC prompt.
const ERROR_CANCELLED: u32 = 1223;

/// Whether this process runs elevated. `false` if the token cannot be read.
pub fn is_elevated() -> bool {
    let mut token = HANDLE::default();
    // SAFETY: `GetCurrentProcess` returns a pseudo-handle that needs no closing; `token` is a
    // valid place for the handle `OpenProcessToken` writes, and only query access is asked.
    if unsafe { OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &raw mut token) }.is_err() {
        return false;
    }
    let mut elevation = TOKEN_ELEVATION::default();
    let mut written = 0u32;
    let size = u32::try_from(size_of::<TOKEN_ELEVATION>()).unwrap_or(u32::MAX);
    // SAFETY: `token` was just opened with `TOKEN_QUERY`; `elevation` is a `TOKEN_ELEVATION` of
    // exactly `size` bytes, the buffer `TokenElevation` fills, and `written` outlives the call.
    let read = unsafe {
        GetTokenInformation(
            token,
            TokenElevation,
            Some((&raw mut elevation).cast()),
            size,
            &raw mut written,
        )
    };
    // SAFETY: `token` was opened above and is closed exactly once, here.
    unsafe {
        let _ = CloseHandle(token);
    }
    read.is_ok() && elevation.TokenIsElevated != 0
}

/// Starts `exe` as administrator, waiting only until it has started (or the prompt was
/// declined).
pub fn launch_elevated(exe: &Path) -> Result<(), RelaunchError> {
    let file: Vec<u16> = exe.as_os_str().encode_wide().chain(Some(0)).collect();
    let mut info = SHELLEXECUTEINFOW {
        cbSize: u32::try_from(size_of::<SHELLEXECUTEINFOW>()).unwrap_or(u32::MAX),
        fMask: SEE_MASK_NOASYNC,
        lpVerb: w!("runas"),
        lpFile: PCWSTR(file.as_ptr()),
        nShow: SW_SHOWNORMAL.0,
        ..Default::default()
    };
    // SAFETY: `info` is a fully initialised `SHELLEXECUTEINFOW` with its size in `cbSize`;
    // `lpVerb` is a static wide string and `lpFile` a NUL-terminated path that outlives the
    // call. No window, parameters or directory are passed.
    match unsafe { ShellExecuteExW(&raw mut info) } {
        Ok(()) => Ok(()),
        Err(error) if error.code().0.cast_unsigned() & 0xFFFF == ERROR_CANCELLED => {
            Err(RelaunchError::Cancelled)
        }
        Err(error) => Err(RelaunchError::Failed {
            detail: error.to_string(),
        }),
    }
}
