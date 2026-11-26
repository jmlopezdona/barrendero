//! Asks every volume for its details in parallel, with a time limit, so a hung network share never
//! blocks the list (add-drive-listing, D5).

use std::collections::HashMap;
use std::sync::{Arc, Condvar, Mutex, MutexGuard, PoisonError};
use std::thread;
use std::time::{Duration, Instant};

use super::DriveError;
use super::model::{MountEntry, Probe};

/// How long a volume may take to report its details before it is listed as «No responde».
pub const PROBE_TIMEOUT: Duration = Duration::from_secs(2);

/// Where the mount table and the volume details come from: the OS (`sys`) or a test double.
pub trait VolumeSource: Send + Sync + 'static {
    /// The mount table. Must not touch the volumes, so it cannot block.
    ///
    /// # Errors
    ///
    /// Returns an error if the OS cannot list the mounted volumes.
    fn mounts(&self) -> Result<Vec<MountEntry>, DriveError>;

    /// Details of one volume. May block (a dead network share); the prober bounds the wait.
    fn probe(&self, entry: &MountEntry) -> Probe;
}

/// The answer of one probe, shared by every caller waiting for it.
#[derive(Debug, Default)]
struct Slot {
    answer: Mutex<Option<Probe>>,
    ready: Condvar,
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Runs the probes and shares the ones in progress: a volume has at most one probe at a time, so
/// one that never answers costs a single blocked thread however often the list refreshes, and
/// two callers at once (the UI command and the polling thread) wait for the same answer.
#[derive(Debug, Default)]
pub struct Prober {
    in_flight: Arc<Mutex<HashMap<String, Arc<Slot>>>>,
}

impl Prober {
    pub fn new() -> Self {
        Self::default()
    }

    /// Probes every visible volume in parallel and waits at most `timeout` overall.
    ///
    /// # Errors
    ///
    /// Returns an error if the mount table cannot be read.
    pub fn probe_all(
        &self,
        source: &Arc<dyn VolumeSource>,
        timeout: Duration,
    ) -> Result<Vec<(MountEntry, Probe)>, DriveError> {
        let deadline = Instant::now() + timeout;
        let entries = source.mounts()?;
        // Start (or join) every probe first, so they all run in parallel.
        let slots: Vec<Option<Arc<Slot>>> = entries
            .iter()
            .map(|entry| (!entry.hidden).then(|| self.slot(source, entry)))
            .collect();

        Ok(entries
            .into_iter()
            .zip(slots)
            .map(|(entry, slot)| {
                // Hidden volumes are never shown, so never asked.
                let probe = slot.map_or(Probe::NoMedia, |slot| wait(&slot, deadline));
                (entry, probe)
            })
            .collect())
    }

    /// The slot of the probe in progress for this volume, or a new probe.
    fn slot(&self, source: &Arc<dyn VolumeSource>, entry: &MountEntry) -> Arc<Slot> {
        let mut in_flight = lock(&self.in_flight);
        if let Some(slot) = in_flight.get(&entry.mount_point) {
            return Arc::clone(slot);
        }
        let slot = Arc::new(Slot::default());
        in_flight.insert(entry.mount_point.clone(), Arc::clone(&slot));
        drop(in_flight);

        let source = Arc::clone(source);
        let entry = entry.clone();
        let shared = Arc::clone(&slot);
        let in_flight = Arc::clone(&self.in_flight);
        thread::spawn(move || {
            let probe = source.probe(&entry);
            lock(&in_flight).remove(&entry.mount_point);
            *lock(&shared.answer) = Some(probe);
            shared.ready.notify_all();
        });
        slot
    }
}

/// Waits for a probe until `deadline`; [`Probe::TimedOut`] if it has not answered by then.
fn wait(slot: &Slot, deadline: Instant) -> Probe {
    let mut answer = lock(&slot.answer);
    loop {
        if let Some(probe) = answer.as_ref() {
            return probe.clone();
        }
        let left = deadline.saturating_duration_since(Instant::now());
        if left.is_zero() {
            return Probe::TimedOut;
        }
        answer = slot
            .ready
            .wait_timeout(answer, left)
            .unwrap_or_else(PoisonError::into_inner)
            .0;
    }
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicUsize, Ordering};

    use super::*;
    use crate::drives::model::{DriveMedia, VolumeDetails};

    /// A source with one fast volume and one that takes `slow` to answer.
    struct FakeSource {
        slow: Duration,
        slow_calls: AtomicUsize,
    }

    fn entry(mount_point: &str) -> MountEntry {
        MountEntry {
            mount_point: mount_point.to_owned(),
            fs_type: Some("apfs".to_owned()),
            network: mount_point.contains("Backups"),
            is_boot: mount_point == "/",
            hidden: false,
        }
    }

    impl VolumeSource for FakeSource {
        fn mounts(&self) -> Result<Vec<MountEntry>, DriveError> {
            Ok(vec![entry("/"), entry("/Volumes/Backups")])
        }

        fn probe(&self, entry: &MountEntry) -> Probe {
            if entry.network {
                self.slow_calls.fetch_add(1, Ordering::SeqCst);
                thread::sleep(self.slow);
            }
            Probe::Ready(VolumeDetails {
                label: None,
                fs_type: None,
                removable: false,
                internal: Some(true),
                media: DriveMedia::Ssd,
                total_bytes: 100,
                available_bytes: 40,
                volume_id: None,
            })
        }
    }

    fn source(slow: Duration) -> (Arc<FakeSource>, Arc<dyn VolumeSource>) {
        let fake = Arc::new(FakeSource {
            slow,
            slow_calls: AtomicUsize::new(0),
        });
        let dynamic: Arc<dyn VolumeSource> = fake.clone();
        (fake, dynamic)
    }

    #[test]
    fn slow_volume_times_out_without_blocking_the_rest() {
        let (_, src) = source(Duration::from_secs(5));
        let prober = Prober::new();
        let started = Instant::now();
        let results = prober.probe_all(&src, Duration::from_millis(300)).unwrap();
        let elapsed = started.elapsed();
        assert!(elapsed < Duration::from_secs(1), "waited {elapsed:?}");
        assert!(matches!(results[0].1, Probe::Ready(_)));
        assert_eq!(results[1].1, Probe::TimedOut);
    }

    #[test]
    fn concurrent_callers_share_the_probe_in_progress() {
        let (fake, src) = source(Duration::from_millis(300));
        let prober = Arc::new(Prober::new());
        let other = {
            let (prober, src) = (Arc::clone(&prober), Arc::clone(&src));
            thread::spawn(move || prober.probe_all(&src, Duration::from_secs(2)).unwrap())
        };
        let mine = prober.probe_all(&src, Duration::from_secs(2)).unwrap();
        let theirs = other.join().unwrap();
        assert!(matches!(mine[1].1, Probe::Ready(_)), "{mine:?}");
        assert!(matches!(theirs[1].1, Probe::Ready(_)), "{theirs:?}");
        assert_eq!(
            fake.slow_calls.load(Ordering::SeqCst),
            1,
            "one probe for both callers"
        );
    }

    #[test]
    fn stuck_volume_is_not_probed_again_until_it_answers() {
        let (fake, src) = source(Duration::from_millis(800));
        let prober = Prober::new();
        let first = prober.probe_all(&src, Duration::from_millis(100)).unwrap();
        assert_eq!(first[1].1, Probe::TimedOut);
        let second = prober.probe_all(&src, Duration::from_millis(100)).unwrap();
        assert_eq!(second[1].1, Probe::TimedOut);
        assert_eq!(
            fake.slow_calls.load(Ordering::SeqCst),
            1,
            "no second thread"
        );

        // Once the stuck probe finishes, the volume answers again.
        thread::sleep(Duration::from_millis(900));
        let third = prober.probe_all(&src, Duration::from_secs(2)).unwrap();
        assert!(matches!(third[1].1, Probe::Ready(_)));
        assert_eq!(fake.slow_calls.load(Ordering::SeqCst), 2);
    }

    #[test]
    fn volumes_are_probed_in_parallel() {
        struct AllSlow;
        impl VolumeSource for AllSlow {
            fn mounts(&self) -> Result<Vec<MountEntry>, DriveError> {
                Ok((0..4).map(|i| entry(&format!("/Volumes/V{i}"))).collect())
            }
            fn probe(&self, _: &MountEntry) -> Probe {
                thread::sleep(Duration::from_millis(300));
                Probe::NoMedia
            }
        }
        let src: Arc<dyn VolumeSource> = Arc::new(AllSlow);
        let started = Instant::now();
        let results = Prober::new()
            .probe_all(&src, Duration::from_secs(2))
            .unwrap();
        assert!(results.iter().all(|(_, p)| *p == Probe::NoMedia));
        assert!(
            started.elapsed() < Duration::from_millis(900),
            "{:?}",
            started.elapsed()
        );
    }

    #[test]
    fn hidden_volumes_are_never_probed() {
        struct Panics;
        impl VolumeSource for Panics {
            fn mounts(&self) -> Result<Vec<MountEntry>, DriveError> {
                Ok(vec![MountEntry {
                    hidden: true,
                    ..entry("/System/Volumes/VM")
                }])
            }
            fn probe(&self, _: &MountEntry) -> Probe {
                panic!("hidden volumes must not be probed");
            }
        }
        let src: Arc<dyn VolumeSource> = Arc::new(Panics);
        let results = Prober::new().probe_all(&src, PROBE_TIMEOUT).unwrap();
        assert_eq!(results[0].1, Probe::NoMedia);
    }
}
