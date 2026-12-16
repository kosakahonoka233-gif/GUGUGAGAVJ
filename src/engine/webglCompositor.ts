import { useVJStore } from '../store/useVJStore';
import type {
  BlendMode,
  DeckFilters,
  DeckId,
  OutputLayoutMode,
  SplitPair,
  TransitionType,
} from '../types/vj';
import {
  COMPOSITOR_FRAGMENT_SHADER,
  COMPOSITOR_VERTEX_SHADER,
  MASTER_POST_FRAGMENT_SHADER,
  POSTPROCESS_VERTEX_SHADER,
} from './shaders';
import { videoRegistry } from './videoRegistry';
import { trackSenseManager } from './TrackSenseManager';

const DECK_IDS: DeckId[] = ['A', 'B', 'C', 'D'];

const BLEND_MODE_INDEX: Record<BlendMode, number> = {
  normal: 0,
  add: 1,
  multiply: 2,
  screen: 3,
  difference: 4,
  exclusion: 5,
};

const TRANSITION_INDEX: Record<TransitionType, number> = {
  fade: 0,
  wipe: 1,
  glitch: 2,
  zoomBlur: 3,
};

const LAYOUT_INDEX: Record<OutputLayoutMode, number> = {
  mix: 0,
  'split-lr': 1,
  'split-tb': 2,
  quad: 3,
  pip: 4,
  tri: 5,
  strip4: 6,
};

const SPLIT_PAIR_INDICES: Record<SplitPair, [number, number]> = {
  AB: [0, 1],
  AD: [0, 3],
  BC: [1, 2],
  CD: [2, 3],
};

function hasActiveFilters(fx: DeckFilters): boolean {
  return (
    fx.rgbSplit > 0.001 ||
    fx.kaleidoscope > 0.001 ||
    fx.sobelEdge > 0.001 ||
    fx.mosaic > 0.001 ||
    fx.invert ||
    fx.strobe > 0.001 ||
    Math.abs(fx.hue) > 0.5 ||
    Math.abs(fx.saturation - 1) > 0.005 ||
    Math.abs(fx.contrast - 1) > 0.005
  );
}

interface CompositorUniforms {
  tex: (WebGLUniformLocation | null)[];
  hasTex: WebGLUniformLocation | null;
  swapRB: WebGLUniformLocation | null;
  isImage: WebGLUniformLocation | null;
  texAspect: WebGLUniformLocation | null;
  opacity: WebGLUniformLocation | null;
  blendMode: WebGLUniformLocation | null;
  transform: WebGLUniformLocation | null;
  crop: WebGLUniformLocation | null;
  deckFxA: WebGLUniformLocation | null;
  deckFxB: WebGLUniformLocation | null;
  deckFxC: WebGLUniformLocation | null;
  crossfader: WebGLUniformLocation | null;
  xfadeDecks: WebGLUniformLocation | null;
  extraDecks: WebGLUniformLocation | null;
  transitionType: WebGLUniformLocation | null;
  layoutMode: WebGLUniformLocation | null;
  splitPair: WebGLUniformLocation | null;
  outputSource: WebGLUniformLocation | null;
  masterOpacity: WebGLUniformLocation | null;
  blackout: WebGLUniformLocation | null;
  applyMasterInPass1: WebGLUniformLocation | null;
  time: WebGLUniformLocation | null;
  resolution: WebGLUniformLocation | null;
}

interface PostUniforms {
  compositeTex: WebGLUniformLocation | null;
  masterFxA: WebGLUniformLocation | null;
  masterFxB: WebGLUniformLocation | null;
  masterFxC: WebGLUniformLocation | null;
  beatFx: WebGLUniformLocation | null;
  masterOpacity: WebGLUniformLocation | null;
  blackout: WebGLUniformLocation | null;
  time: WebGLUniformLocation | null;
  resolution: WebGLUniformLocation | null;
}

export class WebGLCompositor {
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private program: WebGLProgram;
  private postProgram: WebGLProgram;
  private pendingShaders: WebGLShader[] = [];
  private parallelCompileExt: { COMPLETION_STATUS_KHR: number } | null = null;
  private programsReady = false;
  private vao: WebGLVertexArrayObject | null = null;
  private postVao: WebGLVertexArrayObject | null = null;
  private vbo: WebGLBuffer | null = null;
  private textures: WebGLTexture[] = [];

  // Offscreen FBO for Pass 2 Master FX (only used when Master FX is active)
  private fbo: WebGLFramebuffer;
  private fboTex: WebGLTexture;
  private fboWidth = 0;
  private fboHeight = 0;

  private uniforms: CompositorUniforms | null = null;
  private postUniforms: PostUniforms | null = null;

  // Reusable typed arrays (zero per-frame GC allocations)
  private hasTexArr = new Int32Array(4);
  private swapRBArr = new Int32Array(4);
  private isImageArr = new Int32Array(4);
  private texAspectArr = new Float32Array([16 / 9, 16 / 9, 16 / 9, 16 / 9]);
  private opacityArr = new Float32Array(4);
  private blendModeArr = new Int32Array(4);
  private transformArr = new Float32Array(16);
  private cropArr = new Float32Array(16);
  private deckFxAArr = new Float32Array(16);
  private deckFxBArr = new Float32Array(16);
  private deckFxCArr = new Float32Array(16);
  private beatFxArr = new Float32Array(4);
  private lastUploadedTime = new Float64Array([-1, -1, -1, -1]);
  private lastUploadedImgUrl = ['', '', '', ''];
  private lastUploadedVideoUrl = ['', '', '', ''];
  private lastOffscreenSeq = new Int32Array([-1, -1, -1, -1]);
  private lastVideoFrameSeq = new Int32Array([-1, -1, -1, -1]);
  private texWidths = new Int32Array([0, 0, 0, 0]);
  private texHeights = new Int32Array([0, 0, 0, 0]);
  private hasInitializedTex = [false, false, false, false];
  private wasVisible = [false, false, false, false];
  private lastWakePlayMs = [0, 0, 0, 0];

  private static readonly TARGET_FPS = 30;
  private static readonly FRAME_INTERVAL_MS = 1000 / 30;

  private rafId: number | null = null;
  private bgWorker: Worker | null = null;
  private bgWorkerUrl: string | null = null;
  private lastRafTs = 0;
  private nextFrameTs = 0;
  private startTs = performance.now();
  private fpsFrames = 0;
  private fpsLastSampleTs = performance.now();
  private lastReportedFps = -1;
  private onFpsUpdate?: (fps: number) => void;
  private onBackgroundFrame?: () => void;
  private destroyed = false;

  constructor(
    canvas: HTMLCanvasElement,
    onFpsUpdate?: (fps: number) => void,
    onBackgroundFrame?: () => void
  ) {
    this.canvas = canvas;
    this.onFpsUpdate = onFpsUpdate;
    this.onBackgroundFrame = onBackgroundFrame;

    // Omit `desynchronized: true` so Windows DWM + ANGLE D3D11 DirectComposition maintains
    // steady triple-buffered VSync pacing without micro-judder under frosted-glass overlays.
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    });

    if (!gl) {
      throw new Error('WebGL 2.0 context is not available on this device.');
    }
    this.gl = gl;
    // Keep UNPACK_PREMULTIPLY_ALPHA_WEBGL=false by default so Chromium/ANGLE D3D11 takes
    // the zero-copy GPU-to-GPU hardware video texture fast path (NVDEC/QuickSync/VCN -> WebGL).
    // Transparent PNG uploads temporarily toggle it true only around `img` texImage2D calls.
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);

    // Kick off non-blocking parallel shader compilation so UI paints immediately with zero freeze
    this.parallelCompileExt = gl.getExtension(
      'KHR_parallel_shader_compile'
    ) as { COMPLETION_STATUS_KHR: number } | null;

    this.program = this.startProgramLink(
      COMPOSITOR_VERTEX_SHADER,
      COMPOSITOR_FRAGMENT_SHADER
    );
    this.postProgram = this.startProgramLink(
      POSTPROCESS_VERTEX_SHADER,
      MASTER_POST_FRAGMENT_SHADER
    );

    for (let i = 0; i < 4; i++) {
      this.textures.push(this.createVideoTexture());
    }

    const fboResources = this.createOffscreenFbo(canvas.width || 1280, canvas.height || 720);
    this.fbo = fboResources.fbo;
    this.fboTex = fboResources.tex;

    this.canvas.addEventListener('webglcontextlost', this.handleContextLost);
    videoRegistry.ensureOffscreenListener();
    videoRegistry.heldVideoSource = this.heldVideoSource;
  }

  private heldVideoSource = (id: DeckId) => this.lastUploadedVideoUrl[DECK_IDS.indexOf(id)];

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    if (videoRegistry.heldVideoSource === this.heldVideoSource) videoRegistry.heldVideoSource = undefined;
    this.stop();
  };

  private startShaderCompile(type: number, source: string): WebGLShader {
    const shader = this.gl.createShader(type);
    if (!shader) throw new Error('Failed to allocate WebGLShader');
    this.gl.shaderSource(shader, source);
    this.gl.compileShader(shader);
    this.pendingShaders.push(shader);
    return shader;
  }

  private startProgramLink(vsSource: string, fsSource: string): WebGLProgram {
    const vs = this.startShaderCompile(this.gl.VERTEX_SHADER, vsSource);
    const fs = this.startShaderCompile(this.gl.FRAGMENT_SHADER, fsSource);
    const program = this.gl.createProgram();
    if (!program) throw new Error('Failed to create WebGLProgram');
    this.gl.attachShader(program, vs);
    this.gl.attachShader(program, fs);
    this.gl.linkProgram(program);
    return program;
  }

  private ensureProgramsReady(): boolean {
    if (this.programsReady) return true;
    const gl = this.gl;
    if (this.parallelCompileExt) {
      const done1 = gl.getProgramParameter(
        this.program,
        this.parallelCompileExt.COMPLETION_STATUS_KHR
      );
      const done2 = gl.getProgramParameter(
        this.postProgram,
        this.parallelCompileExt.COMPLETION_STATUS_KHR
      );
      if (!done1 || !done2) return false;
    }

    for (const sh of this.pendingShaders) {
      gl.deleteShader(sh);
    }
    this.pendingShaders = [];

    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(this.program);
      throw new Error(`Compositor shader program link failed:\n${log}`);
    }
    if (!gl.getProgramParameter(this.postProgram, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(this.postProgram);
      throw new Error(`Post shader program link failed:\n${log}`);
    }

    const quad = this.createFullscreenQuads();
    this.vbo = quad.vbo;
    this.vao = quad.vao;
    this.postVao = quad.postVao;

    this.uniforms = {
      tex: [0, 1, 2, 3].map((i) => gl.getUniformLocation(this.program, `uTex${i}`)),
      hasTex: gl.getUniformLocation(this.program, 'uHasTex'),
      swapRB: gl.getUniformLocation(this.program, 'uSwapRB'),
      isImage: gl.getUniformLocation(this.program, 'uIsImage'),
      texAspect: gl.getUniformLocation(this.program, 'uTexAspect'),
      opacity: gl.getUniformLocation(this.program, 'uOpacity'),
      blendMode: gl.getUniformLocation(this.program, 'uBlendMode'),
      transform: gl.getUniformLocation(this.program, 'uTransform'),
      crop: gl.getUniformLocation(this.program, 'uCrop'),
      deckFxA: gl.getUniformLocation(this.program, 'uDeckFxA'),
      deckFxB: gl.getUniformLocation(this.program, 'uDeckFxB'),
      deckFxC: gl.getUniformLocation(this.program, 'uDeckFxC'),
      crossfader: gl.getUniformLocation(this.program, 'uCrossfader'),
      xfadeDecks: gl.getUniformLocation(this.program, 'uXfadeDecks'),
      extraDecks: gl.getUniformLocation(this.program, 'uExtraDecks'),
      transitionType: gl.getUniformLocation(this.program, 'uTransitionType'),
      layoutMode: gl.getUniformLocation(this.program, 'uLayoutMode'),
      splitPair: gl.getUniformLocation(this.program, 'uSplitPair'),
      outputSource: gl.getUniformLocation(this.program, 'uOutputSource'),
      masterOpacity: gl.getUniformLocation(this.program, 'uMasterOpacity'),
      blackout: gl.getUniformLocation(this.program, 'uBlackout'),
      applyMasterInPass1: gl.getUniformLocation(this.program, 'uApplyMasterInPass1'),
      time: gl.getUniformLocation(this.program, 'uTime'),
      resolution: gl.getUniformLocation(this.program, 'uResolution'),
    };

    this.postUniforms = {
      compositeTex: gl.getUniformLocation(this.postProgram, 'uCompositeTex'),
      masterFxA: gl.getUniformLocation(this.postProgram, 'uMasterFxA'),
      masterFxB: gl.getUniformLocation(this.postProgram, 'uMasterFxB'),
      masterFxC: gl.getUniformLocation(this.postProgram, 'uMasterFxC'),
      beatFx: gl.getUniformLocation(this.postProgram, 'uBeatFx'),
      masterOpacity: gl.getUniformLocation(this.postProgram, 'uMasterOpacity'),
      blackout: gl.getUniformLocation(this.postProgram, 'uBlackout'),
      time: gl.getUniformLocation(this.postProgram, 'uTime'),
      resolution: gl.getUniformLocation(this.postProgram, 'uResolution'),
    };

    gl.useProgram(this.program);
    for (let i = 0; i < 4; i++) {
      gl.uniform1i(this.uniforms.tex[i], i);
    }

    gl.useProgram(this.postProgram);
    gl.uniform1i(this.postUniforms.compositeTex, 0);
    this.programsReady = true;
    return true;
  }

  private createFullscreenQuads(): {
    vbo: WebGLBuffer;
    vao: WebGLVertexArrayObject;
    postVao: WebGLVertexArrayObject;
  } {
    const gl = this.gl;
    const vbo = gl.createBuffer();
    const vao = gl.createVertexArray();
    const postVao = gl.createVertexArray();
    if (!vbo || !vao || !postVao) throw new Error('Failed to allocate quad buffers');

    const vertices = new Float32Array([
      -1, -1,
       1, -1,
      -1,  1,
      -1,  1,
       1, -1,
       1,  1,
    ]);

    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

    // VAO for Pass 1
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    const posLoc1 = gl.getAttribLocation(this.program, 'aPosition');
    gl.enableVertexAttribArray(posLoc1);
    gl.vertexAttribPointer(posLoc1, 2, gl.FLOAT, false, 0, 0);

    // VAO for Pass 2
    gl.bindVertexArray(postVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    const posLoc2 = gl.getAttribLocation(this.postProgram, 'aPosition');
    gl.enableVertexAttribArray(posLoc2);
    gl.vertexAttribPointer(posLoc2, 2, gl.FLOAT, false, 0, 0);

    gl.bindVertexArray(null);
    return { vbo, vao, postVao };
  }

  private createVideoTexture(): WebGLTexture {
    const gl = this.gl;
    const tex = gl.createTexture();
    if (!tex) throw new Error('Failed to create WebGLTexture');

    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([0, 0, 0, 255])
    );
    return tex;
  }

  private createOffscreenFbo(width: number, height: number): {
    fbo: WebGLFramebuffer;
    tex: WebGLTexture;
  } {
    const gl = this.gl;
    const fbo = gl.createFramebuffer();
    const tex = gl.createTexture();
    if (!fbo || !tex) throw new Error('Failed to create offscreen FBO');

    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    this.fboWidth = width;
    this.fboHeight = height;
    return { fbo, tex };
  }

  private ensureFboSize(width: number, height: number): void {
    if (this.fboWidth === width && this.fboHeight === height) return;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.fboTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    this.fboWidth = width;
    this.fboHeight = height;
  }

  start(): void {
    if (this.rafId !== null || this.destroyed) return;
    const now = performance.now();
    this.nextFrameTs = now;
    this.lastRafTs = now;
    this.fpsLastSampleTs = now;
    this.fpsFrames = 0;
    this.rafId = requestAnimationFrame(this.loop);
    this.startBackgroundHeartbeat();
  }

  stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.stopBackgroundHeartbeat();
  }

  /**
   * Unthrottled 30fps Web Worker heartbeat:
   * - Zero work when mainWindow is visible (rAF is firing smoothly).
   * - The instant mainWindow is minimized or hidden (Windows DWM pauses rAF!),
   *   this Worker seamlessly drives WebGL compositing & WebRTC frame push at a locked 30fps
   *   so the external projector output stays 100% fluid with zero stutter!
   */
  private startBackgroundHeartbeat(): void {
    if (this.bgWorker || typeof Worker === 'undefined') return;
    try {
      const code = `const id = setInterval(() => postMessage(0), 33); self.onmessage = () => clearInterval(id);`;
      const blob = new Blob([code], { type: 'application/javascript' });
      this.bgWorkerUrl = URL.createObjectURL(blob);
      const worker = new Worker(this.bgWorkerUrl);
      worker.onmessage = () => {
        if (this.destroyed || this.rafId === null) return;
        const now = performance.now();
        // Only step in when the window is hidden/minimized or rAF has stalled > 55ms
        if (!document.hidden && now - this.lastRafTs < 55) return;
        this.tickCompositor(now, true);
      };
      this.bgWorker = worker;
    } catch {
      // Fallback ignored if Workers are unavailable
    }
  }

  private stopBackgroundHeartbeat(): void {
    if (this.bgWorker) {
      try {
        this.bgWorker.postMessage('stop');
        this.bgWorker.terminate();
      } catch {
        // Ignore terminate error
      }
      this.bgWorker = null;
    }
    if (this.bgWorkerUrl) {
      URL.revokeObjectURL(this.bgWorkerUrl);
      this.bgWorkerUrl = null;
    }
  }

  private loop = (now: number): void => {
    if (this.destroyed) return;
    this.lastRafTs = now;
    this.rafId = requestAnimationFrame(this.loop);
    this.tickCompositor(now, false);
  };

  private tickCompositor(now: number, fromBackgroundWorker: boolean): void {
    // Phase-locked 30fps pacing across 60 / 120 / 144 / 165 / 240Hz monitors:
    // Anime & online MV sources are 24-30fps, so locking strictly at 30fps cuts GPU fill-rate
    // and external output capture overhead by >60% on high-refresh laptops while eliminating
    // uneven cadence judder and frame drops.
    const deltaToTarget = now - this.nextFrameTs;
    if (deltaToTarget < -1.5) {
      return;
    }
    this.nextFrameTs =
      deltaToTarget > WebGLCompositor.FRAME_INTERVAL_MS * 2
        ? now + WebGLCompositor.FRAME_INTERVAL_MS
        : this.nextFrameTs + WebGLCompositor.FRAME_INTERVAL_MS;

    const state = useVJStore.getState();
    const isEco = state.master.qualityPreset === 'eco';

    const targetW = isEco ? 1280 : 1920;
    const targetH = isEco ? 720 : 1080;
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    this.renderFrame(now, state, fromBackgroundWorker);

    if (fromBackgroundWorker) {
      // Explicitly flush GPU queue & nudge CanvasCaptureMediaStreamTrack when DWM pauses BeginMainFrame
      this.gl.flush();
      this.onBackgroundFrame?.();
    }

    this.fpsFrames++;
    if (now - this.fpsLastSampleTs >= 1000) {
      const measuredFps = Math.min(
        WebGLCompositor.TARGET_FPS,
        Math.round((this.fpsFrames * 1000) / (now - this.fpsLastSampleTs))
      );
      this.fpsFrames = 0;
      this.fpsLastSampleTs = now;
      if (measuredFps !== this.lastReportedFps) {
        this.lastReportedFps = measuredFps;
        this.onFpsUpdate?.(measuredFps);
      }
    }
  }

  private renderFrame(
    now: number,
    state: ReturnType<typeof useVJStore.getState>,
    fromBackgroundWorker = false
  ): void {
    const gl = this.gl;
    if (!this.ensureProgramsReady() || !this.uniforms || !this.postUniforms) {
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return;
    }
    const { decks, master } = state;
    const elapsedSec = (now - this.startTs) * 0.001;
    const isBlackout = master.blackout || master.masterOpacity <= 0.0001;
    const hasBeatFx =
      !isBlackout && trackSenseManager.sampleBeatFxUniforms(now, this.beatFxArr);
    const useMasterPass =
      !isBlackout && (hasActiveFilters(master.activeFilters) || hasBeatFx);

    if (useMasterPass) {
      this.ensureFboSize(this.canvas.width, this.canvas.height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.program);

    // Update 4 deck textures with Smart Idle Throttling
    for (let i = 0; i < 4; i++) {
      const deckId = DECK_IDS[i];
      const deck = decks[deckId];
      const isOffscreen = deck.sourceUrl.startsWith('capture://offscreen:');
      const isImage = deck.sourceType === 'image';
      const offscreenFrame = isOffscreen
        ? videoRegistry.getOffscreenFrame(deckId)
        : undefined;
      const img = isImage ? videoRegistry.getImage(deckId) : undefined;
      const video =
        isOffscreen || isImage ? undefined : videoRegistry.get(deckId);
      const ready = isOffscreen
        ? Boolean(offscreenFrame && offscreenFrame.width > 0)
        : isImage
        ? Boolean(img && img.complete && img.naturalWidth > 0)
        : Boolean(
            video &&
              deck.sourceUrl &&
              video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
              video.videoWidth > 0
          );

      const isMultiLayout = master.layoutMode !== 'mix';
      const isDirectSource = master.outputSource === deckId;
      let visibleInProgram =
        !isBlackout && (isMultiLayout || isDirectSource || deck.opacity > 0.0001);
      if (
        !isMultiLayout &&
        master.outputSource === 'PGM' &&
        master.crossfaderLeft !== master.crossfaderRight
      ) {
        if (deckId === master.crossfaderLeft && master.crossfader >= 0.999) {
          visibleInProgram = false;
        }
        if (deckId === master.crossfaderRight && master.crossfader <= 0.001) {
          visibleInProgram = false;
        }
      }

      // Freeze-frame hold: keep last GPU frame visible while seeking/buffering so screen never flashes black
      const holdPrevFrame = Boolean(deck.sourceUrl) && this.hasInitializedTex[i];
      this.hasTexArr[i] = ready || holdPrevFrame ? 1 : 0;
      this.swapRBArr[i] = isOffscreen ? 1 : 0;
      this.isImageArr[i] = isImage ? 1 : 0;
      if (isOffscreen && offscreenFrame && offscreenFrame.height > 0) {
        this.texAspectArr[i] = offscreenFrame.width / offscreenFrame.height;
      } else if (isImage && img && img.naturalWidth > 0 && img.naturalHeight > 0) {
        this.texAspectArr[i] = img.naturalWidth / img.naturalHeight;
      } else if (video && video.videoWidth > 0 && video.videoHeight > 0) {
        this.texAspectArr[i] = video.videoWidth / video.videoHeight;
      } else if (!deck.sourceUrl) {
        this.texAspectArr[i] = 16 / 9;
      }
      this.opacityArr[i] = deck.opacity;
      this.blendModeArr[i] = BLEND_MODE_INDEX[deck.blendMode];

      const off = i * 4;
      this.transformArr[off] = deck.transform.scale;
      this.transformArr[off + 1] = deck.transform.offsetX;
      this.transformArr[off + 2] = deck.transform.offsetY;
      this.transformArr[off + 3] = (deck.transform.rotation * Math.PI) / 180;

      this.cropArr[off] = deck.crop.left;
      this.cropArr[off + 1] = deck.crop.right;
      this.cropArr[off + 2] = deck.crop.top;
      this.cropArr[off + 3] = deck.crop.bottom;

      const fx = deck.filters;
      this.deckFxAArr[off] = fx.rgbSplit;
      this.deckFxAArr[off + 1] = fx.kaleidoscope;
      this.deckFxAArr[off + 2] = fx.sobelEdge;
      this.deckFxAArr[off + 3] = fx.mosaic;

      this.deckFxBArr[off] = fx.invert ? 1 : 0;
      this.deckFxBArr[off + 1] = fx.strobe;
      this.deckFxBArr[off + 2] = fx.hue;
      this.deckFxBArr[off + 3] = fx.saturation;

      this.deckFxCArr[off] = fx.contrast;
      this.deckFxCArr[off + 1] = 0;
      this.deckFxCArr[off + 2] = 0;
      this.deckFxCArr[off + 3] = 0;

      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, this.textures[i]);

      // Reclaim GPU VRAM immediately when a deck is cleared/ejected
      if (!deck.sourceUrl && this.hasInitializedTex[i]) {
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          1,
          1,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          new Uint8Array([0, 0, 0, 255])
        );
        this.hasInitializedTex[i] = false;
        this.lastUploadedTime[i] = -1;
        this.lastUploadedImgUrl[i] = '';
        this.lastUploadedVideoUrl[i] = '';
        this.lastOffscreenSeq[i] = -1;
        this.lastVideoFrameSeq[i] = -1;
        this.texWidths[i] = 0;
        this.texHeights[i] = 0;
        this.wasVisible[i] = false;
        continue;
      }

      const justBecameVisible = visibleInProgram && !this.wasVisible[i];
      this.wasVisible[i] = visibleInProgram;

      // Prime one texture for a cued djay video. A seek as Automix starts
      // can otherwise leave the incoming deck blank for the first few beats.
      const prime = deck.djay && video && this.lastUploadedVideoUrl[i] !== deck.sourceUrl;
      if (ready && (visibleInProgram || prime)) {
        if (isOffscreen && offscreenFrame) {
          if (justBecameVisible || offscreenFrame.seq !== this.lastOffscreenSeq[i]) {
            if (
              this.hasInitializedTex[i] &&
              this.texWidths[i] === offscreenFrame.width &&
              this.texHeights[i] === offscreenFrame.height
            ) {
              gl.texSubImage2D(
                gl.TEXTURE_2D,
                0,
                0,
                0,
                offscreenFrame.width,
                offscreenFrame.height,
                gl.RGBA,
                gl.UNSIGNED_BYTE,
                offscreenFrame.data
              );
            } else {
              gl.texImage2D(
                gl.TEXTURE_2D,
                0,
                gl.RGBA,
                offscreenFrame.width,
                offscreenFrame.height,
                0,
                gl.RGBA,
                gl.UNSIGNED_BYTE,
                offscreenFrame.data
              );
              this.texWidths[i] = offscreenFrame.width;
              this.texHeights[i] = offscreenFrame.height;
            }
            this.lastOffscreenSeq[i] = offscreenFrame.seq;
            this.lastUploadedVideoUrl[i] = '';
            this.hasInitializedTex[i] = true;
          }
        } else if (isImage && img) {
          // Animated GIF/WebP updates every frame; static PNG/JPG uploads once (zero idle cost)
          const isAnimated = /\.(gif|webp)$/i.test(deck.sourceLabel);
          if (
            justBecameVisible ||
            isAnimated ||
            this.lastUploadedImgUrl[i] !== deck.sourceUrl
          ) {
            // Enable premultiplied alpha ONLY for transparent PNG/image uploads so edges stay halo-free
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
            this.texWidths[i] = img.naturalWidth;
            this.texHeights[i] = img.naturalHeight;
            this.lastUploadedImgUrl[i] = deck.sourceUrl;
            this.lastUploadedVideoUrl[i] = '';
            this.hasInitializedTex[i] = true;
          }
        } else if (video) {
          // Wake up laptop decoder if a playing deck got suspended while off-screen
          if (deck.isPlaying && video.paused && now - this.lastWakePlayMs[i] > 500) {
            this.lastWakePlayMs[i] = now;
            video.play().catch(() => {});
          }
          const sourceChanged = this.lastUploadedVideoUrl[i] !== deck.sourceUrl;
          const rvfcSeq = videoRegistry.getVideoFrameSeq(deckId);
          // Sync strictly to decoded video frames via requestVideoFrameCallback (with currentTime
          // fallback so seeks/loops/src reloads never freeze on a stale callback counter).
          const hasNewDecodedFrame = fromBackgroundWorker
            ? !video.paused || video.currentTime !== this.lastUploadedTime[i]
            : rvfcSeq > 0 && !video.paused
            ? rvfcSeq !== this.lastVideoFrameSeq[i] ||
              video.currentTime !== this.lastUploadedTime[i]
            : video.currentTime !== this.lastUploadedTime[i] || !video.paused;
          const frameChanged =
            justBecameVisible ||
            sourceChanged ||
            !this.hasInitializedTex[i] ||
            hasNewDecodedFrame;

          if (frameChanged) {
            const vw = video.videoWidth;
            const vh = video.videoHeight;
            if (
              this.hasInitializedTex[i] &&
              !sourceChanged &&
              this.texWidths[i] === vw &&
              this.texHeights[i] === vh
            ) {
              // In-place GPU texture update avoids reallocating VRAM storage every frame
              gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, video);
            } else {
              gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
              this.texWidths[i] = vw;
              this.texHeights[i] = vh;
            }
            this.lastUploadedTime[i] = video.currentTime;
            this.lastUploadedVideoUrl[i] = deck.sourceUrl;
            if (rvfcSeq >= 0) this.lastVideoFrameSeq[i] = rvfcSeq;
            this.hasInitializedTex[i] = true;
          }
        }
      }
    }

    gl.uniform1iv(this.uniforms.hasTex, this.hasTexArr);
    gl.uniform1iv(this.uniforms.swapRB, this.swapRBArr);
    gl.uniform1iv(this.uniforms.isImage, this.isImageArr);
    gl.uniform1fv(this.uniforms.texAspect, this.texAspectArr);
    gl.uniform1fv(this.uniforms.opacity, this.opacityArr);
    gl.uniform1iv(this.uniforms.blendMode, this.blendModeArr);
    gl.uniform4fv(this.uniforms.transform, this.transformArr);
    gl.uniform4fv(this.uniforms.crop, this.cropArr);
    gl.uniform4fv(this.uniforms.deckFxA, this.deckFxAArr);
    gl.uniform4fv(this.uniforms.deckFxB, this.deckFxBArr);
    gl.uniform4fv(this.uniforms.deckFxC, this.deckFxCArr);

    const xfadeL = DECK_IDS.indexOf(master.crossfaderLeft);
    const xfadeR = DECK_IDS.indexOf(master.crossfaderRight);
    gl.uniform1f(this.uniforms.crossfader, master.crossfader);
    gl.uniform2i(this.uniforms.xfadeDecks, xfadeL, xfadeR);
    let extra0 = -1;
    let extra1 = -1;
    for (let k = 0; k < 4; k++) {
      if (k !== xfadeL && k !== xfadeR) {
        if (extra0 === -1) extra0 = k;
        else extra1 = k;
      }
    }
    gl.uniform2i(this.uniforms.extraDecks, extra0, extra1);
    gl.uniform1i(this.uniforms.transitionType, TRANSITION_INDEX[master.transitionType]);
    gl.uniform1i(this.uniforms.layoutMode, LAYOUT_INDEX[master.layoutMode]);
    const [pairA, pairB] = SPLIT_PAIR_INDICES[master.splitPair];
    gl.uniform2i(this.uniforms.splitPair, pairA, pairB);
    const outSrcIdx =
      master.outputSource === 'PGM'
        ? 0
        : DECK_IDS.indexOf(master.outputSource) + 1;
    gl.uniform1i(this.uniforms.outputSource, outSrcIdx);
    gl.uniform1f(this.uniforms.masterOpacity, master.masterOpacity);
    gl.uniform1i(this.uniforms.blackout, master.blackout ? 1 : 0);
    gl.uniform1i(this.uniforms.applyMasterInPass1, useMasterPass ? 0 : 1);
    gl.uniform1f(this.uniforms.time, elapsedSec);
    gl.uniform2f(this.uniforms.resolution, this.canvas.width, this.canvas.height);

    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // Pass 2: Full-frame Master VJ Post-Processing (only when Master FX active)
    if (useMasterPass) {
      const mfx = master.activeFilters;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.useProgram(this.postProgram);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.fboTex);

      gl.uniform4f(
        this.postUniforms.masterFxA,
        mfx.rgbSplit,
        mfx.kaleidoscope,
        mfx.sobelEdge,
        mfx.mosaic
      );
      gl.uniform4f(
        this.postUniforms.masterFxB,
        mfx.invert ? 1 : 0,
        mfx.strobe,
        mfx.hue,
        mfx.saturation
      );
      gl.uniform4f(this.postUniforms.masterFxC, mfx.contrast, 0, 0, 0);
      gl.uniform4fv(this.postUniforms.beatFx, this.beatFxArr);
      gl.uniform1f(this.postUniforms.masterOpacity, master.masterOpacity);
      gl.uniform1i(this.postUniforms.blackout, master.blackout ? 1 : 0);
      gl.uniform1f(this.postUniforms.time, elapsedSec);
      gl.uniform2f(this.postUniforms.resolution, this.canvas.width, this.canvas.height);

      gl.bindVertexArray(this.postVao);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    gl.bindVertexArray(null);
  }

  destroy(): void {
    this.destroyed = true;
    if (videoRegistry.heldVideoSource === this.heldVideoSource) videoRegistry.heldVideoSource = undefined;
    this.stop();
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);

    const gl = this.gl;
    for (const tex of this.textures) {
      gl.deleteTexture(tex);
    }
    this.textures = [];
    for (const sh of this.pendingShaders) {
      gl.deleteShader(sh);
    }
    this.pendingShaders = [];
    gl.deleteTexture(this.fboTex);
    gl.deleteFramebuffer(this.fbo);
    if (this.vbo) gl.deleteBuffer(this.vbo);
    if (this.vao) gl.deleteVertexArray(this.vao);
    if (this.postVao) gl.deleteVertexArray(this.postVao);
    gl.deleteProgram(this.program);
    gl.deleteProgram(this.postProgram);
  }
}
