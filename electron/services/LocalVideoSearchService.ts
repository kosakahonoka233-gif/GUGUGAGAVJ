import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import {
  cleanKeywordText,
  rankLocalVideoResults,
  sanitizeTrackQuery,
  type LocalVideoMatchItem,
} from '../../src/utils/trackQuerySanitizer';

const execFileAsync = promisify(execFile);

export const ALLOWED_VIDEO_EXTENSIONS = [
  'mp4',
  'mkv',
  'mov',
  'avi',
  'webm',
  'flv',
  'wmv',
  'm4v',
  'ts',
] as const;

const VIDEO_EXT_SET = new Set<string>(ALLOWED_VIDEO_EXTENSIONS);
const MAX_RESULTS = 15;
const MAX_RAW_FETCH = 45;
const MIN_VIDEO_SIZE_BYTES = 100 * 1024; // 100 KB — eliminates 4 KB macOS AppleDouble (._*) & tiny code/stub files
const JUNK_PATH_SEGMENT_RE =
  /(?:^|[\\/])(?:\$recycle\.bin|\.trashes|__macosx|node_modules|\.git)(?:[\\/]|$)/i;
const EVERYTHING_IPC_TIMEOUT_MS = 1600;
const SPOTLIGHT_TIMEOUT_MS = 2500;

// voidtools Everything SDK (MIT License) IPC constants from everything_ipc.h
// Supports both Everything 1.4 (standard) and Everything 1.5 Alpha named instance
const EVERYTHING_IPC_WNDCLASSES = [
  'EVERYTHING_TASKBAR_NOTIFICATION',
  'EVERYTHING_TASKBAR_NOTIFICATION_(1.5a)',
] as const;

const WM_COPYDATA = 0x004a;
const WM_TIMER = 0x0113;
const MSGFLT_ALLOW = 1;
const EVERYTHING_IPC_COPYDATA_QUERY2W = 18;
const EVERYTHING_IPC_QUERY2_REQUEST_NAME = 0x00000001;
const EVERYTHING_IPC_QUERY2_REQUEST_PATH = 0x00000002;
const EVERYTHING_IPC_QUERY2_REQUEST_FULL_PATH_AND_NAME = 0x00000004;
const EVERYTHING_IPC_QUERY2_REQUEST_EXTENSION = 0x00000008;
const EVERYTHING_IPC_QUERY2_REQUEST_SIZE = 0x00000010;
const EVERYTHING_IPC_SORT_NAME_ASCENDING = 1;
const EVERYTHING_IPC_FOLDER = 0x00000001;
const EVERYTHING_IPC_DRIVE = 0x00000002;
const SMTO_ABORTIFHUNG = 0x0002;
const REPLY_COPYDATA_ID = 0x47564a32; // 'GVJ2'

export type LocalSearchEngineType = 'everything' | 'spotlight' | 'unsupported';
export type LocalSearchStatus =
  | 'ok'
  | 'everything_not_running'
  | 'timeout'
  | 'error'
  | 'unsupported';

export interface LocalVideoSearchResponse {
  engine: LocalSearchEngineType;
  status: LocalSearchStatus;
  queryUsed: string;
  fallbackUsed: boolean;
  items: LocalVideoMatchItem[];
  elapsedMs: number;
  error?: string;
}

export interface LocalVideoEngineStatus {
  platform: NodeJS.Platform;
  engine: LocalSearchEngineType;
  available: boolean;
  error?: string;
}

function formatShortFolder(folderPath: string): string {
  if (!folderPath) return '';
  const normalized = folderPath.replace(/\\/g, '/').replace(/\/+$/, '');
  const parts = normalized.split('/').filter(Boolean);
  if (parts.length <= 3) return folderPath;
  const sep = process.platform === 'win32' ? '\\' : '/';
  const head = process.platform === 'win32' ? parts[0] : `/${parts[0]}`;
  const tail = parts.slice(-2).join(sep);
  return `${head}${sep}…${sep}${tail}`;
}

function isAllowedVideoFile(filePath: string): { ok: boolean; ext: string } {
  const baseName = path.basename(filePath);
  // Reject macOS AppleDouble resource-fork sidecars (e.g. "._video.mkv", 4 KB) & hidden dotfiles
  if (!baseName || baseName.startsWith('._') || baseName.startsWith('.')) {
    return { ok: false, ext: '' };
  }
  // Reject TypeScript declaration/test files and system/trash/dev folders
  const lowerName = baseName.toLowerCase();
  if (
    lowerName.endsWith('.d.ts') ||
    lowerName.endsWith('.spec.ts') ||
    lowerName.endsWith('.test.ts') ||
    JUNK_PATH_SEGMENT_RE.test(filePath)
  ) {
    return { ok: false, ext: '' };
  }
  const ext = path.extname(baseName).replace(/^\./, '').toLowerCase();
  return { ok: VIDEO_EXT_SET.has(ext), ext };
}

/**
 * Verify that a `.ts` file is a real MPEG-2 Transport Stream video (0x47 sync byte every 188/192 bytes)
 * rather than a TypeScript source file.
 */
async function isRealMpegTsVideo(filePath: string): Promise<boolean> {
  let fh: fs.FileHandle | null = null;
  try {
    fh = await fs.open(filePath, 'r');
    const buf = Buffer.alloc(200);
    const { bytesRead } = await fh.read(buf, 0, 200, 0);
    if (bytesRead < 189) return false;
    // Standard 188-byte MPEG-TS packet sync
    if (buf[0] === 0x47 && buf[188] === 0x47) return true;
    // Blu-ray 192-byte M2TS packet sync (4-byte timestamp prefix)
    if (bytesRead >= 197 && buf[4] === 0x47 && buf[196] === 0x47) return true;
    return false;
  } catch {
    return false;
  } finally {
    await fh?.close().catch(() => {});
  }
}

async function filterRealVideoItems(
  items: LocalVideoMatchItem[]
): Promise<LocalVideoMatchItem[]> {
  const checked = await Promise.all(
    items.map(async (item): Promise<LocalVideoMatchItem | null> => {
      if (!isAllowedVideoFile(item.filePath).ok) return null;
      if (item.sizeBytes > 0 && item.sizeBytes < MIN_VIDEO_SIZE_BYTES) return null;
      if (item.extension === 'TS') {
        const isVideo = await isRealMpegTsVideo(item.filePath);
        if (!isVideo) return null;
      }
      return item;
    })
  );
  return checked.filter((x): x is LocalVideoMatchItem => x !== null);
}

/**
 * Parse binary EVERYTHING_IPC_LIST2 reply payload (MIT Everything SDK layout).
 */
export function parseEverythingList2Buffer(
  buf: Buffer,
  maxResults = MAX_RESULTS
): LocalVideoMatchItem[] {
  if (!buf || buf.length < 20) return [];
  const numItems = buf.readUInt32LE(4);
  const requestFlags = buf.readUInt32LE(12);
  const count = Math.min(numItems, maxResults);
  const results: LocalVideoMatchItem[] = [];

  for (let i = 0; i < count; i++) {
    const itemHeaderOff = 20 + i * 8;
    if (itemHeaderOff + 8 > buf.length) break;
    const flags = buf.readUInt32LE(itemHeaderOff);
    const dataOffset = buf.readUInt32LE(itemHeaderOff + 4);

    if ((flags & (EVERYTHING_IPC_FOLDER | EVERYTHING_IPC_DRIVE)) !== 0) {
      continue;
    }

    let cursor = dataOffset;
    let name = '';
    let dirPath = '';
    let fullPath = '';
    let sizeBytes = 0;

    const readUtf16LenPrefixed = (): string => {
      if (cursor + 4 > buf.length) return '';
      const charLen = buf.readUInt32LE(cursor);
      cursor += 4;
      const byteLen = charLen * 2;
      if (cursor + byteLen > buf.length) return '';
      const str = buf.toString('utf16le', cursor, cursor + byteLen);
      cursor += byteLen + 2;
      return str;
    };

    if (requestFlags & EVERYTHING_IPC_QUERY2_REQUEST_NAME) {
      name = readUtf16LenPrefixed();
    }
    if (requestFlags & EVERYTHING_IPC_QUERY2_REQUEST_PATH) {
      dirPath = readUtf16LenPrefixed();
    }
    if (requestFlags & EVERYTHING_IPC_QUERY2_REQUEST_FULL_PATH_AND_NAME) {
      fullPath = readUtf16LenPrefixed();
    }
    if (requestFlags & EVERYTHING_IPC_QUERY2_REQUEST_EXTENSION) {
      readUtf16LenPrefixed();
    }
    if (requestFlags & EVERYTHING_IPC_QUERY2_REQUEST_SIZE) {
      if (cursor + 8 <= buf.length) {
        const big = buf.readBigInt64LE(cursor);
        sizeBytes = big > 0n ? Number(big) : 0;
        cursor += 8;
      }
    }

    const resolvedFull = fullPath || (dirPath && name ? path.win32.join(dirPath, name) : '');
    if (!resolvedFull) continue;

    const { ok, ext } = isAllowedVideoFile(resolvedFull);
    if (!ok) continue;
    if (sizeBytes > 0 && sizeBytes < MIN_VIDEO_SIZE_BYTES) continue;

    const resolvedName = name || path.win32.basename(resolvedFull);
    const resolvedDir = dirPath || path.win32.dirname(resolvedFull);

    results.push({
      filePath: resolvedFull,
      fileName: resolvedName,
      folderPath: resolvedDir,
      shortFolder: formatShortFolder(resolvedDir),
      extension: ext.toUpperCase(),
      sizeBytes,
    });
  }

  return results;
}

/**
 * Build binary EVERYTHING_IPC_QUERY2W buffer (MIT Everything SDK layout).
 */
export function buildEverythingQuery2Buffer(
  replyHwndLow32: number,
  searchTerm: string,
  maxResults = MAX_RAW_FETCH
): Buffer {
  const safeTerm = searchTerm.replace(/[\r\n\0]+/g, ' ').trim();
  const everythingSyntax = [
    'file:',
    `ext:${ALLOWED_VIDEO_EXTENSIONS.join(';')}`,
    'size:>100kb',
    '!._*',
    '!*.d.ts',
    '!\\node_modules\\',
    '!\\$RECYCLE.BIN\\',
    '!\\__MACOSX\\',
    safeTerm,
  ].join(' ');
  const strBuf = Buffer.from(`${everythingSyntax}\0`, 'utf16le');

  // EVERYTHING_IPC_QUERY2 is 7 packed DWORDs = 28 bytes
  const header = Buffer.alloc(28);
  header.writeUInt32LE(replyHwndLow32 >>> 0, 0); // reply_hwnd
  header.writeUInt32LE(REPLY_COPYDATA_ID, 4); // reply_copydata_message
  header.writeUInt32LE(0, 8); // search_flags
  header.writeUInt32LE(0, 12); // offset
  header.writeUInt32LE(Math.min(MAX_RAW_FETCH, Math.max(1, maxResults)), 16); // max_results
  header.writeUInt32LE(
    EVERYTHING_IPC_QUERY2_REQUEST_NAME |
      EVERYTHING_IPC_QUERY2_REQUEST_PATH |
      EVERYTHING_IPC_QUERY2_REQUEST_SIZE,
    20
  ); // request_flags
  header.writeUInt32LE(EVERYTHING_IPC_SORT_NAME_ASCENDING, 24); // sort_type

  return Buffer.concat([header, strBuf]);
}

interface Win32EverythingBindings {
  koffi: typeof import('koffi');
  FindWindowW: (cls: string | null, title: string | null) => unknown;
  GetModuleHandleW: (name: string | null) => unknown;
  RegisterClassExW: (wc: Record<string, unknown>) => number;
  UnregisterClassW: (cls: string, hInst: unknown) => number;
  CreateWindowExW: (
    exStyle: number,
    cls: string,
    title: string,
    style: number,
    x: number,
    y: number,
    w: number,
    h: number,
    parent: unknown,
    menu: unknown,
    hInst: unknown,
    param: unknown
  ) => unknown;
  DestroyWindow: (hwnd: unknown) => number;
  DefWindowProcW: (hwnd: unknown, msg: number, wParam: bigint, lParam: unknown) => bigint;
  SendMessageTimeoutW: (
    hwnd: unknown,
    msg: number,
    wParam: unknown,
    lParam: unknown,
    flags: number,
    timeout: number,
    resultOut: BigUint64Array
  ) => number;
  ChangeWindowMessageFilterEx: (
    hwnd: unknown,
    msg: number,
    action: number,
    changeFilterStruct: unknown
  ) => number;
  GetMessageW: (
    msgOut: Buffer,
    hwnd: unknown,
    min: number,
    max: number
  ) => number;
  TranslateMessage: (msg: Buffer) => number;
  DispatchMessageW: (msg: Buffer) => bigint;
  SetTimer: (hwnd: unknown, id: number, elapseMs: number, timerFunc: unknown) => number;
  KillTimer: (hwnd: unknown, id: number) => number;
  PostQuitMessage: (exitCode: number) => void;
  WndProcProto: unknown;
  COPYDATASTRUCT: unknown;
}

// Module-level lazy cache so Koffi struct/proto names are NEVER registered twice across ON/OFF toggles
let cachedWin32Bindings: Win32EverythingBindings | null = null;

function getWin32Bindings(): Win32EverythingBindings {
  if (cachedWin32Bindings) return cachedWin32Bindings;
  // Lazy require: never loaded on macOS or when Clip Match stays OFF
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const koffi = require('koffi') as typeof import('koffi');
  const user32 = koffi.load('user32.dll');
  const kernel32 = koffi.load('kernel32.dll');

  const WndProcProto = koffi.proto(
    'intptr_t __stdcall GvgjEverythingWndProc(void* hwnd, uint32_t msg, uintptr_t wParam, void* lParam)'
  );

  const WNDCLASSEXW = koffi.struct('GvgjWNDCLASSEXW', {
    cbSize: 'uint32_t',
    style: 'uint32_t',
    lpfnWndProc: koffi.pointer(WndProcProto),
    cbClsExtra: 'int32_t',
    cbWndExtra: 'int32_t',
    hInstance: 'void*',
    hIcon: 'void*',
    hCursor: 'void*',
    hbrBackground: 'void*',
    lpszMenuName: 'str16',
    lpszClassName: 'str16',
    hIconSm: 'void*',
  });

  const COPYDATASTRUCT = koffi.struct('GvgjCOPYDATASTRUCT', {
    dwData: 'uintptr_t',
    cbData: 'uint32_t',
    lpData: 'void*',
  });

  void WNDCLASSEXW;

  cachedWin32Bindings = {
    koffi,
    FindWindowW: user32.func('void* __stdcall FindWindowW(str16 lpClassName, str16 lpWindowName)'),
    GetModuleHandleW: kernel32.func('void* __stdcall GetModuleHandleW(str16 lpModuleName)'),
    RegisterClassExW: user32.func('uint16_t __stdcall RegisterClassExW(const GvgjWNDCLASSEXW* lpwcx)'),
    UnregisterClassW: user32.func('int __stdcall UnregisterClassW(str16 lpClassName, void* hInstance)'),
    CreateWindowExW: user32.func(
      'void* __stdcall CreateWindowExW(uint32_t dwExStyle, str16 lpClassName, str16 lpWindowName, uint32_t dwStyle, int32_t X, int32_t Y, int32_t nWidth, int32_t nHeight, void* hWndParent, void* hMenu, void* hInstance, void* lpParam)'
    ),
    DestroyWindow: user32.func('int __stdcall DestroyWindow(void* hWnd)'),
    DefWindowProcW: user32.func(
      'intptr_t __stdcall DefWindowProcW(void* hWnd, uint32_t Msg, uintptr_t wParam, void* lParam)'
    ),
    SendMessageTimeoutW: user32.func(
      'intptr_t __stdcall SendMessageTimeoutW(void* hWnd, uint32_t Msg, void* wParam, const GvgjCOPYDATASTRUCT* lParam, uint32_t fuFlags, uint32_t uTimeout, _Out_ uint64_t* lpdwResult)'
    ),
    ChangeWindowMessageFilterEx: user32.func(
      'int __stdcall ChangeWindowMessageFilterEx(void* hWnd, uint32_t message, uint32_t action, void* pChangeFilterStruct)'
    ),
    GetMessageW: user32.func(
      'int __stdcall GetMessageW(_Out_ uint8_t* lpMsg, void* hWnd, uint32_t wMsgFilterMin, uint32_t wMsgFilterMax)'
    ),
    TranslateMessage: user32.func('int __stdcall TranslateMessage(const uint8_t* lpMsg)'),
    DispatchMessageW: user32.func('intptr_t __stdcall DispatchMessageW(const uint8_t* lpMsg)'),
    SetTimer: user32.func(
      'uintptr_t __stdcall SetTimer(void* hWnd, uintptr_t nIDEvent, uint32_t uElapse, void* lpTimerFunc)'
    ),
    KillTimer: user32.func('int __stdcall KillTimer(void* hWnd, uintptr_t uIDEvent)'),
    PostQuitMessage: user32.func('void __stdcall PostQuitMessage(int nExitCode)'),
    WndProcProto,
    COPYDATASTRUCT,
  };

  return cachedWin32Bindings;
}

function findRunningEverythingHwnd(w: Win32EverythingBindings): unknown | null {
  for (const cls of EVERYTHING_IPC_WNDCLASSES) {
    const hwnd = w.FindWindowW(cls, null);
    if (hwnd) return hwnd;
  }
  return null;
}

/**
 * Build a valid single-argument Apple Spotlight (`mdfind`) query predicate:
 * - Every keyword token must match `kMDItemFSName` (case- & diacritic-insensitive).
 * - Matches either Spotlight's `public.movie` UTI OR explicit allowed video extensions
 *   (so `.mkv` / `.webm` / `.flv` anime rips are found even on stock macOS without IINA/VLC).
 */
export function buildMacSpotlightPredicate(keyword: string): string {
  const safeKeyword = keyword
    .replace(/["'\\`*?()\0\r\n]+/g, ' ')
    .trim();
  const tokens = safeKeyword.split(/\s+/).filter(Boolean).slice(0, 6);
  if (tokens.length === 0) return '';
  const nameClause = tokens
    .map((tok) => `kMDItemFSName == '*${tok}*'cd`)
    .join(' && ');
  const extClause = ALLOWED_VIDEO_EXTENSIONS.map(
    (ext) => `kMDItemFSName == '*.${ext}'c`
  ).join(' || ');
  return `(${nameClause}) && (kMDItemContentTypeTree == 'public.movie' || ${extClause})`;
}

class LocalVideoSearchService {
  private cache = new Map<string, { ts: number; response: LocalVideoSearchResponse }>();
  private readonly CACHE_TTL_MS = 45_000;
  private classCounter = 0;

  /**
   * Non-blocking check whether the platform's local search engine is ready.
   */
  public checkEngineStatus(): LocalVideoEngineStatus {
    if (process.platform === 'win32') {
      try {
        const w = getWin32Bindings();
        const hwnd = findRunningEverythingHwnd(w);
        return {
          platform: process.platform,
          engine: 'everything',
          available: Boolean(hwnd),
        };
      } catch (err) {
        return {
          platform: process.platform,
          engine: 'everything',
          available: false,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    }
    if (process.platform === 'darwin') {
      return {
        platform: process.platform,
        engine: 'spotlight',
        available: true,
      };
    }
    return {
      platform: process.platform,
      engine: 'unsupported',
      available: false,
    };
  }

  public dispose(): void {
    this.cache.clear();
  }

  /**
   * Query Everything via MIT-licensed WM_COPYDATA IPC protocol (Windows only).
   */
  private queryWindowsEverything(
    keyword: string,
    maxResults = MAX_RESULTS
  ): { status: LocalSearchStatus; items: LocalVideoMatchItem[]; error?: string } {
    let w: Win32EverythingBindings;
    try {
      w = getWin32Bindings();
    } catch (err) {
      return {
        status: 'error',
        items: [],
        error: err instanceof Error ? err.message : String(err),
      };
    }

    const everythingHwnd = findRunningEverythingHwnd(w);
    if (!everythingHwnd) {
      return { status: 'everything_not_running', items: [] };
    }

    const hInstance = w.GetModuleHandleW(null);
    const className = `GvgjEvReply_${process.pid}_${++this.classCounter}`;
    let replyBuf: Buffer | null = null;
    let timedOut = false;

    const wndProcCb = w.koffi.register(
      (hwnd: unknown, msg: number, wParam: bigint, lParam: unknown): number | bigint => {
        if (msg === WM_COPYDATA && lParam) {
          try {
            const cds = w.koffi.decode(lParam, w.COPYDATASTRUCT as never) as {
              dwData: bigint | number;
              cbData: number;
              lpData: unknown;
            };
            const dwDataNum = Number(BigInt(cds.dwData) & 0xffffffffn);
            if (dwDataNum === REPLY_COPYDATA_ID && cds.cbData > 0 && cds.lpData) {
              const rawBytes = w.koffi.decode(
                cds.lpData,
                w.koffi.array('uint8_t', cds.cbData)
              ) as Uint8Array;
              replyBuf = Buffer.from(rawBytes);
              w.PostQuitMessage(0);
              return 1;
            }
          } catch {
            // Ignore malformed message
          }
        } else if (msg === WM_TIMER) {
          timedOut = true;
          w.PostQuitMessage(0);
          return 0;
        }
        return w.DefWindowProcW(hwnd, msg, wParam, lParam);
      },
      w.koffi.pointer(w.WndProcProto as never)
    );

    let replyHwnd: unknown = null;
    let classRegistered = false;
    let timerActive = false;
    try {
      const atom = w.RegisterClassExW({
        cbSize: process.arch === 'x64' || process.arch === 'arm64' ? 80 : 48,
        style: 0,
        lpfnWndProc: wndProcCb,
        cbClsExtra: 0,
        cbWndExtra: 0,
        hInstance,
        hIcon: null,
        hCursor: null,
        hbrBackground: null,
        lpszMenuName: null,
        lpszClassName: className,
        hIconSm: null,
      });
      if (!atom) {
        return {
          status: 'error',
          items: [],
          error: 'Failed to register Win32 IPC reply window class',
        };
      }
      classRegistered = true;

      replyHwnd = w.CreateWindowExW(
        0,
        className,
        '',
        0,
        0,
        0,
        0,
        0,
        null,
        null,
        hInstance,
        null
      );
      if (!replyHwnd) {
        return {
          status: 'error',
          items: [],
          error: 'Failed to create Win32 IPC reply window',
        };
      }

      // Allow elevated Everything processes to send WM_COPYDATA back across UIPI boundary
      try {
        w.ChangeWindowMessageFilterEx(replyHwnd, WM_COPYDATA, MSGFLT_ALLOW, null);
      } catch {
        // Ignore on unsupported older environments
      }

      w.SetTimer(replyHwnd, 1, EVERYTHING_IPC_TIMEOUT_MS, null);
      timerActive = true;

      const hwndAddr = BigInt(w.koffi.address(replyHwnd));
      const replyHwndLow32 = Number(hwndAddr & 0xffffffffn);
      const queryBuf = buildEverythingQuery2Buffer(replyHwndLow32, keyword, maxResults);

      const cdsOut = {
        dwData: EVERYTHING_IPC_COPYDATA_QUERY2W,
        cbData: queryBuf.length,
        lpData: queryBuf,
      };
      const sendRes = new BigUint64Array(1);
      const sent = w.SendMessageTimeoutW(
        everythingHwnd,
        WM_COPYDATA,
        replyHwnd,
        cdsOut,
        SMTO_ABORTIFHUNG,
        EVERYTHING_IPC_TIMEOUT_MS,
        sendRes
      );

      if (!sent) {
        return { status: 'timeout', items: [], error: 'Everything IPC request timed out' };
      }

      // Pump replies on our dedicated hidden replyHwnd until WM_COPYDATA arrives (~5-15ms) or WM_TIMER fires
      const msgBuf = Buffer.alloc(48);
      while (!replyBuf && !timedOut) {
        const ret = w.GetMessageW(msgBuf, replyHwnd, 0, 0);
        if (ret <= 0) break;
        w.TranslateMessage(msgBuf);
        w.DispatchMessageW(msgBuf);
      }

      if (timedOut && !replyBuf) {
        return { status: 'timeout', items: [], error: 'Everything IPC reply timed out' };
      }

      if (!replyBuf) {
        return { status: 'ok', items: [] };
      }

      const parsed = parseEverythingList2Buffer(replyBuf, maxResults);
      return { status: 'ok', items: parsed };
    } catch (err) {
      return {
        status: 'error',
        items: [],
        error: err instanceof Error ? err.message : String(err),
      };
    } finally {
      if (timerActive && replyHwnd) {
        try {
          w.KillTimer(replyHwnd, 1);
        } catch {
          // Ignore
        }
      }
      if (replyHwnd) {
        try {
          w.DestroyWindow(replyHwnd);
        } catch {
          // Ignore
        }
      }
      if (classRegistered) {
        try {
          w.UnregisterClassW(className, hInstance);
        } catch {
          // Ignore
        }
      }
      try {
        w.koffi.unregister(wndProcCb);
      } catch {
        // Ignore
      }
    }
  }

  /**
   * Query macOS Spotlight via native `mdfind` (zero external dependencies).
   */
  private async queryMacSpotlight(
    keyword: string,
    maxResults = MAX_RESULTS
  ): Promise<{ status: LocalSearchStatus; items: LocalVideoMatchItem[]; error?: string }> {
    const predicate = buildMacSpotlightPredicate(keyword);
    if (!predicate) return { status: 'ok', items: [] };

    try {
      const { stdout } = await execFileAsync('mdfind', [predicate], {
        timeout: SPOTLIGHT_TIMEOUT_MS,
        maxBuffer: 2 * 1024 * 1024,
      });

      const rawLines = stdout
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      const candidatePaths: string[] = [];
      for (const p of rawLines) {
        if (isAllowedVideoFile(p).ok) {
          candidatePaths.push(p);
          if (candidatePaths.length >= maxResults * 2) break;
        }
      }

      const items = await Promise.all(
        candidatePaths.slice(0, maxResults).map(async (filePath): Promise<LocalVideoMatchItem | null> => {
          try {
            const st = await fs.stat(filePath);
            if (!st.isFile()) return null;
            const ext = path.extname(filePath).replace(/^\./, '').toUpperCase();
            const dir = path.dirname(filePath);
            return {
              filePath,
              fileName: path.basename(filePath),
              folderPath: dir,
              shortFolder: formatShortFolder(dir),
              extension: ext,
              sizeBytes: st.size,
            };
          } catch {
            return null;
          }
        })
      );

      return {
        status: 'ok',
        items: items.filter((x): x is LocalVideoMatchItem => x !== null),
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isTimeout = /timed out|ETIMEDOUT|killed/i.test(msg);
      return {
        status: isTimeout ? 'timeout' : 'error',
        items: [],
        error: msg,
      };
    }
  }

  private async runSinglePlatformQuery(
    keyword: string
  ): Promise<{
    engine: LocalSearchEngineType;
    status: LocalSearchStatus;
    items: LocalVideoMatchItem[];
    error?: string;
  }> {
    if (process.platform === 'win32') {
      const res = this.queryWindowsEverything(keyword, MAX_RAW_FETCH);
      const filtered =
        res.status === 'ok' ? await filterRealVideoItems(res.items) : res.items;
      return { engine: 'everything', ...res, items: filtered };
    }
    if (process.platform === 'darwin') {
      const res = await this.queryMacSpotlight(keyword, MAX_RAW_FETCH);
      const filtered =
        res.status === 'ok' ? await filterRealVideoItems(res.items) : res.items;
      return { engine: 'spotlight', ...res, items: filtered };
    }
    return { engine: 'unsupported', status: 'unsupported', items: [] };
  }

  public async searchByTrack(params: {
    title: string;
    artist?: string;
    customQuery?: string;
    bypassCache?: boolean;
  }): Promise<LocalVideoSearchResponse> {
    const startedAt = Date.now();
    const manual = params.customQuery ? cleanKeywordText(params.customQuery) : '';
    const sanitized = sanitizeTrackQuery(params.title || '', params.artist || '');
    const primaryQuery = manual || sanitized.primaryQuery;
    const fallbackQuery = manual ? '' : sanitized.fallbackQuery;

    if (!primaryQuery) {
      const engine: LocalSearchEngineType =
        process.platform === 'win32'
          ? 'everything'
          : process.platform === 'darwin'
          ? 'spotlight'
          : 'unsupported';
      return {
        engine,
        status: engine === 'unsupported' ? 'unsupported' : 'ok',
        queryUsed: '',
        fallbackUsed: false,
        items: [],
        elapsedMs: 0,
      };
    }

    const cacheKey = `${primaryQuery.toLowerCase()}||${fallbackQuery.toLowerCase()}`;
    if (!params.bypassCache) {
      const cached = this.cache.get(cacheKey);
      if (cached && Date.now() - cached.ts < this.CACHE_TTL_MS) {
        return cached.response;
      }
    }

    const stage1 = await this.runSinglePlatformQuery(primaryQuery);
    if (stage1.status !== 'ok') {
      return {
        engine: stage1.engine,
        status: stage1.status,
        queryUsed: primaryQuery,
        fallbackUsed: false,
        items: [],
        elapsedMs: Date.now() - startedAt,
        error: stage1.error,
      };
    }

    let merged = [...stage1.items];
    let fallbackUsed = false;

    if (merged.length < 3 && fallbackQuery) {
      const stage2 = await this.runSinglePlatformQuery(fallbackQuery);
      if (stage2.status === 'ok' && stage2.items.length > 0) {
        merged = [...merged, ...stage2.items];
        fallbackUsed = true;
      }
    }

    const ranked = rankLocalVideoResults(merged, primaryQuery, fallbackQuery, MAX_RESULTS);
    const response: LocalVideoSearchResponse = {
      engine: stage1.engine,
      status: 'ok',
      queryUsed: primaryQuery,
      fallbackUsed,
      items: ranked,
      elapsedMs: Date.now() - startedAt,
    };

    if (this.cache.size >= 40) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) this.cache.delete(oldestKey);
    }
    this.cache.set(cacheKey, { ts: Date.now(), response });

    return response;
  }
}

let singleton: LocalVideoSearchService | null = null;

export function getLocalVideoSearchService(): LocalVideoSearchService {
  if (!singleton) {
    singleton = new LocalVideoSearchService();
  }
  return singleton;
}

export function disposeLocalVideoSearchService(): void {
  if (singleton) {
    singleton.dispose();
    singleton = null;
  }
}
