const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { rcedit } = require('rcedit');

/**
 * electron-builder afterPack hook:
 * 1. Replaces Electron's open-source ffmpeg.dll with the Chromium 130
 *    proprietary-codec build (H.264 / HEVC / AAC / MP3) from nwjs-ffmpeg-prebuilt.
 * 2. Embeds build/icon.ico directly into GUGUGAGAVJ.exe via rcedit (works without
 *    Windows Developer Mode / winCodeSign symlink issues) and refreshes Explorer icon cache.
 */
exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;

  const projectDir = context.packager.projectDir;
  const customDll = path.join(projectDir, 'build', 'ffmpeg-win-x64', 'ffmpeg.dll');
  const targetDll = path.join(context.appOutDir, 'ffmpeg.dll');

  if (fs.existsSync(customDll)) {
    fs.copyFileSync(customDll, targetDll);
    console.log(`  • injected H.264/AAC ffmpeg.dll -> ${targetDll}`);
  }

  const exePath = path.join(
    context.appOutDir,
    `${context.packager.appInfo.productFilename}.exe`
  );
  const icoPath = path.join(projectDir, 'build', 'icon.ico');

  if (fs.existsSync(exePath) && fs.existsSync(icoPath)) {
    await rcedit(exePath, {
      icon: icoPath,
      'file-version': '1.1.0.0',
      'product-version': '1.1.0',
      'version-string': {
        ProductName: 'GUGUGAGAVJ',
        FileDescription: 'GUGUGAGAVJ / ググガガVJ — Live Visual Mixing Studio',
        CompanyName: 'GUGUGAGAVJ',
        LegalCopyright: 'Copyright © 2026 GUGUGAGAVJ',
      },
    });
    console.log(`  • embedded custom icon & v1.1.0 metadata -> ${exePath}`);
    try {
      execFileSync('ie4uinit.exe', ['-show'], { stdio: 'ignore' });
    } catch {
      // Ignore if ie4uinit is unavailable
    }
  }

  // Copy bilingual PDF user guides & trilingual quick-start README right next to GUGUGAGAVJ.exe
  const docsDir = path.join(projectDir, 'docs');
  for (const docName of [
    'GUGUGAGAVJ_使用说明_中文.pdf',
    'ググガガVJ_使い方ガイド_日本語.pdf',
    '使用前必读_README.txt',
  ]) {
    const srcDoc = path.join(docsDir, docName);
    if (fs.existsSync(srcDoc)) {
      fs.copyFileSync(srcDoc, path.join(context.appOutDir, docName));
    }
  }
};
