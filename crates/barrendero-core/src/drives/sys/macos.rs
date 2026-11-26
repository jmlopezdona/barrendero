//! macOS: mount table from `getfsstat(MNT_NOWAIT)` (never touches the volumes), details from the
//! `NSURL` volume resource values (what Finder shows), SSD vs. hard disk from `sysinfo` (`IOKit`).
#![allow(unsafe_code)]

use std::collections::HashMap;
use std::ffi::CStr;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};
use std::{io, mem, ptr, thread};

use objc2::rc::Retained;
use objc2::runtime::AnyObject;
use objc2_foundation::{
    NSArray, NSDictionary, NSNumber, NSString, NSURL, NSURLResourceKey,
    NSURLVolumeAvailableCapacityForImportantUsageKey, NSURLVolumeAvailableCapacityKey,
    NSURLVolumeIsInternalKey, NSURLVolumeIsRemovableKey, NSURLVolumeLocalizedNameKey,
    NSURLVolumeTotalCapacityKey, NSURLVolumeUUIDStringKey,
};

use crate::drives::probe::VolumeSource;
use crate::drives::{DriveError, DriveMedia, MountEntry, Probe, VolumeDetails};

/// Pseudo file systems that are never a drive.
const PSEUDO_FILE_SYSTEMS: &[&str] = &["devfs", "autofs", "nullfs", "fdesc", "lifs"];

#[derive(Debug)]
pub struct MacSource;

impl VolumeSource for MacSource {
    fn mounts(&self) -> Result<Vec<MountEntry>, DriveError> {
        Ok(mount_table()?.iter().map(to_entry).collect())
    }

    fn probe(&self, entry: &MountEntry) -> Probe {
        let path = NSString::from_str(&entry.mount_point);
        let url = NSURL::fileURLWithPath_isDirectory(&path, true);
        // SAFETY: these are immutable `NSString` constants exported by Foundation, valid for the
        // whole life of the process.
        let keys: [&NSURLResourceKey; 7] = unsafe {
            [
                NSURLVolumeLocalizedNameKey,
                NSURLVolumeIsRemovableKey,
                NSURLVolumeIsInternalKey,
                NSURLVolumeTotalCapacityKey,
                NSURLVolumeAvailableCapacityForImportantUsageKey,
                NSURLVolumeAvailableCapacityKey,
                NSURLVolumeUUIDStringKey,
            ]
        };
        let [
            name_key,
            removable_key,
            internal_key,
            total_key,
            important_key,
            available_key,
            uuid_key,
        ] = keys;
        let Ok(values) = url.resourceValuesForKeys_error(&NSArray::from_slice(&keys)) else {
            // The volume went away between the mount table and this call.
            return Probe::NoMedia;
        };

        let total_bytes = number(&values, total_key).map_or(0, |n| n.as_u64());
        // Finder counts purgeable space as available; `statfs` and `df` do not (D2).
        let available_bytes = number(&values, important_key)
            .map(|n| n.as_i64())
            .filter(|&n| n > 0)
            .and_then(|n| u64::try_from(n).ok())
            .or_else(|| number(&values, available_key).map(|n| n.as_u64()))
            .unwrap_or(0);

        Probe::Ready(VolumeDetails {
            label: string(&values, name_key),
            fs_type: None, // the mount table already names it
            removable: number(&values, removable_key).is_some_and(|n| n.as_bool()),
            internal: number(&values, internal_key).map(|n| n.as_bool()),
            media: if entry.network {
                DriveMedia::Unknown
            } else {
                media_for(&entry.mount_point)
            },
            total_bytes,
            available_bytes,
            volume_id: if entry.is_boot {
                // `/` is the sealed system volume, whose UUID changes with every macOS update;
                // the Data volume of the same group keeps its own (add-scan-cache, D3).
                data_volume_uuid().or_else(|| string(&values, uuid_key))
            } else {
                string(&values, uuid_key)
            },
        })
    }
}

/// The UUID of the Data volume of the boot drive, where the user's files live.
fn data_volume_uuid() -> Option<String> {
    let path = NSString::from_str("/System/Volumes/Data");
    let url = NSURL::fileURLWithPath_isDirectory(&path, true);
    // SAFETY: an immutable `NSString` constant exported by Foundation, valid for the whole life
    // of the process.
    let key: &NSURLResourceKey = unsafe { NSURLVolumeUUIDStringKey };
    let values = url
        .resourceValuesForKeys_error(&NSArray::from_slice(&[key]))
        .ok()?;
    string(&values, key)
}

fn number(
    values: &NSDictionary<NSURLResourceKey, AnyObject>,
    key: &NSURLResourceKey,
) -> Option<Retained<NSNumber>> {
    values.objectForKey(key)?.downcast::<NSNumber>().ok()
}

fn string(
    values: &NSDictionary<NSURLResourceKey, AnyObject>,
    key: &NSURLResourceKey,
) -> Option<String> {
    values
        .objectForKey(key)?
        .downcast::<NSString>()
        .ok()
        .map(|s| s.to_string())
}

fn mount_table() -> Result<Vec<libc::statfs>, DriveError> {
    // SAFETY: a null buffer with size 0 only asks for the number of mounted file systems.
    let count = unsafe { libc::getfsstat(ptr::null_mut(), 0, libc::MNT_NOWAIT) };
    let count = usize::try_from(count).map_err(|_| io::Error::last_os_error())?;
    // Room for volumes mounted between the two calls.
    let mut table: Vec<libc::statfs> = Vec::with_capacity(count + 8);
    let bytes = i32::try_from(table.capacity() * mem::size_of::<libc::statfs>())
        .map_err(|_| DriveError("mount table too large".to_owned()))?;
    // SAFETY: the buffer has room for `capacity` entries and `bytes` is exactly its size, so the
    // kernel writes at most `capacity` initialised entries and returns how many.
    let written = unsafe { libc::getfsstat(table.as_mut_ptr(), bytes, libc::MNT_NOWAIT) };
    let written = usize::try_from(written).map_err(|_| io::Error::last_os_error())?;
    // SAFETY: `getfsstat` initialised the first `written` entries, and `written <= capacity`.
    unsafe { table.set_len(written.min(table.capacity())) };
    Ok(table)
}

fn c_string(chars: &[libc::c_char]) -> String {
    // SAFETY: the kernel fills these fixed-size fields with NUL-terminated strings.
    unsafe { CStr::from_ptr(chars.as_ptr()) }
        .to_string_lossy()
        .into_owned()
}

fn to_entry(fs: &libc::statfs) -> MountEntry {
    let flags = fs.f_flags;
    let fs_type = c_string(&fs.f_fstypename);
    let has = |flag: i32| flags & u32::try_from(flag).unwrap_or(0) != 0;
    MountEntry {
        mount_point: c_string(&fs.f_mntonname),
        network: !has(libc::MNT_LOCAL),
        is_boot: has(libc::MNT_ROOTFS),
        // `nobrowse` marks the APFS system volumes (Data, VM, Preboot, Update…), which Finder
        // does not show either.
        hidden: has(libc::MNT_DONTBROWSE) || PSEUDO_FILE_SYSTEMS.contains(&fs_type.as_str()),
        fs_type: Some(fs_type),
    }
}

/// SSD vs. hard disk per mount point, from `sysinfo` (`IOKit`). `sysinfo` asks every volume for its
/// properties, so it runs in the background and its result is cached for a minute.
static MEDIA: Mutex<Option<(Instant, HashMap<String, DriveMedia>)>> = Mutex::new(None);
static REFRESHING: AtomicBool = AtomicBool::new(false);
const MEDIA_MAX_AGE: Duration = Duration::from_secs(60);
const FIRST_MEDIA_WAIT: Duration = Duration::from_millis(1500);

fn media_for(mount_point: &str) -> DriveMedia {
    let cached = || {
        MEDIA
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .as_ref()
            .map(|(at, map)| (*at, map.get(mount_point).copied()))
    };
    let stale = cached().is_none_or(|(at, _)| at.elapsed() > MEDIA_MAX_AGE);
    if stale && !REFRESHING.swap(true, Ordering::SeqCst) {
        thread::spawn(refresh_media);
    }
    // The first time, wait a little so the first list already says «SSD».
    let started = Instant::now();
    loop {
        if let Some((_, media)) = cached() {
            return media.unwrap_or(DriveMedia::Unknown);
        }
        if started.elapsed() > FIRST_MEDIA_WAIT {
            return DriveMedia::Unknown;
        }
        thread::sleep(Duration::from_millis(20));
    }
}

fn refresh_media() {
    use sysinfo::{DiskKind, DiskRefreshKind, Disks};
    let map = Disks::new_with_refreshed_list_specifics(DiskRefreshKind::nothing().with_kind())
        .map_or_else(
            |_| HashMap::new(),
            |disks| {
                disks
                    .iter()
                    .map(|disk| {
                        let media = match disk.kind() {
                            DiskKind::SSD => DriveMedia::Ssd,
                            DiskKind::HDD => DriveMedia::Hdd,
                            DiskKind::Unknown(_) => DriveMedia::Unknown,
                        };
                        (disk.mount_point().to_string_lossy().into_owned(), media)
                    })
                    .collect()
            },
        );
    *MEDIA.lock().unwrap_or_else(PoisonError::into_inner) = Some((Instant::now(), map));
    REFRESHING.store(false, Ordering::SeqCst);
}
