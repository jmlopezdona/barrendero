//! The Recycle Bin on Windows: `IFileOperation` with recycling on, one operation per item, on a
//! thread of its own with COM in a single-threaded apartment.
//!
//! `FOF_ALLOWUNDO | FOF_NOCONFIRMATION` alone deletes **for good, without asking**, when the
//! item cannot be recycled (a drive without a Recycle Bin, the Recycle Bin turned off for that
//! drive, an item too large for it). A progress sink watches `PreDeleteItem`: if its flags do not
//! say the item will be recycled (`TSF_DELETE_RECYCLE_IF_POSSIBLE`), it cancels the operation
//! before anything is deleted, and the item fails with «no Trash» (D3).

#![allow(unsafe_code)]
// The code that `#[implement]` generates for the progress sink trips these pedantic lints.
#![allow(clippy::inline_always, clippy::ref_as_ptr)]

use std::cell::Cell;
use std::os::windows::ffi::OsStrExt;
use std::path::{Path, PathBuf};

use windows::Win32::Foundation::E_ACCESSDENIED;
use windows::Win32::System::Com::{
    CLSCTX_ALL, COINIT_APARTMENTTHREADED, COINIT_DISABLE_OLE1DDE, CoCreateInstance, CoInitializeEx,
    CoUninitialize,
};
use windows::Win32::UI::Shell::{
    COPYENGINE_E_ACCESS_DENIED_DEST, COPYENGINE_E_ACCESS_DENIED_SRC,
    COPYENGINE_E_RECYCLE_BIN_NOT_FOUND, COPYENGINE_E_REQUIRES_ELEVATION,
    COPYENGINE_E_SHARING_VIOLATION_DEST, COPYENGINE_E_SHARING_VIOLATION_SRC,
    COPYENGINE_E_USER_CANCELLED, FOF_ALLOWUNDO, FOF_NOCONFIRMATION, FOF_NOERRORUI, FOF_SILENT,
    FOFX_EARLYFAILURE, FOFX_RECYCLEONDELETE, FileOperation, IFileOperation,
    IFileOperationProgressSink, IFileOperationProgressSink_Impl, IShellItem,
    SHCreateItemFromParsingName, TSF_DELETE_RECYCLE_IF_POSSIBLE,
};
use windows_core::{ComObject, HRESULT, PCWSTR, Ref, implement};

use crate::delete::{TrashBin, TrashError};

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
    Ok(None)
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

fn error_of(code: HRESULT) -> TrashError {
    match code {
        COPYENGINE_E_RECYCLE_BIN_NOT_FOUND => TrashError::NoTrash,
        // Moving a folder to the Recycle Bin with a file open inside gives the `_DEST` code
        // (found with `delete-demo` on pc-juegos).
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
        _psinewlycreated: Ref<'_, IShellItem>,
    ) -> windows_core::Result<()> {
        if hrdelete.is_err() && self.failure.get().is_ok() {
            self.failure.set(hrdelete);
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
