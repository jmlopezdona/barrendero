//! Windows: drive letters and types from `GetLogicalDriveStringsW` / `GetDriveTypeW` (no I/O to
//! the volume), details from `GetVolumeInformationW`, `GetDiskFreeSpaceExW` and
//! `IOCTL_STORAGE_QUERY_PROPERTY` (bus and seek penalty).
#![allow(unsafe_code)]

use std::ffi::c_void;
use std::mem;

use windows::Win32::Foundation::{CloseHandle, HANDLE};
use windows::Win32::Storage::FileSystem::{
    BusType1394, BusTypeMmc, BusTypeSd, BusTypeUsb, CreateFileW, FILE_FLAGS_AND_ATTRIBUTES,
    FILE_SHARE_READ, FILE_SHARE_WRITE, GetDiskFreeSpaceExW, GetDriveTypeW, GetLogicalDriveStringsW,
    GetVolumeInformationW, GetVolumeNameForVolumeMountPointW, OPEN_EXISTING,
};
use windows::Win32::System::Diagnostics::Debug::{SEM_FAILCRITICALERRORS, SetErrorMode};
use windows::Win32::System::IO::DeviceIoControl;
use windows::Win32::System::Ioctl::{
    DEVICE_SEEK_PENALTY_DESCRIPTOR, IOCTL_STORAGE_QUERY_PROPERTY, PropertyStandardQuery,
    STORAGE_DEVICE_DESCRIPTOR, STORAGE_PROPERTY_ID, STORAGE_PROPERTY_QUERY, StorageDeviceProperty,
    StorageDeviceSeekPenaltyProperty,
};
use windows::core::PCWSTR;

use crate::drives::probe::VolumeSource;
use crate::drives::{DriveError, DriveMedia, MountEntry, Probe, VolumeDetails};

// `GetDriveTypeW` results (winbase.h).
const DRIVE_UNKNOWN: u32 = 0;
const DRIVE_NO_ROOT_DIR: u32 = 1;
const DRIVE_REMOVABLE: u32 = 2;
const DRIVE_REMOTE: u32 = 4;
const DRIVE_CDROM: u32 = 5;

#[derive(Debug)]
pub struct WindowsSource;

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

fn from_wide(buffer: &[u16]) -> String {
    let end = buffer.iter().position(|&c| c == 0).unwrap_or(buffer.len());
    String::from_utf16_lossy(&buffer[..end])
}

fn drive_type(root: &str) -> u32 {
    let root = wide(root);
    // SAFETY: `root` is a NUL-terminated UTF-16 string that outlives the call.
    unsafe { GetDriveTypeW(PCWSTR(root.as_ptr())) }
}

impl VolumeSource for WindowsSource {
    fn mounts(&self) -> Result<Vec<MountEntry>, DriveError> {
        let mut buffer = vec![0u16; 512];
        // SAFETY: the buffer is valid for its whole length, which is what the call is told.
        let written = unsafe { GetLogicalDriveStringsW(Some(&mut buffer)) } as usize;
        if written == 0 {
            return Err(std::io::Error::last_os_error().into());
        }
        if written > buffer.len() {
            buffer = vec![0u16; written + 1];
            // SAFETY: as above, with a buffer of the size the first call asked for.
            unsafe { GetLogicalDriveStringsW(Some(&mut buffer)) };
        }
        let system_drive = std::env::var("SystemDrive").unwrap_or_else(|_| "C:".to_owned());

        Ok(buffer
            .split(|&c| c == 0)
            .filter(|s| !s.is_empty())
            .map(String::from_utf16_lossy)
            .map(|root| {
                let kind = drive_type(&root);
                MountEntry {
                    is_boot: root
                        .to_ascii_uppercase()
                        .starts_with(&system_drive.to_ascii_uppercase()),
                    network: kind == DRIVE_REMOTE,
                    hidden: kind == DRIVE_UNKNOWN || kind == DRIVE_NO_ROOT_DIR,
                    fs_type: None,
                    mount_point: root,
                }
            })
            .collect())
    }

    fn probe(&self, entry: &MountEntry) -> Probe {
        // No «There is no disk in the drive» dialogs for empty card readers.
        // SAFETY: only changes how this process reports critical errors.
        unsafe { SetErrorMode(SEM_FAILCRITICALERRORS) };

        let root = wide(&entry.mount_point);
        let mut label = [0u16; 261];
        let mut fs_name = [0u16; 261];
        // SAFETY: `root` is NUL-terminated and both buffers are valid for their lengths.
        let info = unsafe {
            GetVolumeInformationW(
                PCWSTR(root.as_ptr()),
                Some(&mut label),
                None,
                None,
                None,
                Some(&mut fs_name),
            )
        };
        if info.is_err() {
            // An empty card reader or optical drive is not listed; a mapped network drive whose
            // server is gone is listed as «No responde».
            return if entry.network {
                Probe::TimedOut
            } else {
                Probe::NoMedia
            };
        }

        let mut available: u64 = 0;
        let mut total: u64 = 0;
        // SAFETY: `root` is NUL-terminated and both out-pointers point to live `u64`s.
        let space = unsafe {
            GetDiskFreeSpaceExW(
                PCWSTR(root.as_ptr()),
                Some(&raw mut available),
                Some(&raw mut total),
                None,
            )
        };
        if space.is_err() {
            return if entry.network {
                Probe::TimedOut
            } else {
                Probe::NoMedia
            };
        }

        let kind = drive_type(&entry.mount_point);
        let (internal, media) = if entry.network {
            (None, DriveMedia::Unknown)
        } else {
            device_properties(&entry.mount_point)
        };
        Probe::Ready(VolumeDetails {
            label: Some(from_wide(&label)).filter(|l| !l.is_empty()),
            fs_type: Some(from_wide(&fs_name)).filter(|f| !f.is_empty()),
            removable: kind == DRIVE_REMOVABLE || kind == DRIVE_CDROM,
            internal,
            media,
            total_bytes: total,
            available_bytes: available,
            volume_id: if entry.network {
                None
            } else {
                volume_guid(&root)
            },
        })
    }
}

/// The GUID of the volume mounted at `root` (`\\?\Volume{…}\` → `{…}`), from the mount manager
/// without touching the disk (add-scan-cache, D3). `None` for network drives and `subst`.
fn volume_guid(root: &[u16]) -> Option<String> {
    let mut name = [0u16; 64];
    // SAFETY: `root` is NUL-terminated and ends with a backslash, and `name` is valid for its
    // length (a volume GUID path is 49 characters with its NUL).
    unsafe { GetVolumeNameForVolumeMountPointW(PCWSTR(root.as_ptr()), &mut name) }.ok()?;
    let name = from_wide(&name);
    let start = name.find('{')?;
    let end = name.find('}')?;
    (end > start).then(|| name[start..=end].to_owned())
}

/// Bus (USB, `FireWire`, SD → external) and seek penalty (→ hard disk) of the device behind a
/// drive letter. Works without administrator rights because the device is opened with no access.
fn device_properties(root: &str) -> (Option<bool>, DriveMedia) {
    let letter = root.trim_end_matches(['\\', '/']);
    let device = wide(&format!("\\\\.\\{letter}"));
    // SAFETY: `device` is NUL-terminated; access 0 only allows querying device properties.
    let handle = unsafe {
        CreateFileW(
            PCWSTR(device.as_ptr()),
            0,
            FILE_SHARE_READ | FILE_SHARE_WRITE,
            None,
            OPEN_EXISTING,
            FILE_FLAGS_AND_ATTRIBUTES(0),
            None,
        )
    };
    let Ok(handle) = handle else {
        return (None, DriveMedia::Unknown);
    };

    let internal = query(handle, StorageDeviceProperty)
        .and_then(|answer| {
            let at = mem::offset_of!(STORAGE_DEVICE_DESCRIPTOR, BusType);
            answer
                .get(at..at + 4)?
                .try_into()
                .ok()
                .map(i32::from_ne_bytes)
        })
        .map(|bus| {
            ![BusTypeUsb, BusType1394, BusTypeSd, BusTypeMmc]
                .iter()
                .any(|external| external.0 == bus)
        });
    let media = query(handle, StorageDeviceSeekPenaltyProperty)
        .and_then(|answer| {
            let at = mem::offset_of!(DEVICE_SEEK_PENALTY_DESCRIPTOR, IncursSeekPenalty);
            answer.get(at).copied()
        })
        .map_or(DriveMedia::Unknown, |seek_penalty| {
            if seek_penalty == 0 {
                DriveMedia::Ssd
            } else {
                DriveMedia::Hdd
            }
        });

    // SAFETY: `handle` was opened above and is closed exactly once.
    unsafe {
        let _ = CloseHandle(handle);
    }
    (internal, media)
}

/// Runs `IOCTL_STORAGE_QUERY_PROPERTY` and returns the bytes the driver wrote. Fields are read
/// from them by offset, never by reinterpreting memory (a `BOOLEAN` is not always 0 or 1).
fn query(handle: HANDLE, property: STORAGE_PROPERTY_ID) -> Option<Vec<u8>> {
    let request = STORAGE_PROPERTY_QUERY {
        PropertyId: property,
        QueryType: PropertyStandardQuery,
        AdditionalParameters: [0],
    };
    // Room for the variable-length tail of STORAGE_DEVICE_DESCRIPTOR (vendor and product ids).
    let mut buffer = vec![0u8; 1024];
    let mut returned: u32 = 0;
    // SAFETY: the input and output pointers are valid for the sizes given, and the call is
    // synchronous (no OVERLAPPED), so the buffers outlive it.
    let ok = unsafe {
        DeviceIoControl(
            handle,
            IOCTL_STORAGE_QUERY_PROPERTY,
            Some((&raw const request).cast::<c_void>()),
            u32::try_from(mem::size_of::<STORAGE_PROPERTY_QUERY>()).ok()?,
            Some(buffer.as_mut_ptr().cast::<c_void>()),
            u32::try_from(buffer.len()).ok()?,
            Some(&raw mut returned),
            None,
        )
    };
    if ok.is_err() {
        return None;
    }
    buffer.truncate(returned as usize);
    Some(buffer)
}
