import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  CustomFxItem,
  CustomFxParamValue,
  CustomFxSaveShaderInput,
  CustomFxSaveVideoInput,
} from '../../src/types/customFx';

const MAX_SHADER_BYTES = 256 * 1024; // 256 KB safety cap for GLSL/ISF text files
const ALLOWED_VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov', '.mkv', '.m4v', '.ogg', '.ogv']);

interface StoredManifestEntry {
  id: string;
  name: string;
  kind: CustomFxItem['kind'];
  format?: CustomFxItem['format'];
  shaderFile?: string;
  videoMode?: CustomFxItem['videoMode'];
  videoFileName?: string;
  videoFilePath?: string;
  lumaSoftness?: number;
  lumaInvert?: boolean;
  stingerCutPoint?: number;
  builtinStarter?: boolean;
  savedParams?: Record<string, CustomFxParamValue>;
  createdAt: number;
  updatedAt: number;
}

interface CustomFxManifest {
  version: number;
  seededStarters: boolean;
  items: StoredManifestEntry[];
}

export type RegisterLocalFileFn = (filePath: string) => { url: string; needsRemux: boolean };

function sanitizeId(raw?: string): string {
  if (raw && /^[a-zA-Z0-9_-]{3,64}$/.test(raw)) return raw;
  return `cfx_${crypto.randomBytes(6).toString('hex')}`;
}

export class CustomFxStorage {
  private baseDir: string;
  private shadersDir: string;
  private videosDir: string;
  private manifestPath: string;
  private registerLocalFile: RegisterLocalFileFn;

  constructor(userDataDir: string, registerLocalFile: RegisterLocalFileFn) {
    this.baseDir = path.join(userDataDir, 'custom-fx');
    this.shadersDir = path.join(this.baseDir, 'shaders');
    this.videosDir = path.join(this.baseDir, 'videos');
    this.manifestPath = path.join(this.baseDir, 'manifest.json');
    this.registerLocalFile = registerLocalFile;
  }

  private ensureDirs(): void {
    fs.mkdirSync(this.shadersDir, { recursive: true });
    fs.mkdirSync(this.videosDir, { recursive: true });
  }

  private readManifest(): CustomFxManifest {
    try {
      if (!fs.existsSync(this.manifestPath)) {
        return { version: 1, seededStarters: false, items: [] };
      }
      const raw = fs.readFileSync(this.manifestPath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<CustomFxManifest>;
      return {
        version: typeof parsed.version === 'number' ? parsed.version : 1,
        seededStarters: Boolean(parsed.seededStarters),
        items: Array.isArray(parsed.items) ? parsed.items : [],
      };
    } catch {
      return { version: 1, seededStarters: false, items: [] };
    }
  }

  private writeManifest(manifest: CustomFxManifest): void {
    this.ensureDirs();
    const tmpPath = `${this.manifestPath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(manifest, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.manifestPath);
  }

  private hydrateEntry(entry: StoredManifestEntry): CustomFxItem | null {
    if (entry.kind === 'transition-video') {
      const filePath = entry.videoFilePath || '';
      if (!filePath || !fs.existsSync(filePath)) {
        return {
          id: entry.id,
          name: entry.name,
          kind: 'transition-video',
          videoMode: entry.videoMode ?? 'luma',
          videoFileName: entry.videoFileName ?? path.basename(filePath),
          videoFilePath: filePath,
          streamUrl: '',
          lumaSoftness: entry.lumaSoftness ?? 0.08,
          lumaInvert: entry.lumaInvert ?? false,
          stingerCutPoint: entry.stingerCutPoint ?? 0.5,
          builtinStarter: entry.builtinStarter,
          createdAt: entry.createdAt,
          updatedAt: entry.updatedAt,
        };
      }
      const registered = this.registerLocalFile(filePath);
      return {
        id: entry.id,
        name: entry.name,
        kind: 'transition-video',
        videoMode: entry.videoMode ?? 'luma',
        videoFileName: entry.videoFileName ?? path.basename(filePath),
        videoFilePath: filePath,
        streamUrl: registered.url,
        lumaSoftness: entry.lumaSoftness ?? 0.08,
        lumaInvert: entry.lumaInvert ?? false,
        stingerCutPoint: entry.stingerCutPoint ?? 0.5,
        builtinStarter: entry.builtinStarter,
        createdAt: entry.createdAt,
        updatedAt: entry.updatedAt,
      };
    }

    let code = '';
    if (entry.shaderFile) {
      const fullShaderPath = path.join(this.shadersDir, path.basename(entry.shaderFile));
      if (fs.existsSync(fullShaderPath)) {
        try {
          code = fs.readFileSync(fullShaderPath, 'utf8');
        } catch {
          return null;
        }
      }
    }

    return {
      id: entry.id,
      name: entry.name,
      kind: entry.kind,
      format: entry.format,
      code,
      builtinStarter: entry.builtinStarter,
      savedParams: entry.savedParams,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
    };
  }

  list(): { seededStarters: boolean; items: CustomFxItem[] } {
    const manifest = this.readManifest();
    const items: CustomFxItem[] = [];
    for (const entry of manifest.items) {
      const hydrated = this.hydrateEntry(entry);
      if (hydrated) items.push(hydrated);
    }
    return {
      seededStarters: manifest.seededStarters,
      items,
    };
  }

  seedStarters(starters: CustomFxSaveShaderInput[], force = false): CustomFxItem[] {
    const manifest = this.readManifest();
    if (manifest.seededStarters && !force) {
      return this.list().items;
    }
    this.ensureDirs();
    const now = Date.now();

    for (const starter of starters) {
      const id = sanitizeId(starter.id);
      const ext = starter.format === 'isf' ? '.fs' : '.glsl';
      const shaderFile = `${id}${ext}`;
      const existingIdx = manifest.items.findIndex((i) => i.id === id);

      if (existingIdx >= 0 && !force) continue;

      fs.writeFileSync(path.join(this.shadersDir, shaderFile), starter.code, 'utf8');
      const entry: StoredManifestEntry = {
        id,
        name: starter.name.trim() || id,
        kind: starter.kind,
        format: starter.format,
        shaderFile,
        builtinStarter: true,
        savedParams: starter.savedParams,
        createdAt: existingIdx >= 0 ? manifest.items[existingIdx].createdAt : now,
        updatedAt: now,
      };
      if (existingIdx >= 0) {
        manifest.items[existingIdx] = entry;
      } else {
        manifest.items.push(entry);
      }
    }

    manifest.seededStarters = true;
    this.writeManifest(manifest);
    return this.list().items;
  }

  saveShader(input: CustomFxSaveShaderInput): CustomFxItem {
    const rawBytes = Buffer.byteLength(input.code ?? '', 'utf8');
    if (rawBytes === 0) {
      throw new Error('Shader code cannot be empty.');
    }
    if (rawBytes > MAX_SHADER_BYTES) {
      throw new Error(`Shader file is too large (${Math.round(rawBytes / 1024)} KB > 256 KB limit).`);
    }

    this.ensureDirs();
    const manifest = this.readManifest();
    const id = sanitizeId(input.id);
    const now = Date.now();
    const ext = input.format === 'isf' ? '.fs' : '.glsl';
    const shaderFile = `${id}${ext}`;

    fs.writeFileSync(path.join(this.shadersDir, shaderFile), input.code, 'utf8');

    const existingIdx = manifest.items.findIndex((i) => i.id === id);
    const prev = existingIdx >= 0 ? manifest.items[existingIdx] : undefined;

    // Clean up old shader file if extension changed (.fs <-> .glsl)
    if (prev?.shaderFile && prev.shaderFile !== shaderFile) {
      const oldPath = path.join(this.shadersDir, path.basename(prev.shaderFile));
      if (fs.existsSync(oldPath)) {
        try {
          fs.unlinkSync(oldPath);
        } catch {
          // Ignore cleanup errors
        }
      }
    }

    const entry: StoredManifestEntry = {
      id,
      name: input.name.trim() || 'Untitled FX',
      kind: input.kind,
      format: input.format,
      shaderFile,
      builtinStarter: input.builtinStarter ?? prev?.builtinStarter ?? false,
      savedParams: input.savedParams ?? prev?.savedParams,
      createdAt: prev?.createdAt ?? now,
      updatedAt: now,
    };

    if (existingIdx >= 0) {
      manifest.items[existingIdx] = entry;
    } else {
      manifest.items.unshift(entry);
    }
    this.writeManifest(manifest);

    return {
      id: entry.id,
      name: entry.name,
      kind: entry.kind,
      format: entry.format,
      code: input.code,
      builtinStarter: entry.builtinStarter,
      savedParams: entry.savedParams,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
    };
  }

  saveVideoTransition(input: CustomFxSaveVideoInput): CustomFxItem {
    const srcPath = input.videoFilePath;
    if (!srcPath || !fs.existsSync(srcPath)) {
      throw new Error('Selected video transition file does not exist.');
    }
    const ext = path.extname(srcPath).toLowerCase();
    if (!ALLOWED_VIDEO_EXTS.has(ext)) {
      throw new Error(`Unsupported video extension: ${ext}`);
    }

    this.ensureDirs();
    const manifest = this.readManifest();
    const id = sanitizeId(input.id);
    const now = Date.now();
    const existingIdx = manifest.items.findIndex((i) => i.id === id);
    const prev = existingIdx >= 0 ? manifest.items[existingIdx] : undefined;

    // Copy imported transition clip into userData/custom-fx/videos/ if not already inside it,
    // so moving/deleting the original download folder never breaks a live gig transition.
    const normalizedBase = path.resolve(this.videosDir);
    const normalizedSrc = path.resolve(srcPath);
    let storedPath = normalizedSrc;
    if (!normalizedSrc.startsWith(normalizedBase)) {
      storedPath = path.join(this.videosDir, `${id}${ext}`);
      fs.copyFileSync(normalizedSrc, storedPath);
    }

    const fileName = input.videoFileName?.trim() || path.basename(srcPath);
    const entry: StoredManifestEntry = {
      id,
      name: input.name.trim() || path.parse(fileName).name,
      kind: 'transition-video',
      videoMode: input.videoMode,
      videoFileName: fileName,
      videoFilePath: storedPath,
      lumaSoftness:
        typeof input.lumaSoftness === 'number'
          ? Math.max(0.005, Math.min(0.4, input.lumaSoftness))
          : prev?.lumaSoftness ?? 0.08,
      lumaInvert:
        typeof input.lumaInvert === 'boolean'
          ? input.lumaInvert
          : prev?.lumaInvert ?? false,
      stingerCutPoint:
        typeof input.stingerCutPoint === 'number'
          ? Math.max(0.05, Math.min(0.95, input.stingerCutPoint))
          : prev?.stingerCutPoint ?? 0.5,
      createdAt: prev?.createdAt ?? now,
      updatedAt: now,
    };

    if (existingIdx >= 0) {
      manifest.items[existingIdx] = entry;
    } else {
      manifest.items.unshift(entry);
    }
    this.writeManifest(manifest);

    const registered = this.registerLocalFile(storedPath);
    return {
      id: entry.id,
      name: entry.name,
      kind: 'transition-video',
      videoMode: entry.videoMode,
      videoFileName: entry.videoFileName,
      videoFilePath: storedPath,
      streamUrl: registered.url,
      lumaSoftness: entry.lumaSoftness,
      lumaInvert: entry.lumaInvert,
      stingerCutPoint: entry.stingerCutPoint,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
    };
  }

  updateSavedParams(id: string, savedParams: Record<string, CustomFxParamValue>): boolean {
    const manifest = this.readManifest();
    const item = manifest.items.find((i) => i.id === id);
    if (!item) return false;
    item.savedParams = savedParams;
    item.updatedAt = Date.now();
    this.writeManifest(manifest);
    return true;
  }

  delete(id: string): boolean {
    const manifest = this.readManifest();
    const idx = manifest.items.findIndex((i) => i.id === id);
    if (idx < 0) return false;
    const [removed] = manifest.items.splice(idx, 1);
    this.writeManifest(manifest);

    if (removed.shaderFile) {
      const fullPath = path.join(this.shadersDir, path.basename(removed.shaderFile));
      if (fs.existsSync(fullPath)) {
        try {
          fs.unlinkSync(fullPath);
        } catch {
          // Ignore file unlink failure
        }
      }
    }
    if (removed.videoFilePath) {
      const normalizedBase = path.resolve(this.videosDir);
      const normalizedTarget = path.resolve(removed.videoFilePath);
      if (normalizedTarget.startsWith(normalizedBase) && fs.existsSync(normalizedTarget)) {
        try {
          fs.unlinkSync(normalizedTarget);
        } catch {
          // Ignore file unlink failure
        }
      }
    }
    return true;
  }

  getFolderPath(): string {
    this.ensureDirs();
    return this.baseDir;
  }
}
