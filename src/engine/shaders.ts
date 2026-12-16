/**
 * WebGL 2.0 (#version 300 es) Shaders for LuminaVJ.
 *
 * Engineered for fast ANGLE/D3D11 compilation (<20ms) and 60fps laptop performance:
 * - Lightweight `sampleRawDeck` for multi-tap transitions (Glitch / ZoomBlur)
 * - Full per-deck FX (RGB Split, Kaleidoscope, Mosaic, Sobel, HSC, Invert, Strobe)
 *   applied cleanly without combinatorial shader inlining
 * - Any-pair 4-deck Crossfader (A/B/C/D <-> A/B/C/D)
 * - 7 GPU Output Layout Presets + Direct Output Source override
 * - Pass 2 Full-Frame Master FX Post-Processing
 */

export const COMPOSITOR_VERTEX_SHADER = `#version 300 es
precision highp float;

in vec2 aPosition;
out vec2 vUv;

void main() {
  vUv = vec2(aPosition.x * 0.5 + 0.5, 0.5 - aPosition.y * 0.5);
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

export const POSTPROCESS_VERTEX_SHADER = `#version 300 es
precision highp float;

in vec2 aPosition;
out vec2 vUv;

void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const SHARED_FILTER_GLSL = `
vec3 applyHSC(vec3 color, float hueDeg, float sat, float con) {
  color = (color - 0.5) * con + 0.5;
  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  color = mix(vec3(luma), color, sat);
  if (abs(hueDeg) > 0.5) {
    float angle = hueDeg * 0.0174532925;
    float s = sin(angle);
    float c = cos(angle);
    vec3 weights = (vec3(2.0 * c, -sqrt(3.0) * s - c, sqrt(3.0) * s - c) + 1.0) / 3.0;
    color = vec3(
      dot(color, weights.xyz),
      dot(color, weights.zxy),
      dot(color, weights.yzx)
    );
  }
  return clamp(color, 0.0, 1.0);
}

vec2 applyKaleidoscopeUv(vec2 uv, float amount) {
  if (amount <= 0.001) return uv;
  float segments = floor(3.0 + amount * 9.0);
  vec2 p = uv - 0.5;
  float r = length(p);
  float a = atan(p.y, p.x);
  float sector = 6.28318530718 / segments;
  a = mod(a, sector);
  a = abs(a - sector * 0.5);
  return vec2(cos(a), sin(a)) * r + 0.5;
}

vec2 applyMosaicUv(vec2 uv, float amount, vec2 res) {
  if (amount <= 0.001) return uv;
  float blocks = mix(180.0, 14.0, amount);
  float aspect = res.x / max(res.y, 1.0);
  vec2 grid = vec2(blocks * aspect, blocks);
  return (floor(uv * grid) + 0.5) / grid;
}

vec3 applyStrobe(vec3 color, float strobeAmt, float time) {
  if (strobeAmt <= 0.001) return color;
  float freq = mix(4.0, 22.0, strobeAmt);
  float flash = step(0.5, fract(time * freq));
  return mix(color, vec3(1.0) - color * 0.15, flash * strobeAmt * 0.85);
}
`;

export const COMPOSITOR_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTex0;
uniform sampler2D uTex1;
uniform sampler2D uTex2;
uniform sampler2D uTex3;

uniform int uHasTex[4];
uniform int uSwapRB[4];
uniform int uIsImage[4];
uniform float uTexAspect[4];
uniform float uOpacity[4];
uniform int uBlendMode[4];
uniform vec4 uTransform[4];
uniform vec4 uCrop[4];
uniform vec4 uDeckFxA[4]; // x=rgbSplit, y=kaleidoscope, z=sobelEdge, w=mosaic
uniform vec4 uDeckFxB[4]; // x=invert, y=strobe, z=hueDeg, w=saturation
uniform vec4 uDeckFxC[4]; // x=contrast

uniform float uCrossfader;
uniform ivec2 uXfadeDecks;
uniform ivec2 uExtraDecks;
uniform int uTransitionType;
uniform int uLayoutMode;
uniform ivec2 uSplitPair;
uniform int uOutputSource;
uniform float uMasterOpacity;
uniform int uBlackout;
uniform int uApplyMasterInPass1;
uniform float uTime;
uniform vec2 uResolution;

${SHARED_FILTER_GLSL}

// Transform + Crop UV computation preserving native texture aspect ratio (zero distortion on PNGs)
vec2 computeDeckUv(int idx, vec2 uv, vec4 tr, vec4 crop) {
  float scale = max(tr.x, 0.05);
  vec2 p = uv - 0.5 - vec2(tr.y, tr.z);
  float canvasAspect = uResolution.x / max(uResolution.y, 1.0);
  float texAspect = max(uTexAspect[idx], 0.05);

  p.x *= canvasAspect;
  float c = cos(tr.w);
  float s = sin(tr.w);
  p = mat2(c, -s, s, c) * p;
  p.x /= canvasAspect;

  p /= scale;

  // Contain-fit texture aspect ratio inside canvas so square/portrait transparent PNGs never stretch
  if (texAspect < canvasAspect) {
    p.x *= (canvasAspect / texAspect);
  } else {
    p.y *= (texAspect / canvasAspect);
  }

  p += 0.5;
  if (
    p.x < crop.x || p.x > (1.0 - crop.y) ||
    p.y < crop.z || p.y > (1.0 - crop.w) ||
    p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0
  ) {
    return vec2(-1.0);
  }
  return p;
}

vec4 fetchTex(int idx, vec2 p) {
  vec4 c = (idx == 0) ? texture(uTex0, p)
         : (idx == 1) ? texture(uTex1, p)
         : (idx == 2) ? texture(uTex2, p)
         : texture(uTex3, p);
  if (uSwapRB[idx] == 1) c.rgb = c.bgr;
  // Unpremultiply straight RGB after premultiplied GPU linear filtering (halo-free transparent PNG edges)
  if (c.a > 0.001) {
    c.rgb = min(c.rgb / c.a, vec3(1.0));
  } else {
    c = vec4(0.0);
  }
  return c;
}

// Fast single-tap deck sample (used inside multi-tap Glitch & ZoomBlur transitions)
vec4 sampleRawDeck(int idx, vec2 uv) {
  if (uHasTex[idx] == 0) return vec4(0.0);
  vec2 p = computeDeckUv(idx, uv, uTransform[idx], uCrop[idx]);
  if (p.x < 0.0) return vec4(0.0);
  return fetchTex(idx, p);
}

// Full deck sample with all per-deck VJ filters (called at most once per active deck)
vec4 sampleDeckWithFx(int idx, vec2 uv) {
  if (uHasTex[idx] == 0) return vec4(0.0);
  vec2 p = computeDeckUv(idx, uv, uTransform[idx], uCrop[idx]);
  if (p.x < 0.0) return vec4(0.0);

  vec4 fxA = uDeckFxA[idx];
  vec4 fxB = uDeckFxB[idx];
  vec4 fxC = uDeckFxC[idx];

  p = applyKaleidoscopeUv(p, fxA.y);
  p = applyMosaicUv(p, fxA.w, uResolution);

  vec4 col;
  if (fxA.x > 0.001) {
    float shift = fxA.x * 0.03;
    float r = fetchTex(idx, clamp(p + vec2(shift, 0.0), 0.0, 1.0)).r;
    vec4 gSample = fetchTex(idx, p);
    float b = fetchTex(idx, clamp(p - vec2(shift, 0.0), 0.0, 1.0)).b;
    col = vec4(r, gSample.g, b, gSample.a);
  } else {
    col = fetchTex(idx, p);
  }

  // Lightweight 4-tap Roberts/Sobel edge glow (fast compile & low GPU cost)
  if (fxA.z > 0.001) {
    vec2 px = 2.0 / max(uResolution, vec2(1.0));
    float l = dot(fetchTex(idx, clamp(p - vec2(px.x, 0.0), 0.0, 1.0)).rgb, vec3(0.299, 0.587, 0.114));
    float r = dot(fetchTex(idx, clamp(p + vec2(px.x, 0.0), 0.0, 1.0)).rgb, vec3(0.299, 0.587, 0.114));
    float t = dot(fetchTex(idx, clamp(p - vec2(0.0, px.y), 0.0, 1.0)).rgb, vec3(0.299, 0.587, 0.114));
    float b = dot(fetchTex(idx, clamp(p + vec2(0.0, px.y), 0.0, 1.0)).rgb, vec3(0.299, 0.587, 0.114));
    float edge = clamp(length(vec2(r - l, b - t)) * 3.5, 0.0, 1.0);
    col.rgb = mix(col.rgb, vec3(edge * 0.25, edge * 0.92, edge), fxA.z);
  }

  if (abs(fxB.z) > 0.5 || abs(fxB.w - 1.0) > 0.005 || abs(fxC.x - 1.0) > 0.005) {
    col.rgb = applyHSC(col.rgb, fxB.z, fxB.w, fxC.x);
  }
  if (fxB.x > 0.5) col.rgb = 1.0 - col.rgb;
  col.rgb = applyStrobe(col.rgb, fxB.y, uTime);
  return col;
}

vec3 blendColor(vec3 base, vec3 top, int mode) {
  if (mode == 1) return min(base + top, vec3(1.0));
  if (mode == 2) return base * top;
  if (mode == 3) return 1.0 - (1.0 - base) * (1.0 - top);
  if (mode == 4) return abs(base - top);
  if (mode == 5) return base + top - 2.0 * base * top;
  return top;
}

vec3 compositeLayer(vec3 base, vec4 layer, int mode, float opacity) {
  float alpha = clamp(layer.a * opacity, 0.0, 1.0);
  if (alpha <= 0.0001) return base;
  return mix(base, blendColor(base, layer.rgb, mode), alpha);
}

float rand(vec2 co) {
  return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
}

vec3 computePairTransition(vec2 uv) {
  float p = clamp(uCrossfader, 0.0, 1.0);
  int idxL = uXfadeDecks.x;
  int idxR = uXfadeDecks.y;
  float opL = uOpacity[idxL];
  float opR = uOpacity[idxR];
  int blendR = uBlendMode[idxR];

  // Fast multi-tap transitions (2: Glitch, 3: Zoom Blur) when mid-crossfade
  if (uTransitionType == 2 && p > 0.001 && p < 0.999) {
    float intensity = sin(p * 3.14159265);
    float slice = floor(uv.y * 28.0);
    float jitter = (rand(vec2(slice, floor(uTime * 24.0))) - 0.5) * 0.16 * intensity;
    vec2 gUv = vec2(uv.x + jitter, uv.y);
    float chroma = 0.025 * intensity;

    vec3 a = vec3(
      sampleRawDeck(idxL, gUv + vec2(chroma, 0.0)).r,
      sampleRawDeck(idxL, gUv).g,
      sampleRawDeck(idxL, gUv - vec2(chroma, 0.0)).b
    ) * opL;
    vec3 b = vec3(
      sampleRawDeck(idxR, gUv - vec2(chroma, 0.0)).r,
      sampleRawDeck(idxR, gUv).g,
      sampleRawDeck(idxR, gUv + vec2(chroma, 0.0)).b
    ) * opR;

    float cut = step(rand(vec2(slice, 1.7)), p);
    return mix(mix(a, b, p), mix(a, b, cut), intensity * 0.65);
  }

  if (uTransitionType == 3 && p > 0.001 && p < 0.999) {
    float strength = sin(p * 3.14159265) * 0.32;
    vec3 accA = vec3(0.0);
    vec3 accB = vec3(0.0);
    for (int i = 0; i < 4; i++) {
      float t = float(i) / 3.0;
      vec2 zUv = (uv - 0.5) * (1.0 - t * strength) + 0.5;
      vec4 sA = sampleRawDeck(idxL, zUv);
      vec4 sB = sampleRawDeck(idxR, zUv);
      accA += sA.rgb * sA.a;
      accB += sB.rgb * sB.a;
    }
    return mix((accA * 0.25) * opL, (accB * 0.25) * opR, smoothstep(0.15, 0.85, p));
  }

  // Single shared sampleDeckWithFx pair (2 call sites instead of 8 -> 10x faster D3D11 HLSL compile!)
  bool needL = !(uTransitionType >= 2 && p >= 0.999);
  bool needR = !(uTransitionType >= 2 && p <= 0.001);
  vec4 colA = needL ? sampleDeckWithFx(idxL, uv) : vec4(0.0);
  vec4 colB = needR ? sampleDeckWithFx(idxR, uv) : vec4(0.0);

  if (uTransitionType >= 2) {
    return p <= 0.001 ? colA.rgb * colA.a * opL : colB.rgb * colB.a * opR;
  }

  // 1: Soft Directional Wipe
  if (uTransitionType == 1) {
    float m = smoothstep(p - 0.08, p + 0.08, uv.x);
    return mix(colB.rgb * colB.a * opR, colA.rgb * colA.a * opL, m);
  }

  // 0: Fade / DJ Blend (transparent PNG on one side overlays cleanly over video on the other!)
  if (uIsImage[idxR] == 1 && uIsImage[idxL] == 0 && uHasTex[idxL] == 1) {
    return compositeLayer(colA.rgb * colA.a * opL, colB, blendR, opR * p);
  }
  if (uIsImage[idxL] == 1 && uIsImage[idxR] == 0 && uHasTex[idxR] == 1) {
    return compositeLayer(colB.rgb * colB.a * opR, colA, uBlendMode[idxL], opL * (1.0 - p));
  }
  if (blendR != 0) {
    float weightA = clamp(2.0 * (1.0 - p), 0.0, 1.0) * opL;
    float weightB = clamp(2.0 * p, 0.0, 1.0) * opR;
    return compositeLayer(colA.rgb * colA.a * weightA, colB, blendR, weightB);
  }
  return mix(colA.rgb * colA.a * opL, colB.rgb * colB.a * opR, p);
}

vec2 coverTileUv(vec2 localUv, float tileAspect) {
  float srcAspect = 16.0 / 9.0;
  vec2 p = localUv - 0.5;
  if (tileAspect < srcAspect) {
    p.x *= (tileAspect / srcAspect);
  } else {
    p.y *= (srcAspect / tileAspect);
  }
  return p + 0.5;
}

// Resolves all 7 direct/multi-screen presets into ONE single sampleDeckWithFx call (instead of 11!)
vec3 sampleSingleOrLayout(vec2 uv) {
  int pickIdx = 0;
  vec2 pickUv = uv;
  bool premul = true;

  if (uOutputSource > 0) {
    pickIdx = uOutputSource - 1;
  } else {
    float canvasAspect = uResolution.x / max(uResolution.y, 1.0);
    if (uLayoutMode == 1) {
      float tileAspect = canvasAspect * 0.5;
      pickIdx = uv.x < 0.5 ? uSplitPair.x : uSplitPair.y;
      pickUv = coverTileUv(vec2(uv.x < 0.5 ? uv.x * 2.0 : (uv.x - 0.5) * 2.0, uv.y), tileAspect);
    } else if (uLayoutMode == 2) {
      float tileAspect = canvasAspect * 2.0;
      pickIdx = uv.y < 0.5 ? uSplitPair.x : uSplitPair.y;
      pickUv = coverTileUv(vec2(uv.x, uv.y < 0.5 ? uv.y * 2.0 : (uv.y - 0.5) * 2.0), tileAspect);
    } else if (uLayoutMode == 3) {
      bool left = uv.x < 0.5;
      bool top = uv.y < 0.5;
      pickIdx = (top ? 0 : 2) + (left ? 0 : 1);
      pickUv = vec2(left ? uv.x * 2.0 : (uv.x - 0.5) * 2.0, top ? uv.y * 2.0 : (uv.y - 0.5) * 2.0);
    } else if (uLayoutMode == 4) {
      if (uv.x >= 0.62 && uv.x <= 0.97 && uv.y >= 0.62 && uv.y <= 0.97 && uHasTex[1] == 1) {
        pickIdx = 1;
        pickUv = vec2((uv.x - 0.62) / 0.35, (uv.y - 0.62) / 0.35);
        premul = false;
      } else if (uv.x >= 0.03 && uv.x <= 0.33 && uv.y >= 0.67 && uv.y <= 0.97 && uHasTex[2] == 1) {
        pickIdx = 2;
        pickUv = vec2((uv.x - 0.03) / 0.30, (uv.y - 0.67) / 0.30);
        premul = false;
      } else if (uv.x >= 0.67 && uv.x <= 0.97 && uv.y >= 0.03 && uv.y <= 0.33 && uHasTex[3] == 1) {
        pickIdx = 3;
        pickUv = vec2((uv.x - 0.67) / 0.30, (uv.y - 0.03) / 0.30);
        premul = false;
      } else {
        pickIdx = 0;
      }
    } else if (uLayoutMode == 5) {
      if (uv.x < 0.6667) {
        pickIdx = 0;
        pickUv = coverTileUv(vec2(uv.x / 0.6667, uv.y), canvasAspect * 0.6667);
      } else {
        float rx = (uv.x - 0.6667) / 0.3333;
        pickIdx = uv.y < 0.5 ? 1 : 2;
        pickUv = coverTileUv(vec2(rx, uv.y < 0.5 ? uv.y * 2.0 : (uv.y - 0.5) * 2.0), canvasAspect * (0.3333 / 0.5));
      }
    } else {
      float stripAspect = canvasAspect * 0.25;
      pickIdx = int(clamp(floor(uv.x * 4.0), 0.0, 3.0));
      pickUv = coverTileUv(vec2(fract(uv.x * 4.0), uv.y), stripAspect);
    }
  }

  vec4 c = sampleDeckWithFx(pickIdx, pickUv);
  return premul ? c.rgb * c.a : c.rgb;
}

void main() {
  if (uBlackout == 1 || uMasterOpacity <= 0.0001) {
    fragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  vec3 result;
  if (uOutputSource > 0 || uLayoutMode != 0) {
    result = sampleSingleOrLayout(vUv);
  } else {
    result = computePairTransition(vUv);

    // At most 2 non-crossfader overlay decks (cuts HLSL unroll in half!)
    for (int e = 0; e < 2; e++) {
      int k = e == 0 ? uExtraDecks.x : uExtraDecks.y;
      if (k >= 0 && uHasTex[k] == 1 && uOpacity[k] > 0.0001) {
        vec4 colK = sampleDeckWithFx(k, vUv);
        result = compositeLayer(result, colK, uBlendMode[k], uOpacity[k]);
      }
    }
  }

  if (uApplyMasterInPass1 == 1) {
    result *= uMasterOpacity;
  }

  fragColor = vec4(clamp(result, 0.0, 1.0), 1.0);
}
`;

export const MASTER_POST_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uCompositeTex;
uniform vec4 uMasterFxA;
uniform vec4 uMasterFxB;
uniform vec4 uMasterFxC;
uniform vec4 uBeatFx; // x=pulse(0..1), y=zoomAmt, z=rgbAmt, w=strobeAmt
uniform float uMasterOpacity;
uniform int uBlackout;
uniform float uTime;
uniform vec2 uResolution;

${SHARED_FILTER_GLSL}

void main() {
  if (uBlackout == 1 || uMasterOpacity <= 0.0001) {
    fragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  vec2 uv = applyKaleidoscopeUv(vUv, uMasterFxA.y);
  uv = applyMosaicUv(uv, uMasterFxA.w, uResolution);

  // Pro DJ Link Beat-Sync Radial Zoom Impact (unaffected by DJ Bass Cut / Filter)
  float beatZoom = uBeatFx.y;
  if (beatZoom > 0.002) {
    uv = (uv - 0.5) * (1.0 - beatZoom * 0.075) + 0.5;
  }

  float totalRgb = uMasterFxA.x + uBeatFx.z * 0.45;
  vec3 col;
  if (beatZoom > 0.02) {
    // 3-tap radial zoom impact blur on beat transient
    vec2 dir = (uv - 0.5) * beatZoom * 0.045;
    float shift = totalRgb * 0.032;
    vec3 s0 = vec3(
      texture(uCompositeTex, clamp(uv + vec2(shift, 0.0), 0.0, 1.0)).r,
      texture(uCompositeTex, clamp(uv, 0.0, 1.0)).g,
      texture(uCompositeTex, clamp(uv - vec2(shift, 0.0), 0.0, 1.0)).b
    );
    vec3 s1 = texture(uCompositeTex, clamp(uv - dir, 0.0, 1.0)).rgb;
    vec3 s2 = texture(uCompositeTex, clamp(uv - dir * 2.0, 0.0, 1.0)).rgb;
    col = s0 * 0.54 + s1 * 0.30 + s2 * 0.16;
  } else if (totalRgb > 0.001) {
    float shift = totalRgb * 0.032;
    col.r = texture(uCompositeTex, clamp(uv + vec2(shift, 0.0), 0.0, 1.0)).r;
    col.g = texture(uCompositeTex, clamp(uv, 0.0, 1.0)).g;
    col.b = texture(uCompositeTex, clamp(uv - vec2(shift, 0.0), 0.0, 1.0)).b;
  } else {
    col = texture(uCompositeTex, clamp(uv, 0.0, 1.0)).rgb;
  }

  if (uMasterFxA.z > 0.001) {
    vec2 px = 2.0 / max(uResolution, vec2(1.0));
    float l = dot(texture(uCompositeTex, clamp(uv - vec2(px.x, 0.0), 0.0, 1.0)).rgb, vec3(0.299, 0.587, 0.114));
    float r = dot(texture(uCompositeTex, clamp(uv + vec2(px.x, 0.0), 0.0, 1.0)).rgb, vec3(0.299, 0.587, 0.114));
    float t = dot(texture(uCompositeTex, clamp(uv - vec2(0.0, px.y), 0.0, 1.0)).rgb, vec3(0.299, 0.587, 0.114));
    float b = dot(texture(uCompositeTex, clamp(uv + vec2(0.0, px.y), 0.0, 1.0)).rgb, vec3(0.299, 0.587, 0.114));
    float edge = clamp(length(vec2(r - l, b - t)) * 3.5, 0.0, 1.0);
    col = mix(col, vec3(edge, edge * 0.22, edge * 0.65), uMasterFxA.z);
  }

  col = applyHSC(col, uMasterFxB.z, uMasterFxB.w, uMasterFxC.x);
  if (uMasterFxB.x > 0.5) col = 1.0 - col;
  col = applyStrobe(col, uMasterFxB.y, uTime);

  // Beat-locked crisp Strobe flash synced 100% to Pro DJ Link beat grid
  if (uBeatFx.w > 0.01) {
    float flash = pow(clamp(uBeatFx.w, 0.0, 1.0), 1.8) * 0.72;
    col = mix(col, vec3(1.0), flash);
  }

  col *= uMasterOpacity;

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
