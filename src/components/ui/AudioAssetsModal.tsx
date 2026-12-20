import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Cloud,
  Download,
  FileJson,
  Mic,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { DRAWER_SPRING, EASE_EDITORIAL, SPRING_SNAP } from '../../styles/motionTokens';
import { audioController } from '../../services/audioController';
import {
  AwsConfigState,
  CloudTtsProvider,
  CookingStep,
  DishRecipe,
  VoiceEngine,
  VoiceStatus,
  VoiceStyle,
  VoiceTier,
} from '../../types/cooking';
import { normalizeSpokenScript } from '../../utils/spokenScript';
import {
  buildAudioManifest,
  deleteVoiceClip,
  getVoiceClip,
  listSavedVoiceMeta,
  saveVoiceClip,
} from '../../utils/voiceStorage';

interface AudioAssetsModalProps {
  isOpen: boolean;
  onClose: () => void;
  recipe: DishRecipe;
  activeSceneKey: string;
  activeScriptText: string;
  activeVoiceName: string;
  voiceTierLabel: VoiceTier | string;
  voiceEngine: VoiceEngine | string;
  voiceStatus: VoiceStatus | string;
  voiceError?: string;
  availableVoices: SpeechSynthesisVoice[];
  awsConfig: AwsConfigState;
  onChangeAwsConfig: (next: AwsConfigState) => void;
  onAttachAudioUrl: (sceneKey: string, url: string) => void;
  onTestActiveVoice: () => void;
  onTestGreeting: () => void;
  customAudioMap: Record<string, string>;
  customHostPoses?: Record<string, string>;
  onUploadHostPose?: (poseKey: string, url: string) => void;
  onUploadHostVideo?: (slot: string, url: string) => void;
  showSyncMonitor?: boolean;
  onToggleSyncMonitor?: () => void;
}

const HOST_POSE_SLOTS = [
  { key: 'idle', label: 'Idle (Smile)' },
  { key: 'talkOpen', label: 'Talk Open' },
  { key: 'talkClosed', label: 'Talk Closed' },
  { key: 'pointLeft', label: 'Point Left' },
  { key: 'pointRight', label: 'Point Right' },
  { key: 'cook', label: 'Cook / Ladle' },
];

export const AudioAssetsModal: React.FC<AudioAssetsModalProps> = ({
  isOpen,
  onClose,
  recipe,
  activeScriptText,
  activeVoiceName,
  voiceTierLabel,
  voiceEngine,
  voiceStatus,
  voiceError = '',
  availableVoices,
  awsConfig,
  onChangeAwsConfig,
  onAttachAudioUrl,
  onTestActiveVoice,
  onTestGreeting,
  customAudioMap,
  customHostPoses = {},
  onUploadHostPose,
  onUploadHostVideo,
  showSyncMonitor = false,
  onToggleSyncMonitor,
}) => {
  const [tab, setTab] = useState<'studio' | 'cloud'>('studio');
  const [recordingKey, setRecordingKey] = useState<string | null>(null);
  const [recSeconds, setRecSeconds] = useState(0);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [savedMeta, setSavedMeta] = useState<Record<string, { source: string; fileName: string }>>({});
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    void listSavedVoiceMeta().then((meta) => {
      if (active) setSavedMeta(meta as Record<string, { source: string; fileName: string }>);
    });
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      active = false;
      window.removeEventListener('keydown', onKey);
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [isOpen, onClose, recipe.id]);

  const scenes: {
    index: number;
    key: string;
    label: string;
    script: string;
    kind: 'welcome' | 'ingredients' | 'step' | 'serve';
  }[] = [
    {
      index: 0,
      key: `${recipe.id}:welcome`,
      label: 'Intro Greeting',
      script: `नमस्ते! आज हम बनाएंगे ${recipe.hindiName}। चलिए, साथ मिलकर बिना अंदाज़े के परफ़ेक्ट रेसिपी बनाते हैं।`,
      kind: 'welcome',
    },
    {
      index: 1,
      key: `${recipe.id}:intro`,
      label: 'Scene 1 · Ingredients & Swaps',
      script: recipe.introVoice.devanagari,
      kind: 'ingredients',
    },
    ...recipe.steps.map((s: CookingStep, idx: number) => ({
      index: idx + 2,
      key: `${recipe.id}:${s.id}`,
      label: `Step ${s.stepNumber}: ${s.title}`,
      script: s.voice.devanagari,
      kind: 'step' as const,
    })),
    {
      index: recipe.steps.length + 2,
      key: `${recipe.id}:serve`,
      label: 'Final Serve',
      script: `गरमागरम ${recipe.hindiName} तैयार है! परोसिए और आनंद लीजिए।`,
      kind: 'serve',
    },
  ];

  const tierBadgeClass =
    voiceTierLabel === 'Real Recording'
      ? 'bg-[#264222] text-[#E8F6E3]'
      : voiceTierLabel === 'Cloud Neural'
      ? 'bg-[#E3A02E] text-[#201612]'
      : 'bg-[#F8EBE4] text-[#9E462A] border border-[#DFB6A5]';

  const handleUploadSceneAudio = async (
    sceneKey: string,
    index: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ok = await saveVoiceClip(sceneKey, file, {
      mimeType: file.type || 'audio/mpeg',
      fileName: file.name || `scene-${index}.mp3`,
      source: 'user_recording',
    });
    const url = URL.createObjectURL(file);
    audioController.registerClip(sceneKey, url, 'My Recorded Voice · Warm EQ', 'Real Recording');
    onAttachAudioUrl(sceneKey, url);
    setPreviewUrls((p) => ({ ...p, [sceneKey]: url }));
    if (ok) {
      setSavedMeta((p) => ({
        ...p,
        [sceneKey]: { source: 'user_recording', fileName: file.name },
      }));
    }
  };

  const toggleRecord = async (sceneKey: string, index: number) => {
    setRecordError(null);
    if (recordingKey && recorderRef.current) {
      recorderRef.current.stop();
      if (timerRef.current) window.clearInterval(timerRef.current);
      setRecordingKey(null);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
        const url = URL.createObjectURL(blob);
        audioController.registerClip(sceneKey, url, 'My Recorded Voice · Warm EQ', 'Real Recording');
        onAttachAudioUrl(sceneKey, url);
        setPreviewUrls((p) => ({ ...p, [sceneKey]: url }));
        void saveVoiceClip(sceneKey, blob, {
          mimeType: blob.type,
          fileName: `scene-${index}.webm`,
          source: 'user_recording',
        }).then((ok) => {
          if (ok) {
            setSavedMeta((p) => ({
              ...p,
              [sceneKey]: { source: 'user_recording', fileName: `scene-${index}.webm` },
            }));
          }
        });
        stream.getTracks().forEach((t) => t.stop());
      };
      rec.start();
      recorderRef.current = rec;
      setRecSeconds(0);
      setRecordingKey(sceneKey);
      timerRef.current = window.setInterval(() => setRecSeconds((s) => s + 1), 1000);
    } catch {
      setRecordError('Microphone access blocked — allow mic permission or upload an .mp3/.wav file.');
    }
  };

  const handleDeleteClip = async (sceneKey: string) => {
    await deleteVoiceClip(sceneKey);
    audioController.registerClip(sceneKey, '');
    setSavedMeta((p) => {
      const copy = { ...p };
      delete copy[sceneKey];
      return copy;
    });
    setPreviewUrls((p) => {
      const copy = { ...p };
      delete copy[sceneKey];
      return copy;
    });
    onAttachAudioUrl(sceneKey, '');
  };

  const handleDownloadClip = async (sceneKey: string, index: number) => {
    const stored = await getVoiceClip(sceneKey);
    const url = stored?.blob ? URL.createObjectURL(stored.blob) : previewUrls[sceneKey] || customAudioMap[sceneKey];
    if (!url) return;
    const ext = stored?.mimeType?.includes('mpeg') ? 'mp3' : stored?.mimeType?.includes('wav') ? 'wav' : 'webm';
    const a = document.createElement('a');
    a.href = url;
    a.download = `scene-${index}.${ext}`;
    a.click();
  };

  const handleExportManifest = () => {
    const manifest = buildAudioManifest(recipe, savedMeta);
    const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${recipe.id}-audio-manifest.json`;
    a.click();
  };

  const statusBadgeClass =
    voiceStatus === 'Speaking'
      ? 'bg-[#264222] text-[#E8F6E3]'
      : voiceStatus === 'Paused'
      ? 'bg-[#F4ECE2] text-[#6B5A4E] border border-[#D8C3AA]'
      : voiceStatus === 'Blocked' || voiceStatus === 'Error'
      ? 'bg-[#FCEAE5] text-[#A43825] border border-[#DFB6A5]'
      : 'bg-[#EBF3E8] text-[#264222] border border-[#C6DFC0]';

  const voiceStyle: VoiceStyle = awsConfig.voiceStyle || 'warm_creator';
  const fmtSec = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  return (
    <AnimatePresence>
      {isOpen && (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2, ease: EASE_EDITORIAL }}
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        className="fixed inset-0 z-50 flex justify-end bg-[#1F1612]/38 backdrop-blur-[2px]"
      >
        <motion.aside
          role="dialog"
          aria-modal="true"
          aria-label="Settings, Voice Studio & AWS"
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={DRAWER_SPRING}
          className="shadow-stage flex h-full w-full max-w-[400px] flex-col border-l border-[#E8E0D6] bg-white text-[#1F1612]"
        >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E8E0D6] px-5 py-4">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold tracking-[0.08em] text-[#8A7E75] uppercase">
              Settings &amp; Audio
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-2">
              <h2 className="truncate text-[16px] font-semibold text-[#1F1612]">
                {recipe.name}
              </h2>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${tierBadgeClass}`}>
                {voiceTierLabel}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings drawer"
            className="rounded-lg p-1.5 text-[#5D5149] transition-colors hover:bg-[#F4ECE2] hover:text-[#1F1612]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* LIVE VOICE DIAGNOSTICS BAR (Always Visible) */}
        <div className="flex flex-col gap-2 border-b border-[#E8E0D6] bg-[#FAF6F0] px-5 py-3 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-md border border-[#E8E0D6] bg-white px-2 py-0.5 font-medium text-[#1F1612]">
              Engine: <strong className="font-semibold text-[#C65D3B]">{voiceEngine}</strong>
            </span>
            <span className={`rounded-md px-2 py-0.5 font-semibold ${statusBadgeClass}`}>
              {voiceStatus}{voiceError ? ` (${voiceError})` : ''}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[#5D5149]" title={activeVoiceName}>
              Voice: <strong className="font-medium text-[#1F1612]">{activeVoiceName}</strong>
            </span>
            <button
              type="button"
              onClick={onTestGreeting}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#264222] px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-[#1D331A]"
            >
              <Volume2 className="h-3 w-3" />
              <span>Test Voice</span>
            </button>
          </div>
        </div>

        {/* Segmented Tabs + Voice Style Toggle */}
        <div className="flex items-center justify-between gap-2 border-b border-[#E8E0D6] px-5 py-2.5">
          <div className="relative inline-flex rounded-lg border border-[#E8E0D6] bg-[#FAF6F0] p-0.5">
            {[
              { id: 'studio', label: 'Voice Studio' },
              { id: 'cloud', label: 'Host & AWS' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as 'studio' | 'cloud')}
                className={`relative z-10 rounded-md px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                  tab === t.id ? 'text-white' : 'text-[#5D5149] hover:text-[#1F1612]'
                }`}
              >
                {tab === t.id && (
                  <motion.span
                    layoutId="voice-modal-tab-pill"
                    transition={SPRING_SNAP}
                    className="absolute inset-0 -z-10 rounded-md bg-[#264222]"
                  />
                )}
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative inline-flex rounded-lg border border-[#E8E0D6] bg-[#FAF6F0] p-0.5 text-[11px] font-medium">
            {([
              { id: 'warm_creator', label: 'Warm' },
              { id: 'crisp_quick', label: 'Crisp' },
            ] as const).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onChangeAwsConfig({ ...awsConfig, voiceStyle: s.id })}
                className={`relative z-10 rounded-md px-2 py-1 transition-colors ${
                  voiceStyle === s.id
                    ? 'text-[#1F1612]'
                    : 'text-[#8A7E75] hover:text-[#1F1612]'
                }`}
              >
                {voiceStyle === s.id && (
                  <motion.span
                    layoutId="voice-style-pill"
                    transition={SPRING_SNAP}
                    className="absolute inset-0 -z-10 rounded-md border border-[#E8E0D6] bg-white"
                  />
                )}
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {tab === 'studio' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#DFB6A5] bg-[#F8EBE4]/70 px-4 py-3">
                <div className="min-w-0 flex-1 text-[12px]">
                  <p className="font-semibold text-[#201612]">
                    Spoken Hindi Normalizer Active (Creator Cadence)
                  </p>
                  <p className="font-hindi mt-0.5 truncate text-[11.5px] text-[#6B5A4E]">
                    &ldquo;{normalizeSpokenScript(activeScriptText, { isHindi: true, voiceStyle }).text}&rdquo;
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={onTestActiveVoice}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#264222] px-3 py-1.5 text-[11.5px] font-semibold text-white hover:bg-[#1C3119]"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>Test Active</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportManifest}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6DDD2] bg-[#FDFBF8] px-3 py-1.5 text-[11.5px] font-semibold text-[#201612] hover:border-[#C65D3B]"
                    title="Export public/audio/ drop-in manifest JSON"
                  >
                    <FileJson className="h-3.5 w-3.5 text-[#C65D3B]" />
                    <span>Manifest</span>
                  </button>
                </div>
              </div>

              {recordError && (
                <p className="rounded-xl bg-[#FCEAE5] px-3 py-2 text-[12px] text-[#A43825]">
                  {recordError}
                </p>
              )}

              <div className="space-y-2.5">
                {scenes.map((sc) => {
                  const isRec = recordingKey === sc.key;
                  const meta = savedMeta[sc.key];
                  const localUrl = previewUrls[sc.key] || customAudioMap[sc.key];
                  const hasReal = Boolean(meta || localUrl);
                  const spoken = normalizeSpokenScript(sc.script, {
                    isHindi: true,
                    voiceStyle,
                    sceneKind: sc.kind,
                  });

                  return (
                    <div
                      key={sc.key}
                      className="rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] p-3.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-[12.5px] font-bold text-[#201612]">{sc.label}</p>
                            <span className="rounded-full bg-[#F4ECE2] px-2 py-0.5 text-[9.5px] font-semibold text-[#6B5A4E]">
                              public/audio/{recipe.id}/scene-{sc.index}.mp3
                            </span>
                            {hasReal && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#264222]/12 px-2 py-0.5 text-[9.5px] font-bold text-[#264222]">
                                <Check className="h-2.5 w-2.5" />
                                Real Recording
                              </span>
                            )}
                          </div>
                          <p className="font-hindi mt-1 text-[11.5px] leading-snug text-[#5F534C]">
                            {spoken.text}
                          </p>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void toggleRecord(sc.key, sc.index)}
                            className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold text-white transition ${
                              isRec ? 'bg-[#A63A28]' : 'bg-[#C65D3B] hover:bg-[#AE4B2C]'
                            }`}
                          >
                            {isRec ? (
                              <>
                                <Square className="h-3 w-3 fill-current" />
                                <span className="tabular-nums">{fmtSec(recSeconds)}</span>
                              </>
                            ) : (
                              <>
                                <Mic className="h-3 w-3" />
                                <span>{hasReal ? 'Re-record' : 'Record'}</span>
                              </>
                            )}
                          </button>

                          <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#E6DDD2] bg-[#FAF6F0] px-2.5 py-1.5 text-[11px] font-semibold text-[#201612] hover:border-[#C65D3B]">
                            <Upload className="h-3 w-3" />
                            <span>Upload</span>
                            <input
                              type="file"
                              accept="audio/mpeg,audio/wav,audio/mp4,audio/m4a,audio/webm,audio/*"
                              className="hidden"
                              onChange={(e) => void handleUploadSceneAudio(sc.key, sc.index, e)}
                            />
                          </label>

                          {hasReal && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleDownloadClip(sc.key, sc.index)}
                                className="rounded-xl border border-[#E6DDD2] p-1.5 text-[#264222] hover:bg-[#F4ECE2]"
                                title="Download clip for public/audio/"
                              >
                                <Download className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteClip(sc.key)}
                                className="rounded-xl border border-[#E6DDD2] p-1.5 text-[#A43825] hover:bg-[#FCEAE5]"
                                title="Remove saved clip"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {localUrl && (
                        <audio controls src={localUrl} className="mt-2 h-8 w-full" />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Tier 2: Cloud Neural TTS Backend Proxy (ZERO secret keys exposed!) */}
              <div className="space-y-2.5 rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] p-4">
                <p className="text-[11px] font-bold tracking-[0.12em] text-[#C65D3B] uppercase">
                  Tier 2 · Cloud Neural TTS Backend Proxy (No Secrets in Frontend)
                </p>
                <div className="grid grid-cols-1 gap-2">
                  <input
                    type="url"
                    value={awsConfig.cloudTtsProxyUrl || ''}
                    onChange={(e) =>
                      onChangeAwsConfig({ ...awsConfig, cloudTtsProxyUrl: e.target.value })
                    }
                    placeholder="https://your-lambda-url/tts (Polly / Sarvam / ElevenLabs)"
                    className="rounded-xl border border-[#D8C3AA] bg-[#FAF6F0] px-3 py-2 text-xs"
                  />
                  <select
                    value={awsConfig.cloudTtsProvider || 'polly_kajal'}
                    onChange={(e) =>
                      onChangeAwsConfig({
                        ...awsConfig,
                        cloudTtsProvider: e.target.value as CloudTtsProvider,
                      })
                    }
                    className="rounded-xl border border-[#D8C3AA] bg-[#FAF6F0] px-2.5 py-2 text-xs"
                  >
                    <option value="polly_kajal">AWS Polly Neural · Kajal (hi-IN)</option>
                    <option value="sarvam">Sarvam AI · Anushka</option>
                    <option value="elevenlabs">ElevenLabs Hindi</option>
                  </select>
                </div>
                <p className="text-[11px] text-[#6B5A4E]">
                  Returns audio bytes/base64 cached automatically in IndexedDB so replays are instant and free.
                </p>
              </div>

              {/* Tier 3: Browser Fallback Voice Picker */}
              <div className="space-y-2 rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] p-4">
                <p className="text-[11px] font-bold tracking-[0.12em] text-[#6B5A4E] uppercase">
                  Tier 3 · Offline Browser Fallback Voice
                </p>
                <select
                  value={awsConfig.preferredBrowserVoiceURI || ''}
                  onChange={(e) =>
                    onChangeAwsConfig({
                      ...awsConfig,
                      preferredBrowserVoiceURI: e.target.value || undefined,
                    })
                  }
                  className="w-full rounded-xl border border-[#D8C3AA] bg-[#FAF6F0] px-3 py-2 text-xs"
                >
                  <option value="">Auto-pick best Indian Hindi woman voice (Swara → Google हिन्दी → Neerja)</option>
                  {availableVoices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </div>

              {/* Host Video & PNG Cutout Hot-Swap */}
              {onUploadHostPose && (
                <div className="space-y-2 rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-bold tracking-[0.12em] text-[#C65D3B] uppercase">
                        Host Stage Media (`public/host/`)
                      </p>
                      <p className="text-[10.5px] text-[#6B5A4E]">
                        Supports transparent `.webm/.mp4` loops and 6 cutout PNG frames.
                      </p>
                    </div>
                    <div className="flex gap-1.5">
                      {onUploadHostVideo && (
                        <label className="cursor-pointer rounded-xl border border-[#C65D3B] bg-[#F8EBE4] px-2.5 py-1.5 text-[10.5px] font-semibold text-[#9E462A]">
                          Video (.webm/.mp4)
                          <input
                            type="file"
                            accept="video/webm,video/mp4"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              const name = file.name.toLowerCase();
                              const slot = name.includes('cook') ? 'cook' : name.includes('idle') ? 'idle' : 'talk';
                              onUploadHostVideo(slot, URL.createObjectURL(file));
                            }}
                          />
                        </label>
                      )}
                      <label className="cursor-pointer rounded-xl bg-[#C65D3B] px-2.5 py-1.5 text-[10.5px] font-semibold text-white">
                        Upload PNGs
                        <input
                          type="file"
                          accept="image/png,image/webp,image/jpeg"
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            for (const file of Array.from(e.target.files || [])) {
                              const n = file.name.toLowerCase();
                              const url = URL.createObjectURL(file);
                              if (n.includes('talk-open') || n.includes('talk_open')) onUploadHostPose('talkOpen', url);
                              else if (n.includes('talk-closed') || n.includes('talk_closed')) onUploadHostPose('talkClosed', url);
                              else if (n.includes('left')) onUploadHostPose('pointLeft', url);
                              else if (n.includes('right')) onUploadHostPose('pointRight', url);
                              else if (n.includes('cook') || n.includes('stir')) onUploadHostPose('cook', url);
                              else onUploadHostPose('idle', url);
                            }
                          }}
                        />
                      </label>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {HOST_POSE_SLOTS.map((slot) => (
                      <label
                        key={slot.key}
                        className={`flex cursor-pointer items-center justify-between rounded-xl border px-2.5 py-1.5 text-[10.5px] ${
                          customHostPoses[slot.key]
                            ? 'border-[#264222] bg-[#E8F6E3]/40'
                            : 'border-[#E6DDD2] bg-[#FAF6F0]'
                        }`}
                      >
                        <span className="truncate font-semibold">{slot.label}</span>
                        <span className="text-[9.5px] font-bold text-[#9E462A]">
                          {customHostPoses[slot.key] ? '✓' : 'Swap'}
                        </span>
                        <input
                          type="file"
                          accept="image/png,image/webp,image/jpeg"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) onUploadHostPose(slot.key, URL.createObjectURL(f));
                          }}
                        />
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {/* AWS Kiro Endpoints */}
              <div className="space-y-2 rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] p-4">
                <div className="flex items-center gap-1.5 text-[12px] font-bold text-[#201612]">
                  <Cloud className="h-4 w-4 text-[#C65D3B]" />
                  <span>AWS Endpoints (Kiro) &amp; Real-Photo Keys</span>
                </div>
                <div className="grid grid-cols-1 gap-2">
                  <input type="url" value={awsConfig.recipeApiUrl} onChange={(e) => onChangeAwsConfig({ ...awsConfig, recipeApiUrl: e.target.value })} placeholder="Lambda Recipe API URL" className="rounded-xl border border-[#D8C3AA] bg-[#FAF6F0] px-3 py-1.5 text-xs" />
                  <input type="url" value={awsConfig.checkPanApiUrl} onChange={(e) => onChangeAwsConfig({ ...awsConfig, checkPanApiUrl: e.target.value })} placeholder="Check My Pan Lambda URL" className="rounded-xl border border-[#D8C3AA] bg-[#FAF6F0] px-3 py-1.5 text-xs" />
                  <input type="url" value={awsConfig.cloudFrontMediaUrl} onChange={(e) => onChangeAwsConfig({ ...awsConfig, cloudFrontMediaUrl: e.target.value })} placeholder="CloudFront Media Vault URL" className="rounded-xl border border-[#D8C3AA] bg-[#FAF6F0] px-3 py-1.5 text-xs" />
                  <input type="url" value={awsConfig.s3AudioBaseUrl} onChange={(e) => onChangeAwsConfig({ ...awsConfig, s3AudioBaseUrl: e.target.value })} placeholder="S3 / CloudFront Audio Base URL" className="rounded-xl border border-[#D8C3AA] bg-[#FAF6F0] px-3 py-1.5 text-xs" />
                  <input type="password" value={awsConfig.pexelsApiKey} onChange={(e) => onChangeAwsConfig({ ...awsConfig, pexelsApiKey: e.target.value })} placeholder="Optional Pexels Key" className="rounded-xl border border-[#D8C3AA] bg-[#FAF6F0] px-3 py-1.5 text-xs" />
                  <input type="password" value={awsConfig.unsplashAccessKey} onChange={(e) => onChangeAwsConfig({ ...awsConfig, unsplashAccessKey: e.target.value })} placeholder="Optional Unsplash Key" className="rounded-xl border border-[#D8C3AA] bg-[#FAF6F0] px-3 py-1.5 text-xs" />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-[#E8E0D6] bg-[#FAF6F0] px-5 py-3">
          {onToggleSyncMonitor ? (
            <label className="inline-flex cursor-pointer items-center gap-2 text-[12px] font-medium text-[#1F1612]">
              <input
                type="checkbox"
                checked={showSyncMonitor}
                onChange={onToggleSyncMonitor}
                className="h-3.5 w-3.5 accent-[#264222]"
              />
              <span>Live Sync Monitor</span>
            </label>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#264222] px-4 py-1.5 text-[12.5px] font-medium text-white transition-colors hover:bg-[#1D331A]"
          >
            Done
          </button>
        </div>
        </motion.aside>
      </motion.div>
      )}
    </AnimatePresence>
  );
};
