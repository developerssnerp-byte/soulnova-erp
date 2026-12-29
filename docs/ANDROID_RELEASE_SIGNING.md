# SoulNova Android release signing

The debug APK workflow does not need a private signing key. A distributable release APK must be signed with the project's protected Android keystore.

Configure these GitHub Actions repository secrets before running **SoulNova signed Android release APK**:

- `ANDROID_KEYSTORE_BASE64`: base64-encoded JKS/PKCS12 keystore file.
- `ANDROID_KEY_ALIAS`: alias of the release key.
- `ANDROID_KEYSTORE_PASSWORD`: keystore password.
- `ANDROID_KEY_PASSWORD`: private key password.
- `VITE_SUPABASE_PUBLISHABLE_KEY`: the project's public/publishable Supabase key, required at build time.

Keep the original keystore and passwords in a secure password manager and encrypted backup. Never commit the keystore, paste it into chat, or print secrets in workflow logs. The release workflow writes the keystore only to the ephemeral GitHub runner, configures Gradle from protected secrets, builds `assembleRelease`, verifies the APK signature with `apksigner`, and uploads the signed APK artifact.

Do not rotate or replace a signing key after distributing an APK unless you have a planned Android app-signing key migration. If the project has no existing release keystore, create and securely back up one before setting these secrets.
