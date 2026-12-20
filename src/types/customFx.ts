export type CustomFxKind =
  | 'filter-shader'
  | 'transition-shader'
  | 'transition-video';

export type CustomShaderFormat = 'isf' | 'glsl' | 'gl-transition';

export type VideoTransitionMode = 'luma' | 'stinger';

export type CustomFxParamType = 'float' | 'bool' | 'color';

export type CustomFxParamValue = number | boolean | [number, number, number, number];

export interface CustomFxParamDef {
  name: string;
  label?: string;
  type: CustomFxParamType;
  defaultValue: CustomFxParamValue;
  min?: number;
  max?: number;
  step?: number;
}

export interface CustomFxItem {
  id: string;
  name: string;
  kind: CustomFxKind;
  format?: CustomShaderFormat;
  code?: string;
  /** Video transition fields */
  videoMode?: VideoTransitionMode;
  videoFileName?: string;
  videoFilePath?: string;
  streamUrl?: string;
  lumaSoftness?: number;
  lumaInvert?: boolean;
  stingerCutPoint?: number;
  /** True for the built-in starter presets shipped out-of-the-box */
  builtinStarter?: boolean;
  /** Persisted user-tweaked parameter defaults */
  savedParams?: Record<string, CustomFxParamValue>;
  createdAt: number;
  updatedAt: number;
}

export interface CustomFxSaveShaderInput {
  id?: string;
  name: string;
  kind: 'filter-shader' | 'transition-shader';
  format?: CustomShaderFormat;
  code: string;
  builtinStarter?: boolean;
  savedParams?: Record<string, CustomFxParamValue>;
}

export interface CustomFxSaveVideoInput {
  id?: string;
  name: string;
  videoMode: VideoTransitionMode;
  videoFilePath: string;
  videoFileName?: string;
  lumaSoftness?: number;
  lumaInvert?: boolean;
  stingerCutPoint?: number;
}

export interface CustomFxImportedShaderFile {
  name: string;
  fileName: string;
  code: string;
}

export interface CustomFxImportedVideoFile {
  name: string;
  fileName: string;
  filePath: string;
  streamUrl: string;
  suggestedMode: VideoTransitionMode;
}
