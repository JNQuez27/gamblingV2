// Builds a release APK as a proper app update:
//   1. bumps the version in app.json (patch by default: 1.0.0 -> 1.0.1) and
//      android.versionCode (+1, which is what Android checks for an update)
//   2. builds the release APK
//   3. copies it to the APK folder as BettingLog-v<version>.apk
// Usage: npm run release            (patch: 1.0.1 -> 1.0.2)
//        npm run release -- minor   (1.0.2 -> 1.1.0)
//        npm run release -- major   (1.1.0 -> 2.0.0)
// Env: APK_DIR (default ../../APK), JAVA_HOME (falls back to Android Studio's JBR).
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const root = path.join(__dirname, '..');
const appJsonPath = path.join(root, 'app.json');
const appJson = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
const expo = appJson.expo;

const part = process.argv[2] || 'patch';
const [major, minor, patch] = expo.version.split('.').map(Number);
const next =
  part === 'major' ? `${major + 1}.0.0` : part === 'minor' ? `${major}.${minor + 1}.0` : `${major}.${minor}.${patch + 1}`;
expo.version = next;
expo.android.versionCode = (expo.android.versionCode || 1) + 1;
const original = fs.readFileSync(appJsonPath, 'utf8');
fs.writeFileSync(appJsonPath, JSON.stringify(appJson, null, 2) + '\n'); // gradle reads it
console.log(`Version ${next} (versionCode ${expo.android.versionCode})`);

const env = { ...process.env };
delete env.MSYS_NO_PATHCONV; // breaks JAVA_HOME resolution in Git Bash
const studioJbr = 'C:/Program Files/Android/Android Studio1/jbr';
if (!env.JAVA_HOME && fs.existsSync(studioJbr)) env.JAVA_HOME = studioJbr;

const gradlew = process.platform === 'win32' ? '.\\gradlew.bat' : './gradlew';
try {
  execSync(`${gradlew} assembleRelease -q`, { cwd: path.join(root, 'android'), stdio: 'inherit', env });
} catch (e) {
  fs.writeFileSync(appJsonPath, original); // a failed build doesn't use up a version
  console.error(`Build failed - version left at ${JSON.parse(original).expo.version}.`);
  process.exit(1);
}

const apkDir = path.resolve(root, process.env.APK_DIR || '../../APK');
fs.mkdirSync(apkDir, { recursive: true });
const out = path.join(apkDir, `BettingLog-v${next}.apk`);
fs.copyFileSync(path.join(root, 'android/app/build/outputs/apk/release/app-release.apk'), out);
console.log(`APK: ${out}`);
