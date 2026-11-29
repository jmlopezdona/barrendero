//! OS bindings for the scanner: read one directory and report its entries with their size on
//! disk, volume and identity, without deciding anything. With `drives/sys/`, the only place in
//! the core allowed to use `unsafe` (and only where the OS API needs it).

#[cfg(unix)]
mod unix;
#[cfg(windows)]
pub(crate) mod windows;

#[cfg(unix)]
pub use unix::OsDirSource;
#[cfg(windows)]
pub use windows::OsDirSource;
