//! The Recycle Bin on Windows: `IFileOperation` with recycling on, one operation per item, on a
//! thread of its own with COM in a single-threaded apartment.
//!
//! `FOF_ALLOWUNDO | FOF_NOCONFIRMATION` alone deletes **for good, without asking**, when the
//! item cannot be recycled (a drive without a Recycle Bin, the Recycle Bin turned off for that
//! drive, an item too large for it). A progress sink watches `PreDeleteItem`: if its flags do not
//! say the item will be recycled (`TSF_DELETE_RECYCLE_IF_POSSIBLE`), it cancels the operation
//! before anything is deleted, and the item fails with «no Trash» (D3).
//!
//! The same sink keeps where the item went (`psiNewlyCreated` of `PostDeleteItem`:
//! `C:\$Recycle.Bin\<SID>\$RXXXXXX.ext`), to undo it (add-undo-delete, D1). Undoing moves that
//! `$R…` back with `MoveFileExW` without `MOVEFILE_REPLACE_EXISTING`, so it never overwrites
//! anything, and then deletes its `$I…` sibling (the Recycle Bin's metadata; the Recycle Bin
//! ignores an `$I…` left without its `$R…`).

#![allow(unsafe_code)]
// The code that `#[implement]` generates for the progress sink trips these pedantic lints.
#![allow(clippy::inline_always, clippy::ref_as_ptr)]

use std::cell::{Cell, RefCell};
use std::ffi::OsString;
use std::os::windows::ffi::{OsStrExt, OsStringExt};
use std::path::{Path, PathBuf};

use windows::Win32::Foundation::{
    E_ACCESSDENIED, ERROR_ACCESS_DENIED, ERROR_ALREADY_EXISTS, ERROR_FILE_EXISTS,
    ERROR_FILE_NOT_FOUND, ERROR_LOCK_VIOLATION, ERROR_PATH_NOT_FOUND, ERROR_SHARING_VIOLATION,
};
use windows::Win32::Storage::FileSystem::{MOVE_FILE_FLAGS, MoveFileExW};
use windows::Win32::System::Com::{
    CLSCTX_ALL, COINIT_APARTMENTTHREADED, COINIT_DISABLE_OLE1DDE, CoCreateInstance, CoInitializeEx,
    CoTaskMemFree, CoUninitialize,
};
use windows::Win32::UI::Shell::{
    COPYENGINE_E_ACCESS_DENIED_DEST, COPYENGINE_E_ACCESS_DENIED_SRC,
    COPYENGINE_E_RECYCLE_BIN_NOT_FOUND, COPYENGINE_E_REQUIRES_ELEVATION,
    COPYENGINE_E_SHARING_VIOLATION_DEST, COPYENGINE_E_SHARING_VIOLATION_SRC,
    COPYENGINE_E_USER_CANCELLED, FOF_ALLOWUNDO, FOF_NOCONFIRMATION, FOF_NOERRORUI, FOF_SILENT,
    FOFX_EARLYFAILURE, FOFX_RECYCLEONDELETE, FileOperation, IFileOperation,
    IFileOperationProgressSink, IFileOperationProgressSink_Impl, IShellItem,
    SHCreateItemFromParsingName, SHERB_NOCONFIRMATION, SHERB_NOPROGRESSUI, SHERB_NOSOUND,
    SHEmptyRecycleBinW, SHQUERYRBINFO, SHQueryRecycleBinW, SIGDN_FILESYSPATH,
    TSF_DELETE_RECYCLE_IF_POSSIBLE,
};
use windows_core::{ComObject, HRESULT, PCWSTR, Ref, implement};

use crate::delete::{RestoreError, TrashBin, TrashError};

/// `HRESULT_FROM_WIN32(ERROR_SHARING_VIOLATION)` and `(ERROR_LOCK_VIOLATION)`.
const SHARING_VIOLATION: HRESULT = HRESULT(0x8007_0020_u32.cast_signed());
const LOCK_VIOLATION: HRESULT = HRESULT(0x8007_0021_u32.cast_signed());

/// The Recycle Bin of the system.
#[derive(Debug, Clone, Copy, Default)]
pub struct SystemTrash;

impl TrashBin for SystemTrash {
    fn trash(&self, path: &Path) -> Result<Option<PathBuf>, TrashError> {
        // A thread of its own, so that COM is set up as the shell needs it whatever the
        // caller's thread already has.
        std::thread::scope(|scope| scope.spawn(|| recycle(path)).join()).unwrap_or_else(|_| {
            Err(TrashError::Other(
                "the Recycle Bin thread stopped".to_owned(),
            ))
        })
    }

    fn restore(&self, from: &Path, to: &Path) -> Result<(), RestoreError> {
        let (from_wide, to_wide) = (wide(from), wide(to));
        // SAFETY: both buffers are NUL-terminated and outlive the call. No flags: it fails if
        // something is at `to` and never copies to another volume.
        unsafe {
            MoveFileExW(
                PCWSTR(from_wide.as_ptr()),
                PCWSTR(to_wide.as_ptr()),
                MOVE_FILE_FLAGS(0),
            )
        }
        .map_err(|error| restore_error(&error))?;
        // The Recycle Bin's metadata of the item: `$I…` beside `$R…`. Best effort.
        if let Some(info) = info_file(from) {
            let _ = std::fs::remove_file(info);
        }
        Ok(())
    }
}

/// `$Recycle.Bin\<SID>\$RABC123.ext` → `$Recycle.Bin\<SID>\$IABC123.ext`.
fn info_file(recycled: &Path) -> Option<PathBuf> {
    let name = recycled.file_name()?.to_str()?;
    let rest = name.strip_prefix("$R")?;
    Some(recycled.with_file_name(format!("$I{rest}")))
}

fn restore_error(error: &windows_core::Error) -> RestoreError {
    let code = error.code();
    let is = |win32: windows::Win32::Foundation::WIN32_ERROR| code == win32.to_hresult();
    if is(ERROR_ALREADY_EXISTS) || is(ERROR_FILE_EXISTS) {
        RestoreError::Occupied
    } else if is(ERROR_FILE_NOT_FOUND) {
        RestoreError::NotInTrash
    } else if is(ERROR_PATH_NOT_FOUND) {
        RestoreError::ParentGone
    } else if is(ERROR_SHARING_VIOLATION) || is(ERROR_LOCK_VIOLATION) {
        RestoreError::InUse
    } else if is(ERROR_ACCESS_DENIED) {
        RestoreError::PermissionDenied
    } else {
        RestoreError::Other(format!(
            "{} ({:#010X})",
            error.message().trim(),
            code.0.cast_unsigned()
        ))
    }
}

/// `path` as a NUL-terminated UTF-16 string, as it is.
fn wide(path: &Path) -> Vec<u16> {
    path.as_os_str().encode_wide().chain([0]).collect()
}

fn recycle(path: &Path) -> Result<Option<PathBuf>, TrashError> {
    // SAFETY: called once on a thread that has not set up COM yet (it was just created);
    // balanced by `CoUninitialize` below when it succeeds.
    let init = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE) };
    if init.is_err() {
        return Err(error_of(init));
    }
    let result = recycle_in_com(path);
    // SAFETY: COM was set up on this thread by the `CoInitializeEx` above, and every COM object
    // of `recycle_in_com` has been released when it returned.
    unsafe { CoUninitialize() };
    result
}

fn recycle_in_com(path: &Path) -> Result<Option<PathBuf>, TrashError> {
    let wide = shell_path(path);
    // SAFETY: `wide` is NUL-terminated and outlives the call; COM is set up on this thread.
    let item: IShellItem = unsafe { SHCreateItemFromParsingName(PCWSTR(wide.as_ptr()), None) }
        .map_err(|e| error_of(e.code()))?;
    // SAFETY: COM is set up on this thread; `FileOperation` is the CLSID of `IFileOperation`.
    let operation: IFileOperation = unsafe { CoCreateInstance(&FileOperation, None, CLSCTX_ALL) }
        .map_err(|e| error_of(e.code()))?;
    let sink = ComObject::new(Sink {
        not_recycled: Cell::new(false),
        failure: Cell::new(HRESULT(0)),
        recycled_at: RefCell::new(None),
    });
    let sink_interface: IFileOperationProgressSink = sink.to_interface();
    // SAFETY: (also for the four calls below) `operation`, `item` and `sink_interface` are live COM
    // interfaces created on this thread, which stays in its apartment until they are released.
    unsafe {
        operation.SetOperationFlags(
            FOF_ALLOWUNDO
                | FOF_NOCONFIRMATION
                | FOF_NOERRORUI
                | FOF_SILENT
                | FOFX_RECYCLEONDELETE
                | FOFX_EARLYFAILURE,
        )
    }
    .map_err(|e| error_of(e.code()))?;
    // SAFETY: see above.
    unsafe { operation.Advise(&sink_interface) }.map_err(|e| error_of(e.code()))?;
    // SAFETY: see above.
    unsafe { operation.DeleteItem(&item, None) }.map_err(|e| error_of(e.code()))?;
    // SAFETY: see above.
    let performed = unsafe { operation.PerformOperations() };
    // SAFETY: see above.
    let aborted =
        unsafe { operation.GetAnyOperationsAborted() }.is_ok_and(windows_core::BOOL::as_bool);
    if sink.not_recycled.get() {
        return Err(TrashError::NoTrash);
    }
    let failure = sink.failure.get();
    if failure.is_err() {
        return Err(error_of(failure));
    }
    performed.map_err(|e| error_of(e.code()))?;
    if aborted {
        return Err(TrashError::Other("the operation was cancelled".to_owned()));
    }
    Ok(sink.recycled_at.borrow_mut().take())
}

/// The path for the shell, NUL-terminated. The shell does not take the `\\?\` prefix of
/// verbatim paths (`fs::canonicalize` gives them): `\\?\C:\x` becomes `C:\x` and
/// `\\?\UNC\server\share` becomes `\\server\share`. Done on UTF-16 units, so nothing is lost.
fn shell_path(path: &Path) -> Vec<u16> {
    let wide: Vec<u16> = path.as_os_str().encode_wide().collect();
    let units = |text: &str| text.encode_utf16().collect::<Vec<u16>>();
    let mut out = if let Some(rest) = wide.strip_prefix(units(r"\\?\UNC\").as_slice()) {
        [units(r"\\").as_slice(), rest].concat()
    } else if let Some(rest) = wide.strip_prefix(units(r"\\?\").as_slice()) {
        rest.to_vec()
    } else {
        wide
    };
    out.push(0);
    out
}

/// The file system path of a shell item, if it has one.
fn file_system_path(item: &IShellItem) -> Option<PathBuf> {
    // SAFETY: `item` is a live COM interface on this thread; on success the shell returns a
    // NUL-terminated string allocated with the COM allocator, freed right after copying it.
    let name = unsafe { item.GetDisplayName(SIGDN_FILESYSPATH) }.ok()?;
    // SAFETY: `name` is the NUL-terminated string just returned by the shell.
    let units = unsafe { name.as_wide() }.to_vec();
    // SAFETY: allocated by the shell with the COM allocator, and not used after this.
    unsafe { CoTaskMemFree(Some(name.0.cast())) };
    Some(PathBuf::from(OsString::from_wide(&units)))
}

fn error_of(code: HRESULT) -> TrashError {
    match code {
        COPYENGINE_E_RECYCLE_BIN_NOT_FOUND => TrashError::NoTrash,
        // Moving a folder to the Recycle Bin with a file open inside gives the `_DEST` code
        // (found with `delete-demo` on the Windows PC).
        SHARING_VIOLATION
        | LOCK_VIOLATION
        | COPYENGINE_E_SHARING_VIOLATION_SRC
        | COPYENGINE_E_SHARING_VIOLATION_DEST => TrashError::InUse,
        E_ACCESSDENIED
        | COPYENGINE_E_ACCESS_DENIED_SRC
        | COPYENGINE_E_ACCESS_DENIED_DEST
        | COPYENGINE_E_REQUIRES_ELEVATION => TrashError::PermissionDenied,
        other => {
            // Some shell codes have no system message: say the code at least.
            let message = windows_core::Error::from(other).message();
            let code = other.0.cast_unsigned();
            TrashError::Other(if message.trim().is_empty() {
                format!("HRESULT {code:#010X}")
            } else {
                format!("{} ({code:#010X})", message.trim())
            })
        }
    }
}

/// Watches the operation: cancels it if the item would not be recycled, and keeps the first
/// error of a deletion.
#[implement(IFileOperationProgressSink)]
struct Sink {
    not_recycled: Cell<bool>,
    failure: Cell<HRESULT>,
    /// Where the item is in the Recycle Bin, if the shell said.
    recycled_at: RefCell<Option<PathBuf>>,
}

#[allow(non_snake_case)]
impl IFileOperationProgressSink_Impl for Sink_Impl {
    fn StartOperations(&self) -> windows_core::Result<()> {
        Ok(())
    }

    fn FinishOperations(&self, _hrresult: HRESULT) -> windows_core::Result<()> {
        Ok(())
    }

    fn PreRenameItem(
        &self,
        _dwflags: u32,
        _psiitem: Ref<'_, IShellItem>,
        _psznewname: &PCWSTR,
    ) -> windows_core::Result<()> {
        Ok(())
    }

    fn PostRenameItem(
        &self,
        _dwflags: u32,
        _psiitem: Ref<'_, IShellItem>,
        _psznewname: &PCWSTR,
        _hrrename: HRESULT,
        _psinewlycreated: Ref<'_, IShellItem>,
    ) -> windows_core::Result<()> {
        Ok(())
    }

    fn PreMoveItem(
        &self,
        _dwflags: u32,
        _psiitem: Ref<'_, IShellItem>,
        _psidestinationfolder: Ref<'_, IShellItem>,
        _psznewname: &PCWSTR,
    ) -> windows_core::Result<()> {
        Ok(())
    }

    fn PostMoveItem(
        &self,
        _dwflags: u32,
        _psiitem: Ref<'_, IShellItem>,
        _psidestinationfolder: Ref<'_, IShellItem>,
        _psznewname: &PCWSTR,
        _hrmove: HRESULT,
        _psinewlycreated: Ref<'_, IShellItem>,
    ) -> windows_core::Result<()> {
        Ok(())
    }

    fn PreCopyItem(
        &self,
        _dwflags: u32,
        _psiitem: Ref<'_, IShellItem>,
        _psidestinationfolder: Ref<'_, IShellItem>,
        _psznewname: &PCWSTR,
    ) -> windows_core::Result<()> {
        Ok(())
    }

    fn PostCopyItem(
        &self,
        _dwflags: u32,
        _psiitem: Ref<'_, IShellItem>,
        _psidestinationfolder: Ref<'_, IShellItem>,
        _psznewname: &PCWSTR,
        _hrcopy: HRESULT,
        _psinewlycreated: Ref<'_, IShellItem>,
    ) -> windows_core::Result<()> {
        Ok(())
    }

    fn PreDeleteItem(
        &self,
        dwflags: u32,
        _psiitem: Ref<'_, IShellItem>,
    ) -> windows_core::Result<()> {
        if dwflags & TSF_DELETE_RECYCLE_IF_POSSIBLE.0.cast_unsigned() == 0 {
            // It would be deleted for good: stop before anything is touched.
            self.not_recycled.set(true);
            return Err(COPYENGINE_E_USER_CANCELLED.into());
        }
        Ok(())
    }

    fn PostDeleteItem(
        &self,
        _dwflags: u32,
        _psiitem: Ref<'_, IShellItem>,
        hrdelete: HRESULT,
        psinewlycreated: Ref<'_, IShellItem>,
    ) -> windows_core::Result<()> {
        if hrdelete.is_err() && self.failure.get().is_ok() {
            self.failure.set(hrdelete);
        }
        if hrdelete.is_ok()
            && let Some(item) = psinewlycreated.as_ref()
        {
            *self.recycled_at.borrow_mut() = file_system_path(item);
        }
        Ok(())
    }

    fn PreNewItem(
        &self,
        _dwflags: u32,
        _psidestinationfolder: Ref<'_, IShellItem>,
        _psznewname: &PCWSTR,
    ) -> windows_core::Result<()> {
        Ok(())
    }

    fn PostNewItem(
        &self,
        _dwflags: u32,
        _psidestinationfolder: Ref<'_, IShellItem>,
        _psznewname: &PCWSTR,
        _psztemplatename: &PCWSTR,
        _dwfileattributes: u32,
        _hrnew: HRESULT,
        _psinewitem: Ref<'_, IShellItem>,
    ) -> windows_core::Result<()> {
        Ok(())
    }

    fn UpdateProgress(&self, _iworktotal: u32, _iworksofar: u32) -> windows_core::Result<()> {
        Ok(())
    }

    fn ResetTimer(&self) -> windows_core::Result<()> {
        Ok(())
    }

    fn PauseTimer(&self) -> windows_core::Result<()> {
        Ok(())
    }

    fn ResumeTimer(&self) -> windows_core::Result<()> {
        Ok(())
    }
}

/// Size and number of items of the Recycle Bin of the drive whose root is `root`, or `None` if
/// the drive has none (a `subst` drive, a removable one, or the Recycle Bin turned off).
/// `i64Size` is the logical size, not the size on disk (add-empty-trash, risks).
pub fn query_recycle_bin(root: &Path) -> Option<(u64, u64)> {
    let root = wide(root);
    let mut info = SHQUERYRBINFO {
        cbSize: u32::try_from(size_of::<SHQUERYRBINFO>()).ok()?,
        ..SHQUERYRBINFO::default()
    };
    // SAFETY: `root` is a NUL-terminated UTF-16 string that outlives the call, and `info` is a
    // writable SHQUERYRBINFO whose `cbSize` is set, as the function requires.
    unsafe { SHQueryRecycleBinW(PCWSTR(root.as_ptr()), &raw mut info) }.ok()?;
    Some((
        u64::try_from(info.i64Size).unwrap_or(0),
        u64::try_from(info.i64NumItems).unwrap_or(0),
    ))
}

/// Empties the Recycle Bin of the drive whose root is `root`, without the system's own
/// confirmation, progress or sound: Barrendero has already asked (add-empty-trash, D3).
///
/// # Errors
///
/// The `HRESULT` of the shell, as text.
pub fn empty_recycle_bin(root: &Path) -> Result<(), String> {
    let root = wide(root);
    // SAFETY: `root` is a NUL-terminated UTF-16 string that outlives the call; no window is
    // passed because no UI is shown.
    unsafe {
        SHEmptyRecycleBinW(
            None,
            PCWSTR(root.as_ptr()),
            SHERB_NOCONFIRMATION | SHERB_NOPROGRESSUI | SHERB_NOSOUND,
        )
    }
    .map_err(|error| format!("HRESULT {:#010X}", error.code().0))
}
