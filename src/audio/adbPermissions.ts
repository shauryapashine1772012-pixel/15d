export const ANDROID_PACKAGE_ID = 'com.aura.spatial16d';

export interface AdbPermissionItem {
  id: string;
  label: string;
  permission: string;
  description: string;
  grantType: 'development' | 'runtime';
}

/**
 * Only permissions that Android actually accepts via `adb shell pm grant`.
 * Install-time normal permissions (MODIFY_AUDIO_SETTINGS, FOREGROUND_SERVICE,
 * FOREGROUND_SERVICE_MEDIA_PLAYBACK, WAKE_LOCK) are declared directly in
 * AndroidManifest.xml by the APK workflow and auto-granted at install time.
 */
export const ADB_GRANT_PERMISSIONS: AdbPermissionItem[] = [
  {
    id: 'dump',
    label: 'Audio Dump (App Effects)',
    permission: 'android.permission.DUMP',
    description: 'Lets Android EQ/spatial apps detect active audio sessions from other apps',
    grantType: 'development',
  },
  {
    id: 'record',
    label: 'Record Audio',
    permission: 'android.permission.RECORD_AUDIO',
    description: 'Pre-grants audio input/session permission without popup prompts',
    grantType: 'runtime',
  },
  {
    id: 'bluetooth',
    label: 'Bluetooth Connect',
    permission: 'android.permission.BLUETOOTH_CONNECT',
    description: 'Detects wireless earbuds/headsets for automatic profile switching (Android 12+)',
    grantType: 'runtime',
  },
  {
    id: 'media',
    label: 'Read Media Audio',
    permission: 'android.permission.READ_MEDIA_AUDIO',
    description: 'Allows reading local MP3/FLAC/WAV songs on Android 13+',
    grantType: 'runtime',
  },
  {
    id: 'notify',
    label: 'Post Notifications',
    permission: 'android.permission.POST_NOTIFICATIONS',
    description: 'Keeps background playback notification controls active on Android 13+',
    grantType: 'runtime',
  },
];

export const MANIFEST_ONLY_PERMISSIONS = [
  'android.permission.MODIFY_AUDIO_SETTINGS',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
  'android.permission.WAKE_LOCK',
];

export function buildAdbGrantCommand(
  permission: string,
  packageId: string = ANDROID_PACKAGE_ID,
): string {
  return `adb shell pm grant ${packageId} ${permission}`;
}

export function buildAdbBatteryExemptCommand(
  packageId: string = ANDROID_PACKAGE_ID,
): string {
  return `adb shell dumpsys deviceidle whitelist +${packageId}`;
}

export function buildAllAdbCommands(
  packageId: string = ANDROID_PACKAGE_ID,
): string {
  const grants = ADB_GRANT_PERMISSIONS.map((item) =>
    buildAdbGrantCommand(item.permission, packageId),
  );
  return [...grants, buildAdbBatteryExemptCommand(packageId)].join('\n');
}

export function buildAdbVerifyCommand(
  packageId: string = ANDROID_PACKAGE_ID,
): string {
  const names = ADB_GRANT_PERMISSIONS.map((item) =>
    item.permission.replace('android.permission.', ''),
  ).join('|');
  return `adb shell dumpsys package ${packageId} | grep -E "${names}"`;
}
