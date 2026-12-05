#![forbid(unsafe_code)]

use std::fmt;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use ring::signature::{UnparsedPublicKey, ED25519};

#[derive(Debug)]
pub enum UpdateError {
    InvalidSignature,
    Io(std::io::Error),
    HealthCheckFailedRolledBack(String),
}

impl fmt::Display for UpdateError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::InvalidSignature => write!(f, "ed25519 signature verification failed"),
            Self::Io(err) => write!(f, "update I/O error: {err}"),
            Self::HealthCheckFailedRolledBack(reason) => {
                write!(f, "health check failed, rolled back: {reason}")
            }
        }
    }
}

impl std::error::Error for UpdateError {}

impl From<std::io::Error> for UpdateError {
    fn from(err: std::io::Error) -> Self {
        Self::Io(err)
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UpdateOutcome {
    pub backup_path: PathBuf,
}

pub fn verify_update_signature(
    public_key_bytes: &[u8; 32],
    artifact_bytes: &[u8],
    signature_bytes: &[u8],
) -> Result<(), UpdateError> {
    let key = UnparsedPublicKey::new(&ED25519, public_key_bytes);
    key.verify(artifact_bytes, signature_bytes)
        .map_err(|_| UpdateError::InvalidSignature)
}

pub fn staged_new_path(exe_path: &Path) -> PathBuf {
    append_suffix(exe_path, ".new")
}

pub fn backup_binary_path(exe_path: &Path) -> PathBuf {
    #[cfg(windows)]
    {
        append_suffix(exe_path, ".old")
    }
    #[cfg(not(windows))]
    {
        append_suffix(exe_path, ".bak")
    }
}

fn append_suffix(path: &Path, suffix: &str) -> PathBuf {
    let mut os = path.as_os_str().to_os_string();
    os.push(suffix);
    PathBuf::from(os)
}

pub fn apply_staged_update(
    exe_path: &Path,
    new_bytes: &[u8],
    signature_bytes: &[u8],
    public_key_bytes: &[u8; 32],
    health_check_args: &[&str],
) -> Result<UpdateOutcome, UpdateError> {
    apply_staged_update_with_check(
        exe_path,
        new_bytes,
        signature_bytes,
        public_key_bytes,
        |candidate| {
            let status = Command::new(candidate).args(health_check_args).status()?;
            Ok(status.success())
        },
    )
}

pub fn apply_staged_update_with_check<F>(
    exe_path: &Path,
    new_bytes: &[u8],
    signature_bytes: &[u8],
    public_key_bytes: &[u8; 32],
    health_check: F,
) -> Result<UpdateOutcome, UpdateError>
where
    F: FnOnce(&Path) -> std::io::Result<bool>,
{
    verify_update_signature(public_key_bytes, new_bytes, signature_bytes)?;

    let new_path = staged_new_path(exe_path);
    let backup_path = backup_binary_path(exe_path);

    if new_path.exists() {
        let _ = fs::remove_file(&new_path);
    }
    fs::write(&new_path, new_bytes)?;

    if backup_path.exists() {
        let _ = fs::remove_file(&backup_path);
    }
    if let Err(err) = fs::rename(exe_path, &backup_path) {
        let _ = fs::remove_file(&new_path);
        return Err(UpdateError::Io(err));
    }

    if let Err(err) = fs::rename(&new_path, exe_path) {
        let _ = fs::rename(&backup_path, exe_path);
        let _ = fs::remove_file(&new_path);
        return Err(UpdateError::Io(err));
    }

    match health_check(exe_path) {
        Ok(true) => Ok(UpdateOutcome { backup_path }),
        Ok(false) => {
            rollback_binary(exe_path, &backup_path);
            Err(UpdateError::HealthCheckFailedRolledBack(
                "health check exited non-zero".to_owned(),
            ))
        }
        Err(err) => {
            rollback_binary(exe_path, &backup_path);
            Err(UpdateError::HealthCheckFailedRolledBack(err.to_string()))
        }
    }
}

fn rollback_binary(exe_path: &Path, backup_path: &Path) {
    let failed_path = append_suffix(exe_path, ".failed");
    if failed_path.exists() {
        let _ = fs::remove_file(&failed_path);
    }
    let _ = fs::rename(exe_path, &failed_path);
    let _ = fs::rename(backup_path, exe_path);
    let _ = fs::remove_file(&failed_path);
}

pub fn cleanup_old_binary(exe_path: &Path) -> std::io::Result<()> {
    let backup_path = backup_binary_path(exe_path);
    if backup_path.exists() {
        fs::remove_file(backup_path)?;
    }
    let new_path = staged_new_path(exe_path);
    if new_path.exists() {
        fs::remove_file(new_path)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use ring::rand::SystemRandom;
    use ring::signature::{Ed25519KeyPair, KeyPair};
    use std::time::{SystemTime, UNIX_EPOCH};

    fn test_keypair() -> (Ed25519KeyPair, [u8; 32]) {
        let rng = SystemRandom::new();
        let pkcs8 = Ed25519KeyPair::generate_pkcs8(&rng).expect("generate ed25519 keypair");
        let kp = Ed25519KeyPair::from_pkcs8(pkcs8.as_ref()).expect("parse pkcs8");
        let mut pub_bytes = [0u8; 32];
        pub_bytes.copy_from_slice(kp.public_key().as_ref());
        (kp, pub_bytes)
    }

    fn temp_exe(name: &str) -> (PathBuf, PathBuf) {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("clock")
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("hb-updater-{name}-{nanos}"));
        fs::create_dir_all(&dir).expect("create temp dir");
        let exe = dir.join("agent-core.bin");
        (dir, exe)
    }

    #[test]
    fn verifies_valid_signature_and_rejects_tampered_bytes() {
        let (kp, pubkey) = test_keypair();
        let artifact = b"hummingbird-agent-v0.3.0";
        let sig = kp.sign(artifact);

        verify_update_signature(&pubkey, artifact, sig.as_ref())
            .expect("valid signature must pass");

        let mut tampered = artifact.to_vec();
        tampered[0] ^= 0xff;
        let err = verify_update_signature(&pubkey, &tampered, sig.as_ref())
            .expect_err("tampered bytes must fail");
        assert!(matches!(err, UpdateError::InvalidSignature));

        let bad_sig = [0u8; 64];
        let err2 = verify_update_signature(&pubkey, artifact, &bad_sig)
            .expect_err("invalid signature must fail");
        assert!(matches!(err2, UpdateError::InvalidSignature));
    }

    #[test]
    fn swaps_and_rolls_back_when_health_check_fails() {
        let (kp, pubkey) = test_keypair();
        let (dir, exe_path) = temp_exe("rollback");
        let original = b"original-binary-v1";
        let updated = b"new-binary-v2";
        fs::write(&exe_path, original).expect("write original");

        let sig = kp.sign(updated);
        let err = apply_staged_update_with_check(
            &exe_path,
            updated,
            sig.as_ref(),
            &pubkey,
            |candidate| {
                let bytes = fs::read(candidate)?;
                assert_eq!(bytes, updated);
                Ok(false)
            },
        )
        .expect_err("failed health check must roll back");

        assert!(matches!(err, UpdateError::HealthCheckFailedRolledBack(_)));
        assert_eq!(fs::read(&exe_path).expect("read restored"), original);
        assert!(!backup_binary_path(&exe_path).exists());

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn applies_update_and_cleans_up_backup_on_boot() {
        let (kp, pubkey) = test_keypair();
        let (dir, exe_path) = temp_exe("success");
        fs::write(&exe_path, b"original-binary-v1").expect("write original");

        let updated = b"new-binary-v2";
        let sig = kp.sign(updated);
        let outcome = apply_staged_update_with_check(
            &exe_path,
            updated,
            sig.as_ref(),
            &pubkey,
            |_| Ok(true),
        )
        .expect("healthy update must succeed");

        assert_eq!(fs::read(&exe_path).expect("read updated"), updated);
        assert!(outcome.backup_path.exists());

        cleanup_old_binary(&exe_path).expect("cleanup old binary");
        assert!(!outcome.backup_path.exists());

        let _ = fs::remove_dir_all(&dir);
    }
}
