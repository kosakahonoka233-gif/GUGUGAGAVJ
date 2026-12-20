import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  Film,
  FolderOpen,
  Play,
  Plus,
  PowerOff,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  customFxManager,
  type CustomFxSnapshot,
} from '../../engine/CustomFxManager';
import {
  buildAiPromptTemplate,
  NEW_FILTER_ISF_TEMPLATE,
  NEW_TRANSITION_GL_TEMPLATE,
} from '../../engine/customShaderCompiler';
import { useVJStore } from '../../store/useVJStore';
import type {
  CustomFxItem,
  CustomFxKind,
  CustomFxParamDef,
  VideoTransitionMode,
} from '../../types/customFx';

interface CustomFxStudioModalProps {
  open: boolean;
  initialTab?: CustomFxKind;
  onClose: () => void;
}

export const CustomFxStudioModal: React.FC<CustomFxStudioModalProps> = ({
  open,
  initialTab = 'filter-shader',
  onClose,
}) => {
  const { t } = useTranslation();
  const [snap, setSnap] = useState<CustomFxSnapshot>(() => customFxManager.getSnapshot());
  const activeCustomTransitionId = useVJStore((s) => s.master.customTransitionId);
  const setCustomTransitionId = useVJStore((s) => s.setCustomTransitionId);

  const [tab, setTab] = useState<CustomFxKind>(initialTab);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Shader draft state
  const [draftName, setDraftName] = useState('');
  const [draftCode, setDraftCode] = useState(NEW_FILTER_ISF_TEMPLATE);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    error: string | null;
    params: CustomFxParamDef[];
  } | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  // Video transition draft state
  const [vidName, setVidName] = useState('');
  const [vidPath, setVidPath] = useState('');
  const [vidFileName, setVidFileName] = useState('');
  const [vidStreamUrl, setVidStreamUrl] = useState('');
  const [vidMode, setVidMode] = useState<VideoTransitionMode>('luma');
  const [vidSoftness, setVidSoftness] = useState(0.08);
  const [vidInvert, setVidInvert] = useState(false);
  const [vidCutPoint, setVidCutPoint] = useState(0.5);

  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return customFxManager.subscribe(setSnap);
  }, []);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      void customFxManager.init();
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const tabItems = useMemo(
    () => snap.items.filter((i) => i.kind === tab),
    [snap.items, tab]
  );

  const loadItemIntoDraft = (item: CustomFxItem) => {
    setSelectedId(item.id);
    setTestResult(null);
    if (item.kind === 'transition-video') {
      setVidName(item.name);
      setVidPath(item.videoFilePath ?? '');
      setVidFileName(item.videoFileName ?? '');
      setVidStreamUrl(item.streamUrl ?? '');
      setVidMode(item.videoMode ?? 'luma');
      setVidSoftness(item.lumaSoftness ?? 0.08);
      setVidInvert(Boolean(item.lumaInvert));
      setVidCutPoint(item.stingerCutPoint ?? 0.5);
    } else {
      setDraftName(item.name);
      setDraftCode(item.code ?? '');
    }
  };

  // Auto-select first item when switching tabs if current selection does not match tab
  useEffect(() => {
    if (!open) return;
    const match = tabItems.find((i) => i.id === selectedId);
    if (match) return;
    if (tabItems.length > 0) {
      loadItemIntoDraft(tabItems[0]);
    } else {
      setSelectedId(null);
      setTestResult(null);
      if (tab === 'filter-shader') {
        setDraftName('My Custom Filter');
        setDraftCode(NEW_FILTER_ISF_TEMPLATE);
      } else if (tab === 'transition-shader') {
        setDraftName('My Custom Transition');
        setDraftCode(NEW_TRANSITION_GL_TEMPLATE);
      } else {
        setVidName('');
        setVidPath('');
        setVidFileName('');
        setVidStreamUrl('');
        setVidMode('luma');
        setVidSoftness(0.08);
        setVidInvert(false);
        setVidCutPoint(0.5);
      }
    }
  }, [open, tab, tabItems.length]);

  const showToast = (msg: string) => {
    setStatusToast(msg);
    window.setTimeout(() => {
      setStatusToast((cur) => (cur === msg ? null : cur));
    }, 2600);
  };

  if (!open) return null;

  const handleNewBlank = () => {
    setSelectedId(null);
    setTestResult(null);
    if (tab === 'filter-shader') {
      setDraftName('New Filter');
      setDraftCode(NEW_FILTER_ISF_TEMPLATE);
    } else if (tab === 'transition-shader') {
      setDraftName('New Transition');
      setDraftCode(NEW_TRANSITION_GL_TEMPLATE);
    } else {
      setVidName('');
      setVidPath('');
      setVidFileName('');
      setVidStreamUrl('');
      setVidMode('luma');
      setVidSoftness(0.08);
      setVidInvert(false);
      setVidCutPoint(0.5);
    }
  };

  const handleImportShader = async () => {
    if (!window.luminaAPI?.importCustomShaderDialog) return;
    try {
      const imported = await window.luminaAPI.importCustomShaderDialog();
      if (!imported) return;
      setSelectedId(null);
      setDraftName(imported.name);
      setDraftCode(imported.code);
      const kind = tab === 'transition-shader' ? 'transition-shader' : 'filter-shader';
      const check = customFxManager.testCompileDraft(kind, imported.code);
      setTestResult(check);
      showToast(t('customFx.importedFile', { name: imported.fileName }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err));
    }
  };

  const handleImportVideo = async () => {
    if (!window.luminaAPI?.importCustomVideoDialog) return;
    try {
      const imported = await window.luminaAPI.importCustomVideoDialog();
      if (!imported) return;
      setSelectedId(null);
      setVidName(imported.name);
      setVidPath(imported.filePath);
      setVidFileName(imported.fileName);
      setVidStreamUrl(imported.streamUrl);
      setVidMode(imported.suggestedMode);
      showToast(t('customFx.importedFile', { name: imported.fileName }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err));
    }
  };

  const handleTestCompile = () => {
    if (tab === 'transition-video') return;
    const res = customFxManager.testCompileDraft(tab, draftCode);
    setTestResult(res);
  };

  const handleSaveShader = async (andActivate: boolean) => {
    if (tab === 'transition-video') return;
    const check = customFxManager.testCompileDraft(tab, draftCode);
    setTestResult(check);
    if (!check.ok) return;

    setBusy(true);
    try {
      const saved = await customFxManager.saveShaderFx({
        id: selectedId ?? undefined,
        name: draftName.trim() || 'Untitled FX',
        kind: tab,
        code: draftCode,
      });
      setSelectedId(saved.id);
      if (andActivate) {
        if (tab === 'filter-shader') {
          customFxManager.toggleFilterEnabled(saved.id, true);
        } else {
          setCustomTransitionId(saved.id);
        }
      }
      showToast(t('customFx.savedOk', { name: saved.name }));
    } catch (err) {
      setTestResult({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
        params: [],
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveVideo = async (andActivate: boolean) => {
    if (!vidPath) {
      showToast(t('customFx.pickVideoFirst'));
      return;
    }
    setBusy(true);
    try {
      const saved = await customFxManager.saveVideoTransition({
        id: selectedId ?? undefined,
        name: vidName.trim() || vidFileName || 'Video Transition',
        videoMode: vidMode,
        videoFilePath: vidPath,
        videoFileName: vidFileName,
        lumaSoftness: vidSoftness,
        lumaInvert: vidInvert,
        stingerCutPoint: vidCutPoint,
      });
      setSelectedId(saved.id);
      setVidPath(saved.videoFilePath ?? vidPath);
      setVidStreamUrl(saved.streamUrl ?? vidStreamUrl);
      if (andActivate) {
        setCustomTransitionId(saved.id);
      }
      showToast(t('customFx.savedOk', { name: saved.name }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleExportShader = async () => {
    if (tab === 'transition-video' || !window.luminaAPI?.exportCustomShaderDialog) return;
    const ext = tab === 'filter-shader' && /^\s*\/\*\{/.test(draftCode) ? '.fs' : '.glsl';
    const base = (draftName.trim() || 'custom-shader').replace(/[^a-zA-Z0-9_\-\u4e00-\u9fff\u3040-\u30ff]+/g, '_');
    const savedPath = await window.luminaAPI.exportCustomShaderDialog(`${base}${ext}`, draftCode);
    if (savedPath) {
      showToast(t('customFx.exportedOk'));
    }
  };

  const handleCopyAiPrompt = async () => {
    if (tab === 'transition-video') return;
    const prompt = buildAiPromptTemplate(tab, draftName);
    try {
      await navigator.clipboard.writeText(prompt);
      setCopiedPrompt(true);
      showToast(t('customFx.aiPromptCopied'));
      window.setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      showToast(t('customFx.aiPromptCopyFailed'));
    }
  };

  const handleDelete = async (id: string) => {
    await customFxManager.deleteFx(id);
    if (selectedId === id) {
      setSelectedId(null);
    }
    showToast(t('customFx.deletedOk'));
  };

  const handleRestoreStarters = async () => {
    setBusy(true);
    try {
      await customFxManager.restoreStarterPresets();
      showToast(t('customFx.restoredStarters'));
    } finally {
      setBusy(false);
    }
  };

  const activeError = selectedId ? snap.runtimeErrors[selectedId] : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col bg-studio-panel border border-studio-border rounded-xl overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-studio-border/80 bg-studio-surface/60 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-neon-violet shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-100 truncate">
                {t('customFx.studioTitle')}
              </h2>
              <p className="text-[10px] text-slate-400 truncate">
                {t('customFx.studioSubtitle')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {statusToast && (
              <span className="px-2 py-0.5 rounded bg-neon-emerald/20 border border-neon-emerald/50 text-[10px] font-medium text-neon-emerald">
                {statusToast}
              </span>
            )}
            <button
              type="button"
              onClick={() => void window.luminaAPI?.openCustomFxFolder?.()}
              className="flex items-center gap-1 px-2 py-1 rounded text-[10px] bg-studio-surface border border-studio-border text-slate-300 hover:bg-studio-hover"
              title={t('customFx.openFolder')}
            >
              <FolderOpen className="w-3 h-3" />
              <span className="hidden sm:inline">{t('customFx.openFolder')}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleRestoreStarters()}
              disabled={busy}
              className="flex items-center gap-1 px-2 py-1 rounded text-[10px] bg-studio-surface border border-studio-border text-slate-300 hover:bg-studio-hover"
              title={t('customFx.restoreStarters')}
            >
              <RotateCcw className="w-3 h-3" />
              <span className="hidden sm:inline">{t('customFx.restoreStarters')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                customFxManager.disableAllCustomFx();
                showToast(t('customFx.disabledAllOk'));
              }}
              className="flex items-center gap-1 px-2 py-1 rounded text-[10px] bg-rose-500/15 border border-rose-500/50 text-rose-400 hover:bg-rose-500/25"
              title={t('customFx.panicOffTooltip')}
            >
              <PowerOff className="w-3 h-3" />
              <span className="hidden sm:inline">{t('customFx.panicOff')}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded bg-studio-surface border border-studio-border text-slate-300 hover:text-white"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 3 Mode Tabs */}
        <div className="flex items-center gap-1.5 px-4 py-2 border-b border-studio-border/60 bg-studio-bg/50 shrink-0">
          {(
            [
              {
                id: 'filter-shader' as const,
                icon: Wand2,
                label: t('customFx.tabFilters'),
                count: snap.items.filter((i) => i.kind === 'filter-shader').length,
              },
              {
                id: 'transition-shader' as const,
                icon: Code2,
                label: t('customFx.tabShaderTransitions'),
                count: snap.items.filter((i) => i.kind === 'transition-shader').length,
              },
              {
                id: 'transition-video' as const,
                icon: Film,
                label: t('customFx.tabVideoTransitions'),
                count: snap.items.filter((i) => i.kind === 'transition-video').length,
              },
            ]
          ).map((entry) => {
            const Icon = entry.icon;
            const active = tab === entry.id;
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => setTab(entry.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                  active
                    ? 'bg-neon-violet/20 border-neon-violet text-neon-violet'
                    : 'bg-studio-surface border-studio-border text-slate-300 hover:bg-studio-hover'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{entry.label}</span>
                <span className="px-1.5 py-0.2 rounded-full bg-studio-bg text-[9px] font-mono text-slate-400">
                  {entry.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Main Split Body */}
        <div className="flex-1 min-h-0 grid grid-cols-12 overflow-hidden">
          {/* Left Library List */}
          <div className="col-span-4 border-r border-studio-border/70 flex flex-col min-h-0 bg-studio-bg/30">
            <div className="flex items-center gap-1.5 p-2.5 border-b border-studio-border/60 shrink-0">
              {tab !== 'transition-video' ? (
                <>
                  <button
                    type="button"
                    onClick={handleNewBlank}
                    className="flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded text-[11px] font-medium bg-studio-surface border border-studio-border text-slate-200 hover:bg-studio-hover"
                  >
                    <Plus className="w-3.5 h-3.5 text-neon-cyan" />
                    <span>{t('customFx.newBlank')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleImportShader()}
                    className="flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded text-[11px] font-medium bg-neon-cyan/15 border border-neon-cyan/50 text-neon-cyan hover:bg-neon-cyan/25"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{t('customFx.importFile')}</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleImportVideo()}
                  className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2 rounded text-[11px] font-semibold bg-neon-cyan/15 border border-neon-cyan/50 text-neon-cyan hover:bg-neon-cyan/25"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{t('customFx.importVideoBtn')}</span>
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {tabItems.length === 0 ? (
                <div className="p-4 text-center text-[11px] text-slate-400 space-y-1">
                  <p>{t('customFx.emptyList')}</p>
                </div>
              ) : (
                tabItems.map((item) => {
                  const isSelected = selectedId === item.id;
                  const isActive =
                    item.kind === 'filter-shader'
                      ? snap.enabledFilterIds.includes(item.id)
                      : activeCustomTransitionId === item.id;
                  const hasErr = Boolean(snap.runtimeErrors[item.id]);
                  const badge =
                    item.kind === 'transition-video'
                      ? (item.videoMode ?? 'luma').toUpperCase()
                      : (item.format ?? 'glsl').toUpperCase();

                  return (
                    <div
                      key={item.id}
                      onClick={() => loadItemIntoDraft(item)}
                      className={`group flex items-center justify-between gap-1.5 p-2 rounded-lg border cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-neon-violet/15 border-neon-violet/70'
                          : 'bg-studio-surface/70 border-studio-border/70 hover:bg-studio-hover'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              hasErr
                                ? 'bg-rose-500'
                                : isActive
                                ? 'bg-neon-emerald shadow-[0_0_6px_rgba(0,230,118,0.8)]'
                                : 'bg-slate-500/50'
                            }`}
                          />
                          <span className="text-[11px] font-semibold text-slate-100 truncate">
                            {item.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5 pl-3.5">
                          <span className="text-[9px] font-mono px-1 rounded bg-studio-bg text-slate-400">
                            {badge}
                          </span>
                          {item.builtinStarter && (
                            <span className="text-[9px] text-neon-cyan/80">
                              {t('customFx.starterBadge')}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (item.kind === 'filter-shader') {
                              customFxManager.toggleFilterEnabled(item.id);
                            } else {
                              setCustomTransitionId(isActive ? null : item.id);
                            }
                          }}
                          className={`px-1.5 py-0.5 rounded text-[9px] font-semibold border transition-colors ${
                            isActive
                              ? 'bg-neon-emerald/20 border-neon-emerald text-neon-emerald'
                              : 'bg-studio-bg border-studio-border text-slate-300 hover:text-white'
                          }`}
                        >
                          {isActive ? 'ON' : 'OFF'}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDelete(item.id);
                          }}
                          className="p-1 rounded text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
                          title={t('customFx.delete')}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Editor / Video Setup Pane */}
          <div className="col-span-8 flex flex-col min-h-0 p-3 gap-2.5 overflow-y-auto">
            {tab !== 'transition-video' ? (
              <>
                {/* Name & Action Toolbar */}
                <div className="flex items-center gap-2 flex-wrap">
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    placeholder={t('customFx.namePlaceholder')}
                    className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-md bg-studio-bg text-xs text-slate-100 border border-studio-border focus:outline-none focus:ring-1 focus:ring-neon-violet"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopyAiPrompt()}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-medium bg-studio-surface border border-studio-border text-neon-amber hover:bg-studio-hover"
                    title={t('customFx.aiPromptHint')}
                  >
                    <Copy className="w-3 h-3" />
                    <span>
                      {copiedPrompt ? t('customFx.copied') : t('customFx.copyAiPrompt')}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleTestCompile}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-medium bg-studio-surface border border-studio-border text-neon-cyan hover:bg-studio-hover"
                  >
                    <Play className="w-3 h-3" />
                    <span>{t('customFx.testCompile')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExportShader()}
                    className="flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] bg-studio-surface border border-studio-border text-slate-300 hover:bg-studio-hover"
                    title={t('customFx.exportShader')}
                  >
                    <Download className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSaveShader(true)}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-md text-[11px] font-semibold bg-neon-violet/25 border border-neon-violet text-neon-violet hover:bg-neon-violet/35"
                  >
                    <Save className="w-3 h-3" />
                    <span>{t('customFx.saveAndApply')}</span>
                  </button>
                </div>

                {/* Syntax Hint Bar */}
                <div className="text-[10px] text-slate-400 flex items-center justify-between gap-2 flex-wrap">
                  <span>
                    {tab === 'filter-shader'
                      ? t('customFx.filterFormatHint')
                      : t('customFx.transitionFormatHint')}
                  </span>
                  <span className="font-mono text-[9px] text-slate-500">
                    WebGL 2.0 · Sandbox Guard ON
                  </span>
                </div>

                {/* Compile Result / Error Banner */}
                {(testResult || activeError) && (
                  <div
                    className={`rounded-lg px-3 py-2 text-[11px] border ${
                      testResult && testResult.ok && !activeError
                        ? 'bg-neon-emerald/10 border-neon-emerald/50 text-neon-emerald'
                        : 'bg-rose-500/10 border-rose-500/60 text-rose-400'
                    }`}
                  >
                    {testResult && testResult.ok && !activeError ? (
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="flex items-center gap-1.5 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          {t('customFx.compileOk', { count: testResult.params.length })}
                        </span>
                        {testResult.params.length > 0 && (
                          <div className="flex items-center gap-1 flex-wrap">
                            {testResult.params.map((p) => (
                              <span
                                key={p.name}
                                className="px-1.5 py-0.5 rounded bg-studio-bg text-[9px] font-mono text-slate-300"
                              >
                                {p.label || p.name}: {p.type}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 font-semibold">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>{t('customFx.compileFailed')}</span>
                        </div>
                        <pre className="text-[10px] font-mono whitespace-pre-wrap break-all opacity-90">
                          {testResult?.error || activeError}
                        </pre>
                      </div>
                    )}
                  </div>
                )}

                {/* Code Editor */}
                <textarea
                  value={draftCode}
                  onChange={(e) => {
                    setDraftCode(e.target.value);
                    setTestResult(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Tab') {
                      e.preventDefault();
                      const el = e.currentTarget;
                      const start = el.selectionStart;
                      const end = el.selectionEnd;
                      const next = `${draftCode.slice(0, start)}  ${draftCode.slice(end)}`;
                      setDraftCode(next);
                      window.requestAnimationFrame(() => {
                        el.selectionStart = el.selectionEnd = start + 2;
                      });
                    }
                  }}
                  spellCheck={false}
                  className="flex-1 min-h-[220px] w-full p-3 rounded-lg bg-studio-bg text-[11px] font-mono leading-relaxed text-slate-100 border border-studio-border resize-none focus:outline-none focus:ring-1 focus:ring-neon-violet"
                />
              </>
            ) : (
              /* Zero-Code Video Transition Pane (Luma Matte / Alpha Stinger) */
              <div className="space-y-3">
                <div className="p-3 rounded-lg bg-studio-bg/60 border border-studio-border/60 text-[11px] text-slate-300 space-y-1">
                  <p className="font-semibold text-slate-100">
                    {t('customFx.videoGuideTitle')}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    {t('customFx.videoGuideBody')}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold text-slate-400">
                      {t('customFx.nameLabel')}
                    </label>
                    <input
                      type="text"
                      value={vidName}
                      onChange={(e) => setVidName(e.target.value)}
                      placeholder={t('customFx.videoNamePlaceholder')}
                      className="w-full px-2.5 py-1.5 rounded-md bg-studio-bg text-xs text-slate-100 border border-studio-border"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold text-slate-400">
                      {t('customFx.videoModeLabel')}
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setVidMode('luma')}
                        className={`py-1.5 px-2 rounded text-[11px] font-semibold border transition-colors ${
                          vidMode === 'luma'
                            ? 'bg-neon-cyan/20 border-neon-cyan text-neon-cyan'
                            : 'bg-studio-surface border-studio-border text-slate-300'
                        }`}
                      >
                        Luma Matte
                      </button>
                      <button
                        type="button"
                        onClick={() => setVidMode('stinger')}
                        className={`py-1.5 px-2 rounded text-[11px] font-semibold border transition-colors ${
                          vidMode === 'stinger'
                            ? 'bg-neon-magenta/20 border-neon-magenta text-neon-magenta'
                            : 'bg-studio-surface border-studio-border text-slate-300'
                        }`}
                      >
                        Alpha Stinger
                      </button>
                    </div>
                  </div>
                </div>

                {/* Selected Video Preview Box */}
                <div className="flex items-center gap-3 p-2.5 rounded-lg bg-studio-bg border border-studio-border/70">
                  <div className="w-36 aspect-video rounded bg-black overflow-hidden shrink-0 flex items-center justify-center border border-studio-border/50">
                    {vidStreamUrl ? (
                      <video
                        key={vidStreamUrl}
                        src={vidStreamUrl}
                        muted
                        loop
                        autoPlay
                        playsInline
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <Film className="w-6 h-6 text-slate-600" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="text-xs font-medium text-slate-200 truncate">
                      {vidFileName || t('customFx.noVideoSelected')}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleImportVideo()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium bg-studio-surface border border-studio-border text-neon-cyan hover:bg-studio-hover"
                    >
                      <Upload className="w-3 h-3" />
                      <span>{t('customFx.chooseVideoFile')}</span>
                    </button>
                  </div>
                </div>

                {/* Mode-Specific Controls */}
                {vidMode === 'luma' ? (
                  <div className="grid grid-cols-2 gap-3 p-2.5 rounded-lg bg-studio-surface/50 border border-studio-border/60">
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px]">
                        <span className="text-slate-400">{t('customFx.lumaSoftness')}</span>
                        <span className="font-mono text-slate-300">
                          {Math.round(vidSoftness * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.01}
                        max={0.35}
                        step={0.01}
                        value={vidSoftness}
                        onChange={(e) => setVidSoftness(Number(e.target.value))}
                        className="vj-fader w-full"
                      />
                    </div>
                    <div className="flex items-center">
                      <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={vidInvert}
                          onChange={(e) => setVidInvert(e.target.checked)}
                          className="accent-neon-cyan"
                        />
                        <span>{t('customFx.lumaInvert')}</span>
                      </label>
                    </div>
                  </div>
                ) : (
                  <div className="p-2.5 rounded-lg bg-studio-surface/50 border border-studio-border/60 space-y-1">
                    <div className="flex justify-between text-[10px]">
                      <span className="text-slate-400">{t('customFx.stingerCutPoint')}</span>
                      <span className="font-mono text-slate-300">
                        {Math.round(vidCutPoint * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={0.9}
                      step={0.02}
                      value={vidCutPoint}
                      onChange={(e) => setVidCutPoint(Number(e.target.value))}
                      className="vj-fader w-full"
                    />
                    <p className="text-[10px] text-slate-400">
                      {t('customFx.stingerCutHint')}
                    </p>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={busy || !vidPath}
                    onClick={() => void handleSaveVideo(true)}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold bg-neon-violet/25 border border-neon-violet text-neon-violet hover:bg-neon-violet/35 disabled:opacity-40"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{t('customFx.saveAndUseTransition')}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
