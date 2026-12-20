const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

/**
 * electron-builder afterPack hook:
 * - Windows:
 *   1. Replaces Electron's open-source ffmpeg.dll with the Chromium 130
 *      proprietary-codec build (H.264 / HEVC / AAC / MP3) from nwjs-ffmpeg-prebuilt.
 *   2. Embeds build/icon.ico directly into GUGUGAGAVJ.exe via rcedit.
 * - macOS:
 *   1. Replaces Electron Framework's libffmpeg.dylib with proprietary H.264/AAC libffmpeg.dylib.
 *   2. Marks bundled bin/yt-dlp & bin/shazam_recognize executable.
 *   3. Re-signs the .app bundle ad-hoc so Apple Silicon Gatekeeper/dyld accepts the swapped dylib.
 */
exports.default = async function afterPack(context) {
  const projectDir = context.packager.projectDir;

  if (context.electronPlatformName === 'darwin') {
    const appPath = path.join(
      context.appOutDir,
      `${context.packager.appInfo.productFilename}.app`
    );
    const archName = context.arch === 3 ? 'arm64' : 'x64';
    const customDylib = path.join(
      projectDir,
      'build',
      `ffmpeg-mac-${archName}`,
      'libffmpeg.dylib'
    );
    const targetDylib = path.join(
      appPath,
      'Contents',
      'Frameworks',
      'Electron Framework.framework',
      'Versions',
      'A',
      'Libraries',
      'libffmpeg.dylib'
    );

    if (fs.existsSync(customDylib) && fs.existsSync(targetDylib)) {
      fs.copyFileSync(customDylib, targetDylib);
      fs.chmodSync(targetDylib, 0o755);
      console.log(`  • injected H.264/AAC libffmpeg.dylib (${archName}) -> ${targetDylib}`);
    }

    const binDir = path.join(appPath, 'Contents', 'Resources', 'bin');
    for (const binName of ['yt-dlp', 'shazam_recognize']) {
      const binPath = path.join(binDir, binName);
      if (fs.existsSync(binPath)) {
        fs.chmodSync(binPath, 0o755);
        console.log(`  • chmod +x ${binPath}`);
      }
    }

    try {
      execFileSync('codesign', ['--force', '--deep', '--sign', '-', appPath], {
        stdio: 'inherit',
      });
      console.log(`  • ad-hoc codesigned ${appPath}`);
    } catch (err) {
      console.warn(`  • codesign warning: ${err.message}`);
    }
    return;
  }

  if (context.electronPlatformName !== 'win32') return;

  const { rcedit } = require('rcedit');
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
    const appVer = context.packager.appInfo.version || '1.3.2';
    const fileVer = appVer.split('.').length === 3 ? `${appVer}.0` : appVer;
    await rcedit(exePath, {
      icon: icoPath,
      'file-version': fileVer,
      'product-version': appVer,
      'version-string': {
        ProductName: 'GUGUGAGAVJ',
        FileDescription: 'GUGUGAGAVJ / ググガガVJ — Live Visual Mixing Studio',
        CompanyName: 'GUGUGAGAVJ',
        LegalCopyright: 'Copyright © 2026 GUGUGAGAVJ',
      },
    });
    console.log(`  • embedded custom icon & v${appVer} metadata -> ${exePath}`);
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
