import type {
  CustomFxParamDef,
  CustomFxSaveShaderInput,
  CustomShaderFormat,
} from '../types/customFx';

export interface TranspiledCustomShader {
  format: CustomShaderFormat;
  fragmentSource: string;
  headerLineCount: number;
  params: CustomFxParamDef[];
  usesFeedback: boolean;
  safetyError: string | null;
}

const MAX_SHADER_CHARS = 256 * 1024;
const MAX_LOOP_ITERATIONS = 128;

const BUILTIN_FILTER_UNIFORMS = new Set([
  'uTex',
  'uPrevTex',
  'inputImage',
  'uTime',
  'TIME',
  'uBeat',
  'uResolution',
  'RENDERSIZE',
  'uFrameIndex',
  'FRAMEINDEX',
  'uMasterOpacity',
  'uBlackout',
  'PASSINDEX',
  'TIMEDELTA',
  'DATE',
]);

const BUILTIN_TRANSITION_UNIFORMS = new Set([
  'uFromTex',
  'uToTex',
  'progress',
  'ratio',
  'uTime',
  'uBeat',
  'uResolution',
  'uFrameIndex',
]);

function stripGlslComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\/\/[^\n]*/g, '');
}

/**
 * Lightweight GPU-driver safety guard against obvious Windows TDR freeze patterns
 * (unbounded while/do loops or huge static for-loops > 128 iterations).
 */
export function validateShaderSafety(rawCode: string): string | null {
  if (!rawCode || !rawCode.trim()) {
    return 'Shader code is empty.';
  }
  if (rawCode.length > MAX_SHADER_CHARS) {
    return 'Shader code exceeds the 256 KB safety limit.';
  }

  const stripped = stripGlslComments(rawCode);

  if (/\bwhile\s*\(/i.test(stripped)) {
    return 'Safety guard: `while (...)` loops are blocked to prevent GPU driver freezes (TDR). Use a bounded `for` loop (<= 128 iterations).';
  }
  if (/\bdo\s*\{/i.test(stripped)) {
    return 'Safety guard: `do { ... } while` loops are blocked to prevent GPU driver freezes (TDR). Use a bounded `for` loop (<= 128 iterations).';
  }

  // Inspect static for-loop bounds: `for (int i = 0; i < 500; i++)`
  const forRegex = /\bfor\s*\(([^;]*);([^;]*);([^)]*)\)/g;
  let match: RegExpExecArray | null;
  while ((match = forRegex.exec(stripped)) !== null) {
    const cond = match[2];
    const boundMatch = /[<>]=?\s*(-?\d+(?:\.\d+)?)/.exec(cond);
    if (boundMatch) {
      const bound = Math.abs(Number(boundMatch[1]));
      if (Number.isFinite(bound) && bound > MAX_LOOP_ITERATIONS) {
        return `Safety guard: loop bound (${bound}) exceeds the ${MAX_LOOP_ITERATIONS}-iteration limit to protect live 30fps performance.`;
      }
    }
  }

  return null;
}

interface IsfInputJson {
  NAME?: string;
  LABEL?: string;
  TYPE?: string;
  DEFAULT?: unknown;
  MIN?: unknown;
  MAX?: unknown;
}

interface IsfHeaderJson {
  DESCRIPTION?: string;
  CREDIT?: string;
  INPUTS?: IsfInputJson[];
}

function parseIsfHeader(rawCode: string): {
  header: IsfHeaderJson;
  body: string;
  removedLines: number;
} | null {
  const m = /^\s*\/\*(\{[\s\S]*?\})\*\//.exec(rawCode);
  if (!m) return null;
  try {
    const parsed = JSON.parse(m[1]) as IsfHeaderJson;
    if (!parsed || typeof parsed !== 'object') return null;
    const prefix = m[0];
    const removedLines = prefix.split('\n').length - 1;
    // Preserve line count alignment by replacing header block with newlines
    const body = '\n'.repeat(removedLines) + rawCode.slice(prefix.length);
    return { header: parsed, body, removedLines };
  } catch {
    return null;
  }
}

function toFiniteNumber(val: unknown, fallback: number): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function toRgbaArray(val: unknown): [number, number, number, number] {
  if (Array.isArray(val) && val.length >= 3) {
    return [
      Math.max(0, Math.min(1, toFiniteNumber(val[0], 1))),
      Math.max(0, Math.min(1, toFiniteNumber(val[1], 1))),
      Math.max(0, Math.min(1, toFiniteNumber(val[2], 1))),
      val.length >= 4 ? Math.max(0, Math.min(1, toFiniteNumber(val[3], 1))) : 1,
    ];
  }
  return [1, 1, 1, 1];
}

function stripVersionAndPrecision(code: string): string {
  return code
    .replace(/^\s*#version\s+[^\n]*$/gm, '')
    .replace(/^\s*precision\s+(?:lowp|mediump|highp)\s+float\s*;\s*$/gm, '');
}

function inferRangeFromDefault(def: number): { min: number; max: number; step: number } {
  if (def >= 0 && def <= 1) return { min: 0, max: 1, step: 0.01 };
  if (def > 1 && def <= 10) return { min: 0, max: Math.ceil(def * 2), step: 0.05 };
  if (def > 10) return { min: 0, max: Math.ceil(def * 2), step: 1 };
  if (def < 0 && def >= -1) return { min: -1, max: 1, step: 0.01 };
  const span = Math.max(1, Math.abs(def) * 2);
  return { min: -span, max: span, step: span > 10 ? 0.5 : 0.05 };
}

/**
 * Extract `uniform float/bool/vec4 name; // = default [min..max]` declarations from GLSL / GL-Transitions.
 */
function parseGlslUniformParams(
  code: string,
  ignoreNames: Set<string>
): CustomFxParamDef[] {
  const params: CustomFxParamDef[] = [];
  const seen = new Set<string>();
  const regex =
    /^\s*uniform\s+(float|bool|vec4|int)\s+([A-Za-z_][A-Za-z0-9_]*)\s*(?:=\s*([^;]+))?;([^\n]*)$/gm;

  let m: RegExpExecArray | null;
  while ((m = regex.exec(code)) !== null) {
    const glType = m[1];
    const name = m[2];
    const inlineInit = m[3]?.trim();
    const comment = m[4] ?? '';

    if (ignoreNames.has(name) || seen.has(name)) continue;
    seen.add(name);

    const commentDefaultMatch = /\/\/\s*=\s*([^\[\n]+)/.exec(comment);
    const rawDefault = commentDefaultMatch ? commentDefaultMatch[1].trim() : inlineInit;
    const rangeMatch = /\[\s*(-?\d+(?:\.\d+)?)\s*\.\.\s*(-?\d+(?:\.\d+)?)\s*\]/.exec(comment);

    if (glType === 'bool') {
      const defBool = rawDefault ? rawDefault.toLowerCase() === 'true' || rawDefault === '1' : false;
      params.push({
        name,
        label: name,
        type: 'bool',
        defaultValue: defBool,
      });
    } else if (glType === 'vec4') {
      const nums = (rawDefault ?? '').match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
      params.push({
        name,
        label: name,
        type: 'color',
        defaultValue: toRgbaArray(nums),
      });
    } else {
      const defNum = rawDefault ? toFiniteNumber(rawDefault.replace(/f$/i, ''), 0.5) : 0.5;
      const inferred = inferRangeFromDefault(defNum);
      const min = rangeMatch ? Number(rangeMatch[1]) : inferred.min;
      const max = rangeMatch ? Number(rangeMatch[2]) : inferred.max;
      const step = glType === 'int' ? 1 : (max - min) > 20 ? 0.5 : (max - min) > 4 ? 0.05 : 0.01;
      params.push({
        name,
        label: name,
        type: 'float',
        defaultValue: Math.max(min, Math.min(max, defNum)),
        min,
        max,
        step,
      });
    }
  }

  return params;
}

export function detectShaderFormat(
  rawCode: string,
  kind: 'filter-shader' | 'transition-shader'
): CustomShaderFormat {
  if (kind === 'transition-shader') return 'gl-transition';
  if (/^\s*\/\*\{[\s\S]*?\}\*\//.test(rawCode)) return 'isf';
  return 'glsl';
}

/**
 * Transpiles user ISF (.fs), native GLSL filters, or GL Transitions (.glsl)
 * into a clean, ready-to-compile WebGL 2.0 (`#version 300 es`) fragment shader.
 */
export function transpileCustomShader(
  rawCode: string,
  kind: 'filter-shader' | 'transition-shader'
): TranspiledCustomShader {
  const safetyError = validateShaderSafety(rawCode);
  const detectedFormat = detectShaderFormat(rawCode, kind);

  if (safetyError) {
    return {
      format: detectedFormat,
      fragmentSource: '',
      headerLineCount: 0,
      params: [],
      usesFeedback: false,
      safetyError,
    };
  }

  if (kind === 'transition-shader') {
    const cleaned = stripVersionAndPrecision(rawCode)
      // Remove uniform initializers that some GLSL 1.0 transition snippets include inside uniform lines
      .replace(
        /^(\s*uniform\s+(?:float|int|bool|vec[234]|ivec[234])\s+[A-Za-z_][A-Za-z0-9_]*)\s*=\s*[^;]+;/gm,
        '$1;'
      );

    const params = parseGlslUniformParams(rawCode, BUILTIN_TRANSITION_UNIFORMS);
    const usesBuiltInTransitionFn = /\bvec4\s+transition\s*\(\s*vec2\b/.test(
      stripGlslComments(cleaned)
    );

    const headerLines = [
      '#version 300 es',
      'precision highp float;',
      'in vec2 vUv;',
      'out vec4 _cfx_fragColor;',
      'uniform sampler2D uFromTex;',
      'uniform sampler2D uToTex;',
      'uniform float progress;',
      'uniform float ratio;',
      'uniform float uTime;',
      'uniform float uBeat;',
      'uniform vec2 uResolution;',
      'uniform int uFrameIndex;',
      '#define texture2D texture',
      'vec4 getFromColor(vec2 uv) { return texture(uFromTex, clamp(uv, 0.0, 1.0)); }',
      'vec4 getToColor(vec2 uv) { return texture(uToTex, clamp(uv, 0.0, 1.0)); }',
    ];

    if (!usesBuiltInTransitionFn) {
      // Allow custom shaders that define their own `void main()` with gl_FragColor / fragColor
      const hasExplicitOut = /\bout\s+vec4\s+fragColor\b/.test(stripGlslComments(cleaned));
      if (!hasExplicitOut) {
        headerLines.push('#define gl_FragColor _cfx_fragColor');
      }
      const header = `${headerLines.join('\n')}\n`;
      return {
        format: 'gl-transition',
        fragmentSource: hasExplicitOut
          ? `${headerLines.filter((l) => l !== 'out vec4 _cfx_fragColor;').join('\n')}\n${cleaned}`
          : `${header}${cleaned}`,
        headerLineCount: headerLines.length,
        params,
        usesFeedback: false,
        safetyError: null,
      };
    }

    const header = `${headerLines.join('\n')}\n`;
    const footer = `\nvoid main() {\n  vec4 c = transition(vUv);\n  _cfx_fragColor = vec4(clamp(c.rgb, 0.0, 1.0), 1.0);\n}\n`;

    return {
      format: 'gl-transition',
      fragmentSource: `${header}${cleaned}${footer}`,
      headerLineCount: headerLines.length,
      params,
      usesFeedback: false,
      safetyError: null,
    };
  }

  // --- Filter Shader (ISF or Native GLSL) ---
  const isf = parseIsfHeader(rawCode);
  if (isf) {
    const params: CustomFxParamDef[] = [];
    const uniformDecls: string[] = [];

    for (const inp of isf.header.INPUTS ?? []) {
      const name = typeof inp.NAME === 'string' ? inp.NAME.trim() : '';
      if (!name || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) continue;
      if (BUILTIN_FILTER_UNIFORMS.has(name)) continue;

      const type = (inp.TYPE ?? '').toLowerCase();
      const label = typeof inp.LABEL === 'string' && inp.LABEL.trim() ? inp.LABEL.trim() : name;

      if (type === 'image') {
        // Secondary image inputs fall back to primary input texture cleanly
        uniformDecls.push(`#define ${name} uTex`);
      } else if (type === 'float' || type === 'long') {
        const min = inp.MIN !== undefined ? toFiniteNumber(inp.MIN, 0) : 0;
        const max = inp.MAX !== undefined ? toFiniteNumber(inp.MAX, 1) : 1;
        const safeMax = max > min ? max : min + 1;
        const def = Math.max(
          min,
          Math.min(safeMax, toFiniteNumber(inp.DEFAULT, (min + safeMax) * 0.5))
        );
        const step =
          type === 'long' ? 1 : safeMax - min > 20 ? 0.5 : safeMax - min > 4 ? 0.05 : 0.01;
        params.push({ name, label, type: 'float', defaultValue: def, min, max: safeMax, step });
        uniformDecls.push(`uniform float ${name};`);
      } else if (type === 'bool' || type === 'event') {
        const def = Boolean(inp.DEFAULT);
        params.push({ name, label, type: 'bool', defaultValue: def });
        uniformDecls.push(`uniform bool ${name};`);
      } else if (type === 'color') {
        const def = toRgbaArray(inp.DEFAULT);
        params.push({ name, label, type: 'color', defaultValue: def });
        uniformDecls.push(`uniform vec4 ${name};`);
      }
    }

    const body = stripVersionAndPrecision(isf.body);
    const bodyStripped = stripGlslComments(body);
    const usesFeedback = /\buPrevTex\b/.test(bodyStripped);
    const declaresUPrev = /\buniform\s+sampler2D\s+uPrevTex\b/.test(bodyStripped);
    const headerLines = [
      '#version 300 es',
      'precision highp float;',
      'in vec2 vUv;',
      'out vec4 _cfx_fragColor;',
      'uniform sampler2D uTex;',
      ...(declaresUPrev ? [] : ['uniform sampler2D uPrevTex;']),
      'uniform float uTime;',
      'uniform float uBeat;',
      'uniform vec2 uResolution;',
      'uniform int uFrameIndex;',
      '#define inputImage uTex',
      '#define TIME uTime',
      '#define RENDERSIZE uResolution',
      '#define FRAMEINDEX uFrameIndex',
      '#define PASSINDEX 0',
      '#define TIMEDELTA 0.0333',
      '#define isf_FragNormCoord vUv',
      '#define gl_FragColor _cfx_fragColor',
      '#define texture2D texture',
      'vec4 IMG_NORM_PIXEL(sampler2D s, vec2 p) { return texture(s, clamp(p, 0.0, 1.0)); }',
      'vec4 IMG_PIXEL(sampler2D s, vec2 p) { return texture(s, clamp(p / max(uResolution, vec2(1.0)), 0.0, 1.0)); }',
      'vec4 IMG_THIS_PIXEL(sampler2D s) { return texture(s, vUv); }',
      'vec4 IMG_THIS_NORM_PIXEL(sampler2D s) { return texture(s, vUv); }',
      'vec2 IMG_SIZE(sampler2D s) { return uResolution; }',
      ...uniformDecls,
    ];

    return {
      format: 'isf',
      fragmentSource: `${headerLines.join('\n')}\n${body}`,
      headerLineCount: headerLines.length,
      params,
      usesFeedback,
      safetyError: null,
    };
  }

  // Native GUGUGAGAVJ GLSL filter (supports both GLSL 1.0 gl_FragColor and GLSL 300 es out fragColor)
  const cleaned = stripVersionAndPrecision(rawCode);
  const stripped = stripGlslComments(cleaned);
  const params = parseGlslUniformParams(rawCode, BUILTIN_FILTER_UNIFORMS);

  const declaresUTex = /\buniform\s+sampler2D\s+uTex\b/.test(stripped);
  const declaresUPrev = /\buniform\s+sampler2D\s+uPrevTex\b/.test(stripped);
  const usesFeedback = /\buPrevTex\b/.test(stripped);
  const declaresUTime = /\buniform\s+float\s+uTime\b/.test(stripped);
  const declaresUBeat = /\buniform\s+float\s+uBeat\b/.test(stripped);
  const declaresURes = /\buniform\s+vec2\s+uResolution\b/.test(stripped);
  const declaresUFrame = /\buniform\s+int\s+uFrameIndex\b/.test(stripped);
  const declaresInVUv = /\bin\s+vec2\s+vUv\b/.test(stripped);
  const declaresOutFrag = /\bout\s+vec4\s+[A-Za-z_][A-Za-z0-9_]*\s*;/.test(stripped);
  const usesUAmount = /\buAmount\b/.test(stripped);
  const declaresUAmount = /\buniform\s+float\s+uAmount\b/.test(stripped);

  const headerLines = ['#version 300 es', 'precision highp float;'];
  if (!declaresInVUv) headerLines.push('in vec2 vUv;');
  if (!declaresOutFrag) {
    headerLines.push('out vec4 _cfx_fragColor;');
    headerLines.push('#define gl_FragColor _cfx_fragColor');
  }
  if (!declaresUTex) headerLines.push('uniform sampler2D uTex;');
  if (!declaresUPrev) headerLines.push('uniform sampler2D uPrevTex;');
  if (!declaresUTime) headerLines.push('uniform float uTime;');
  if (!declaresUBeat) headerLines.push('uniform float uBeat;');
  if (!declaresURes) headerLines.push('uniform vec2 uResolution;');
  if (!declaresUFrame) headerLines.push('uniform int uFrameIndex;');
  if (usesUAmount && !declaresUAmount) {
    headerLines.push('uniform float uAmount;');
    if (!params.some((p) => p.name === 'uAmount')) {
      params.unshift({
        name: 'uAmount',
        label: 'Amount',
        type: 'float',
        defaultValue: 0.65,
        min: 0,
        max: 1,
        step: 0.01,
      });
    }
  }
  headerLines.push('#define texture2D texture');

  return {
    format: 'glsl',
    fragmentSource: `${headerLines.join('\n')}\n${cleaned}`,
    headerLineCount: headerLines.length,
    params,
    usesFeedback,
    safetyError: null,
  };
}

/**
 * Formats WebGL shader info logs by subtracting the injected header line offset
 * so users see the exact line number inside their editor.
 */
export function formatShaderCompileError(rawLog: string, headerLineCount: number): string {
  if (!rawLog) return 'Unknown GLSL compilation error.';
  return rawLog
    .trim()
    .split('\n')
    .slice(0, 8)
    .map((line) =>
      line.replace(/ERROR:\s*(\d+):(\d+):/g, (_m, col, ln) => {
        const userLine = Math.max(1, Number(ln) - headerLineCount);
        return `Line ${userLine} (col ${col}):`;
      })
    )
    .join('\n');
}

// ============================================================================
// Built-in WebGL 2.0 Shaders for Zero-Code Video Transitions (Luma & Stinger)
// ============================================================================

export const LUMA_MATTE_TRANSITION_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uFromTex;
uniform sampler2D uToTex;
uniform sampler2D uMatteTex;
uniform int uHasMatte;
uniform float uProgress;
uniform float uSoftness;
uniform int uInvert;

void main() {
  vec3 fromCol = texture(uFromTex, vUv).rgb;
  vec3 toCol = texture(uToTex, vUv).rgb;
  float p = clamp(uProgress, 0.0, 1.0);

  if (uHasMatte == 0) {
    fragColor = vec4(mix(fromCol, toCol, p), 1.0);
    return;
  }

  // Flip Y when reading HTML <video> matte so top-of-video maps to top-of-frame
  vec3 matteSample = texture(uMatteTex, vec2(vUv.x, 1.0 - vUv.y)).rgb;
  float luma = dot(matteSample, vec3(0.299, 0.587, 0.114));
  if (uInvert == 1) luma = 1.0 - luma;

  float soft = max(uSoftness, 0.005);
  float threshold = mix(-soft, 1.0 + soft, p);
  float mask = smoothstep(threshold - soft, threshold + soft, luma);
  vec3 col = mix(toCol, fromCol, mask);
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

export const STINGER_ALPHA_TRANSITION_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uFromTex;
uniform sampler2D uToTex;
uniform sampler2D uMatteTex;
uniform int uHasMatte;
uniform float uProgress;
uniform float uCutPoint;

void main() {
  vec3 fromCol = texture(uFromTex, vUv).rgb;
  vec3 toCol = texture(uToTex, vUv).rgb;
  float p = clamp(uProgress, 0.0, 1.0);

  if (uHasMatte == 0) {
    fragColor = vec4(mix(fromCol, toCol, p), 1.0);
    return;
  }

  float cut = clamp(uCutPoint, 0.05, 0.95);
  float blendBase = smoothstep(cut - 0.025, cut + 0.025, p);
  vec3 baseCol = mix(fromCol, toCol, blendBase);

  // Flip Y when reading HTML <video> alpha stinger (straight RGBA)
  vec4 stinger = texture(uMatteTex, vec2(vUv.x, 1.0 - vUv.y));
  float a = clamp(stinger.a, 0.0, 1.0);
  vec3 col = mix(baseCol, stinger.rgb, a);
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

// ============================================================================
// 4 Built-In Starter Presets (Editable / Exportable / Resettable)
// ============================================================================

export const STARTER_CUSTOM_FX_PRESETS: CustomFxSaveShaderInput[] = [
  {
    id: 'starter-crt-retro',
    name: 'CRT Retro',
    kind: 'filter-shader',
    format: 'isf',
    builtinStarter: true,
    code: `/*{
  "DESCRIPTION": "Retro CRT monitor with curvature, scanlines, RGB chromatic shift and vignette.",
  "CREDIT": "GUGUGAGAVJ Starter Pack",
  "INPUTS": [
    { "NAME": "inputImage", "TYPE": "image" },
    { "NAME": "scanlines", "LABEL": "Scanlines", "TYPE": "float", "DEFAULT": 0.45, "MIN": 0.0, "MAX": 1.0 },
    { "NAME": "curvature", "LABEL": "Curvature", "TYPE": "float", "DEFAULT": 0.22, "MIN": 0.0, "MAX": 0.8 },
    { "NAME": "chromatic", "LABEL": "RGB Shift", "TYPE": "float", "DEFAULT": 0.35, "MIN": 0.0, "MAX": 1.0 },
    { "NAME": "vignette", "LABEL": "Vignette", "TYPE": "float", "DEFAULT": 0.35, "MIN": 0.0, "MAX": 1.0 },
    { "NAME": "flicker", "LABEL": "VHS Flicker", "TYPE": "bool", "DEFAULT": false }
  ]
}*/

vec2 curveUv(vec2 uv, float amt) {
  vec2 cc = uv - 0.5;
  float dist = dot(cc, cc) * amt * 1.4;
  return uv + cc * dist;
}

void main() {
  vec2 uv = curveUv(isf_FragNormCoord, curvature);
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  float shift = chromatic * 0.008 * (1.0 + uBeat * 0.6);
  float r = IMG_NORM_PIXEL(inputImage, uv + vec2(shift, 0.0)).r;
  float g = IMG_NORM_PIXEL(inputImage, uv).g;
  float b = IMG_NORM_PIXEL(inputImage, uv - vec2(shift, 0.0)).b;
  vec3 col = vec3(r, g, b);

  // Horizontal CRT scanlines
  float line = sin(uv.y * RENDERSIZE.y * 1.55) * 0.5 + 0.5;
  col *= 1.0 - scanlines * 0.48 * (1.0 - line);

  if (flicker) {
    float wave = sin(TIME * 38.0 + uv.y * 12.0) * 0.04;
    col *= 1.0 + wave;
  }

  // Soft corner vignette
  vec2 v = uv * (1.0 - uv.yx);
  float vig = pow(clamp(v.x * v.y * 16.0, 0.0, 1.0), 0.35);
  col *= mix(1.0, vig, vignette);

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`,
  },
  {
    id: 'starter-anime-halftone',
    name: 'Manga Halftone',
    kind: 'filter-shader',
    format: 'isf',
    builtinStarter: true,
    code: `/*{
  "DESCRIPTION": "Anime / Manga pop-art halftone dot screen with crisp comic ink edges.",
  "CREDIT": "GUGUGAGAVJ Starter Pack",
  "INPUTS": [
    { "NAME": "inputImage", "TYPE": "image" },
    { "NAME": "mixAmount", "LABEL": "Mix", "TYPE": "float", "DEFAULT": 0.85, "MIN": 0.0, "MAX": 1.0 },
    { "NAME": "dotDensity", "LABEL": "Dot Density", "TYPE": "float", "DEFAULT": 110.0, "MIN": 35.0, "MAX": 220.0 },
    { "NAME": "inkEdge", "LABEL": "Ink Edge", "TYPE": "float", "DEFAULT": 0.45, "MIN": 0.0, "MAX": 1.0 },
    { "NAME": "monoComic", "LABEL": "B&W Manga", "TYPE": "bool", "DEFAULT": false }
  ]
}*/

void main() {
  vec2 uv = isf_FragNormCoord;
  vec3 src = IMG_NORM_PIXEL(inputImage, uv).rgb;
  float aspect = RENDERSIZE.x / max(RENDERSIZE.y, 1.0);

  // 45-degree rotated comic halftone grid
  float angle = 0.78539816;
  mat2 rot = mat2(cos(angle), -sin(angle), sin(angle), cos(angle));
  vec2 gridUv = rot * vec2(uv.x * aspect, uv.y) * dotDensity;
  vec2 cell = fract(gridUv) - 0.5;

  float luma = dot(src, vec3(0.299, 0.587, 0.114));
  float radius = (1.0 - luma) * 0.62;
  float dotMask = smoothstep(radius + 0.06, radius - 0.06, length(cell));

  vec3 popCol = monoComic ? vec3(1.0) : clamp((src - 0.5) * 1.35 + 0.58, 0.0, 1.0);
  vec3 comic = mix(popCol, popCol * 0.18, dotMask * 0.85);

  if (inkEdge > 0.01) {
    vec2 px = 1.6 / max(RENDERSIZE, vec2(1.0));
    float l = dot(IMG_NORM_PIXEL(inputImage, uv - vec2(px.x, 0.0)).rgb, vec3(0.299, 0.587, 0.114));
    float r = dot(IMG_NORM_PIXEL(inputImage, uv + vec2(px.x, 0.0)).rgb, vec3(0.299, 0.587, 0.114));
    float t = dot(IMG_NORM_PIXEL(inputImage, uv - vec2(0.0, px.y)).rgb, vec3(0.299, 0.587, 0.114));
    float b = dot(IMG_NORM_PIXEL(inputImage, uv + vec2(0.0, px.y)).rgb, vec3(0.299, 0.587, 0.114));
    float edge = smoothstep(0.14, 0.38, length(vec2(r - l, b - t)));
    comic = mix(comic, vec3(0.05, 0.06, 0.09), edge * inkEdge);
  }

  gl_FragColor = vec4(mix(src, comic, mixAmount), 1.0);
}
`,
  },
  {
    id: 'starter-water-ripple',
    name: 'Water Ripple',
    kind: 'transition-shader',
    format: 'gl-transition',
    builtinStarter: true,
    code: `// GL Transitions standard — Water Ripple
uniform float amplitude; // = 80.0 [10.0..180.0]
uniform float speed; // = 42.0 [10.0..90.0]

vec4 transition(vec2 uv) {
  vec2 dir = uv - vec2(0.5);
  float dist = length(dir);
  vec2 offset = dir * (sin(progress * dist * amplitude - progress * speed) + 0.5) / 28.0;
  float env = sin(progress * 3.14159265);
  return mix(
    getFromColor(uv + offset * env),
    getToColor(uv - offset * env * 0.5),
    smoothstep(0.18, 0.85, progress)
  );
}
`,
  },
  {
    id: 'starter-cyber-blinds',
    name: 'Cyber Blinds',
    kind: 'transition-shader',
    format: 'gl-transition',
    builtinStarter: true,
    code: `// GL Transitions standard — Diagonal Cyber Blinds with Neon Edge
uniform float bars; // = 10.0 [2.0..32.0]
uniform float slant; // = 0.25 [-1.0..1.0]
uniform float glow; // = 0.65 [0.0..1.0]

vec4 transition(vec2 uv) {
  float coord = uv.x + uv.y * slant;
  float cell = fract(coord * bars);
  float localP = clamp((progress * 1.35) - (uv.x * 0.25), 0.0, 1.0);
  float edge = smoothstep(localP - 0.04, localP + 0.04, cell);
  vec4 fromCol = getFromColor(uv);
  vec4 toCol = getToColor(uv);
  vec4 mixed = mix(toCol, fromCol, edge);

  // Subtle cyan-magenta edge flash while blinds are moving
  float seam = exp(-pow((cell - localP) * 18.0, 2.0)) * sin(progress * 3.14159265) * glow;
  mixed.rgb += vec3(0.0, 0.85, 1.0) * seam * 0.75;
  return mixed;
}
`,
  },
];

// ============================================================================
// Blank Templates & Copyable AI Shader Prompt Templates
// ============================================================================

export const NEW_FILTER_ISF_TEMPLATE = `/*{
  "DESCRIPTION": "Custom VJ Filter",
  "INPUTS": [
    { "NAME": "inputImage", "TYPE": "image" },
    { "NAME": "intensity", "LABEL": "Intensity", "TYPE": "float", "DEFAULT": 0.5, "MIN": 0.0, "MAX": 1.0 },
    { "NAME": "tintColor", "LABEL": "Tint", "TYPE": "color", "DEFAULT": [0.0, 0.9, 1.0, 1.0] }
  ]
}*/

void main() {
  vec2 uv = isf_FragNormCoord;
  vec4 src = IMG_NORM_PIXEL(inputImage, uv);
  vec3 tinted = mix(src.rgb, src.rgb * tintColor.rgb * 1.4, intensity);
  gl_FragColor = vec4(clamp(tinted, 0.0, 1.0), 1.0);
}
`;

export const NEW_TRANSITION_GL_TEMPLATE = `// GL Transitions standard template
uniform float softness; // = 0.15 [0.01..0.5]

vec4 transition(vec2 uv) {
  float angle = 0.35;
  float d = uv.x * cos(angle) + uv.y * sin(angle);
  float edge = mix(-softness, 1.0 + softness, progress);
  float m = smoothstep(edge - softness, edge + softness, d);
  return mix(getToColor(uv), getFromColor(uv), m);
}
`;

const GENERIC_PLACEHOLDER_NAMES = new Set([
  '',
  'new filter',
  'my custom filter',
  'new transition',
  'my custom transition',
  'untitled fx',
  'crt retro',
  'manga halftone',
  'water ripple',
  'cyber blinds',
]);

export function buildAiPromptTemplate(
  kind: 'filter-shader' | 'transition-shader',
  desiredEffect?: string
): string {
  const trimmed = (desiredEffect ?? '').trim();
  const hasSpecificRequest =
    trimmed.length > 0 && !GENERIC_PLACEHOLDER_NAMES.has(trimmed.toLowerCase());
  const requestLine = hasSpecificRequest
    ? `Visual effect I want: ${trimmed}`
    : 'Visual effect I want: <PLEASE DESCRIBE YOUR DESIRED EFFECT HERE>';

  if (kind === 'transition-shader') {
    return [
      'Please write a GLSL video transition compatible with gl-transitions.com for GUGUGAGAVJ (WebGL 2.0).',
      requestLine,
      'Requirements:',
      '1. Implement `vec4 transition(vec2 uv)` using `getFromColor(uv)`, `getToColor(uv)`, `progress` (0.0 to 1.0), and `ratio`.',
      '2. Optional parameters must use `uniform float name; // = default [min..max]` or `uniform bool name; // = false`.',
      '3. Design the algorithm specifically to match the requested visual effect above with high visual impact.',
      '4. Keep all `for` loops bounded (<= 32 iterations) and never use `while` loops.',
      '5. Output ONLY the raw GLSL code with no explanation.',
    ].join('\n');
  }

  return [
    'Please write an ISF (Interactive Shader Format) post-processing filter for GUGUGAGAVJ (WebGL 2.0).',
    requestLine,
    'Requirements:',
    '1. Start with a valid ISF JSON header comment `/*{ "DESCRIPTION": "...", "INPUTS": [ { "NAME": "inputImage", "TYPE": "image" }, ... ] }*/`.',
    '2. Add 2 to 4 useful `float` (with DEFAULT, MIN, MAX) or `bool` or `color` INPUTS so sliders are auto-generated.',
    '3. Sample the current video frame with `IMG_NORM_PIXEL(inputImage, isf_FragNormCoord)`.',
    '4. For temporal motion trails / afterimages / echo / Sandevistan / feedback effects, a built-in previous-frame texture `uPrevTex` is available directly via `IMG_NORM_PIXEL(uPrevTex, uv)` (no need to declare `uPrevTex` in INPUTS).',
    '5. Other available built-ins: `TIME` (seconds), `RENDERSIZE` (vec2), `uBeat` (0..1 live beat pulse).',
    '6. Design the visual algorithm specifically and faithfully for the requested effect above; write the final RGBA pixel to `gl_FragColor`.',
    '7. Keep all `for` loops bounded (<= 32 iterations) and never use `while` loops.',
    '8. Output ONLY the raw ISF `.fs` shader code with no explanation.',
  ].join('\n');
}
