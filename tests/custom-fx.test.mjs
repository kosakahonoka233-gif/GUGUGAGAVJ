import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAiPromptTemplate,
  formatShaderCompileError,
  STARTER_CUSTOM_FX_PRESETS,
  transpileCustomShader,
  validateShaderSafety,
} from '../src/engine/customShaderCompiler.ts';

test('starter ISF filters parse inputs and transpile to WebGL 2.0 cleanly', () => {
  const crt = STARTER_CUSTOM_FX_PRESETS.find((p) => p.id === 'starter-crt-retro');
  assert.ok(crt);
  const res = transpileCustomShader(crt.code, 'filter-shader');
  assert.equal(res.safetyError, null);
  assert.equal(res.format, 'isf');
  assert.ok(res.fragmentSource.startsWith('#version 300 es'));
  assert.ok(res.fragmentSource.includes('uniform float scanlines;'));
  assert.ok(res.fragmentSource.includes('uniform bool flicker;'));
  assert.equal(res.params.length, 5);
  const scanlines = res.params.find((p) => p.name === 'scanlines');
  assert.equal(scanlines?.type, 'float');
  assert.equal(scanlines?.defaultValue, 0.45);
});

test('starter GL Transitions parse uniform comments with bounds and wrap transition(vUv)', () => {
  const ripple = STARTER_CUSTOM_FX_PRESETS.find((p) => p.id === 'starter-water-ripple');
  assert.ok(ripple);
  const res = transpileCustomShader(ripple.code, 'transition-shader');
  assert.equal(res.safetyError, null);
  assert.equal(res.format, 'gl-transition');
  assert.ok(res.fragmentSource.includes('vec4 getFromColor(vec2 uv)'));
  assert.ok(res.fragmentSource.includes('transition(vUv)'));
  assert.equal(res.params.length, 2);
  assert.equal(res.params[0].name, 'amplitude');
  assert.equal(res.params[0].min, 10);
  assert.equal(res.params[0].max, 180);
});

test('native simple GLSL filter auto-exposes uAmount and supports gl_FragColor', () => {
  const code = `
    void main() {
      vec4 c = texture2D(uTex, vUv);
      gl_FragColor = vec4(mix(c.rgb, 1.0 - c.rgb, uAmount), 1.0);
    }
  `;
  const res = transpileCustomShader(code, 'filter-shader');
  assert.equal(res.safetyError, null);
  assert.equal(res.format, 'glsl');
  assert.ok(res.fragmentSource.includes('uniform float uAmount;'));
  assert.ok(res.params.some((p) => p.name === 'uAmount'));
});

test('safety guard blocks TDR hazards (while, do-while, >128 loops) but ignores comments', () => {
  assert.ok(validateShaderSafety('void main(){ while(true){} }'));
  assert.ok(validateShaderSafety('void main(){ do { } while(false); }'));
  assert.ok(validateShaderSafety('void main(){ for(int i=0; i<500; i++){} }'));
  // Safe loop + comment mentioning while must pass!
  assert.equal(
    validateShaderSafety('// while this runs smoothly\nvoid main(){ for(int i=0; i<32; i++){} }'),
    null
  );
});

test('formatShaderCompileError subtracts injected header line offset', () => {
  const raw = 'ERROR: 0:42: \'foo\' : undeclared identifier';
  const formatted = formatShaderCompileError(raw, 25);
  assert.equal(formatted, "Line 17 (col 0): 'foo' : undeclared identifier");
});

test('uPrevTex temporal feedback is detected only when referenced by filter shader', () => {
  const crt = STARTER_CUSTOM_FX_PRESETS.find((p) => p.id === 'starter-crt-retro');
  assert.equal(transpileCustomShader(crt.code, 'filter-shader').usesFeedback, false);

  const sandevistan = `/*{
    "DESCRIPTION": "Sandevistan trails",
    "INPUTS": [
      { "NAME": "inputImage", "TYPE": "image" },
      { "NAME": "decay", "TYPE": "float", "DEFAULT": 0.85, "MIN": 0.0, "MAX": 0.96 }
    ]
  }*/
  void main() {
    vec2 uv = isf_FragNormCoord;
    vec3 cur = IMG_NORM_PIXEL(inputImage, uv).rgb;
    vec3 prev = IMG_NORM_PIXEL(uPrevTex, uv).rgb;
    gl_FragColor = vec4(max(cur, prev * decay), 1.0);
  }`;
  const res = transpileCustomShader(sandevistan, 'filter-shader');
  assert.equal(res.safetyError, null);
  assert.equal(res.usesFeedback, true);
  assert.ok(res.fragmentSource.includes('uniform sampler2D uPrevTex;'));
});

test('buildAiPromptTemplate injects user effect description and omits misleading examples', () => {
  const prompt = buildAiPromptTemplate('filter-shader', '赛博拖影，斯安威斯坦');
  assert.ok(prompt.includes('Visual effect I want: 赛博拖影，斯安威斯坦'));
  assert.ok(prompt.includes('uPrevTex'));
  assert.ok(!prompt.includes('dreamy anime bloom'));

  const generic = buildAiPromptTemplate('filter-shader', 'CRT Retro');
  assert.ok(generic.includes('<PLEASE DESCRIBE YOUR DESIRED EFFECT HERE>'));
});
