import React, { useRef, useState } from 'react';
import { Cloud, Mic, Square, Upload, Volume2, X, Check } from 'lucide-react';
import { AwsConfigState, CookingStep, DishRecipe } from '../../types/cooking';

interface AudioAssetsModalProps {
  isOpen: boolean;
  onClose: () => void;
  recipe: DishRecipe;
  activeSceneKey: string;
  activeScriptText: string;
  activeVoiceName: string;
  availableVoices: SpeechSynthesisVoice[];
  awsConfig: AwsConfigState;
  onChangeAwsConfig: (next: AwsConfigState) => void;
  onAttachAudioUrl: (sceneKey: string, url: string) => void;
  onTestActiveVoice: () => void;
  customAudioMap: Record<string, string>;
  customHostPoses?: Record<string, string>;
  onUploadHostPose?: (poseKey: string, url: string) => void;
  onUploadHostVideo?: (slot: string, url: string) => void;
  showSyncMonitor?: boolean;
  onToggleSyncMonitor?: () => void;
}

const HOST_POSE_SLOTS = [
  { key: 'idle', label: 'Idle (Smile)', file: 'host-idle.png' },
  { key: 'talkOpen', label: 'Talk Open', file: 'host-talk-open.png' },
  { key: 'talkClosed', label: 'Talk Closed', file: 'host-talk-closed.png' },
  { key: 'pointLeft', label: 'Point Left', file: 'host-point-left.png' },
  { key: 'pointRight', label: 'Point Right', file: 'host-point-right.png' },
  { key: 'cook', label: 'Cook / Ladle', file: 'host-cook.png' },
];

export const AudioAssetsModal: React.FC<AudioAssetsModalProps> = ({
  isOpen,
  onClose,
  recipe,
  activeSceneKey,
  activeScriptText,
  activeVoiceName,
  availableVoices,
  awsConfig,
  onChangeAwsConfig,
  onAttachAudioUrl,
  onTestActiveVoice,
  customAudioMap,
  customHostPoses = {},
  onUploadHostPose,
  onUploadHostVideo,
  showSyncMonitor = false,
  onToggleSyncMonitor,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [recordError, setRecordError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  if (!isOpen) return null;

  const scenes: { key: string; label: string; assetKey: string }[] = [
    {
      key: `${recipe.id}:intro`,
      label: 'Scene 1 · Intro, Ingredients & Alternatives',
      assetKey: recipe.introVoice.audioAssetKey,
    },
    ...recipe.steps.map((s: CookingStep) => ({
      key: `${recipe.id}:${s.id}`,
      label: `Scene 2 · Step ${s.stepNumber}: ${s.title}`,
      assetKey: s.voice.audioAssetKey,
    })),
  ];

  const handleUploadFile = (sceneKey: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    onAttachAudioUrl(sceneKey, URL.createObjectURL(file));
  };

  const toggleRecord = async (sceneKey: string) => {
    setRecordError(null);
    if (isRecording && recorderRef.current) {
      recorderRef.current.stop();
      setIsRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        onAttachAudioUrl(sceneKey, URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };
      recorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setRecordError('Microphone unavailable—please upload an MP3/WAV recording instead.');
    }
  };

  const hindiVoices = availableVoices.filter(
    (v) => v.lang.toLowerCase().startsWith('hi') || v.lang.toLowerCase() === 'en-in'
  );
  const voiceOptions = hindiVoices.length > 0 ? hindiVoices : availableVoices;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B211B]/45 p-4 backdrop-blur-xs">
      <div className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#DFCBB3] bg-[#FFFDF8] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#EFE3D2] pb-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F5E4D3] text-[#B8593B]">
              <Mic className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-editorial text-lg font-bold text-[#2B211B]">
                Human Hindi Audio & AWS Endpoints
              </h2>
              <p className="text-xs text-[#725A48]">
                Active: <span className="font-semibold text-[#2B211B]">{activeVoiceName}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-[#7D6654] hover:bg-[#F3E9DA]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Audio Mode Selection */}
        <div className="mt-4 space-y-3 rounded-2xl border border-[#DFCBB3] bg-[#FAF4EA] p-4">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-bold uppercase tracking-wider text-[#9A5339]">
              Audio Mode
            </label>
            <button
              type="button"
              onClick={onTestActiveVoice}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B211B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#41322A]"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>Preview Audio</span>
            </button>
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            {[
              {
                id: 'human_s3_only',
                title: 'Human Recordings / S3',
                sub: 'Auto-uses Hindi woman voice until S3 URL is set',
              },
              { id: 'sarvam_bulbul', title: 'Sarvam AI (Anushka)', sub: 'Natural Indian Hindi API' },
              {
                id: 'auto_hindi_woman',
                title: 'Browser Hindi Voice',
                sub: 'Swara / Google हिन्दी / en-IN',
              },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() =>
                  onChangeAwsConfig({ ...awsConfig, voiceMode: m.id as AwsConfigState['voiceMode'] })
                }
                className={`rounded-xl border p-2.5 text-left transition ${
                  awsConfig.voiceMode === m.id
                    ? 'border-[#C46D4E] bg-[#FFFDF8]'
                    : 'border-[#E6D6C2] bg-white/60 hover:border-[#D4BFA6]'
                }`}
              >
                <p className="text-xs font-bold text-[#2B211B]">{m.title}</p>
                <p className="text-[10px] text-[#7A6250]">{m.sub}</p>
              </button>
            ))}
          </div>

          {awsConfig.voiceMode === 'auto_hindi_woman' && voiceOptions.length > 0 && (
            <select
              value={awsConfig.preferredBrowserVoiceURI || ''}
              onChange={(e) =>
                onChangeAwsConfig({
                  ...awsConfig,
                  preferredBrowserVoiceURI: e.target.value || undefined,
                })
              }
              className="w-full rounded-xl border border-[#D8C3AA] bg-white px-2.5 py-2 text-xs"
            >
              <option value="">Auto-pick best Indian Hindi woman voice</option>
              {voiceOptions.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          )}

          {awsConfig.voiceMode === 'sarvam_bulbul' && (
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                type="password"
                value={awsConfig.sarvamApiKey || ''}
                onChange={(e) => onChangeAwsConfig({ ...awsConfig, sarvamApiKey: e.target.value })}
                placeholder="Sarvam API Key (sk_...)"
                className="rounded-xl border border-[#D8C3AA] bg-white px-3 py-2 text-xs"
              />
              <select
                value={awsConfig.sarvamSpeaker || 'anushka'}
                onChange={(e) =>
                  onChangeAwsConfig({
                    ...awsConfig,
                    sarvamSpeaker: e.target.value as AwsConfigState['sarvamSpeaker'],
                  })
                }
                className="rounded-xl border border-[#D8C3AA] bg-white px-3 py-2 text-xs"
              >
                <option value="anushka">Anushka</option>
                <option value="manisha">Manisha</option>
                <option value="vidya">Vidya</option>
              </select>
            </div>
          )}
        </div>

        {/* Active Script Recorder */}
        <div className="mt-4 rounded-2xl border border-[#DFCBB3] bg-[#FAF4EA] p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#9A5339]">
            Record or Upload Authentic Human Hindi Voiceover
          </p>
          <p className="font-hindi mt-1.5 text-sm leading-relaxed text-[#2B211B]">
            &ldquo;{activeScriptText}&rdquo;
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void toggleRecord(activeSceneKey)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white ${
                isRecording ? 'bg-[#A63A28]' : 'bg-[#C46D4E] hover:bg-[#AE5D40]'
              }`}
            >
              {isRecording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              <span>{isRecording ? 'Stop Recording' : 'Record Now'}</span>
            </button>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#D4BFA6] bg-white px-3.5 py-2 text-xs font-semibold text-[#4E3A2C] hover:bg-[#F3E9DA]">
              <Upload className="h-3.5 w-3.5" />
              <span>Upload MP3 / WAV</span>
              <input
                type="file"
                accept="audio/*"
                onChange={(e) => handleUploadFile(activeSceneKey, e)}
                className="hidden"
              />
            </label>
          </div>
          {recordError && <p className="mt-2 text-xs text-[#A63A28]">{recordError}</p>}
        </div>

        {/* Per-Scene S3 Keys */}
        <div className="mt-4 space-y-1.5">
          {scenes.map((sc) => (
            <div
              key={sc.key}
              className="flex items-center justify-between gap-2 rounded-xl border border-[#ECE0CF] bg-white px-3 py-2"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#2B211B]">{sc.label}</p>
                <p className="truncate text-[10px] text-[#7D6553]">
                  S3 Key: <code>{sc.assetKey}</code>
                </p>
              </div>
              <div className="flex items-center gap-2">
                {customAudioMap[sc.key] && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#E3EDE0] px-2 py-0.5 text-[10px] font-bold text-[#3C5F35]">
                    <Check className="h-3 w-3" /> Attached
                  </span>
                )}
                <label className="cursor-pointer rounded-lg border border-[#DFCBB3] bg-[#FAF4EA] px-2 py-1 text-[10.5px] font-semibold text-[#4E3A2C]">
                  Upload
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={(e) => handleUploadFile(sc.key, e)}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          ))}
        </div>

        {/* Quick Live Test Upload: Host Character Pose PNGs */}
        {onUploadHostPose && (
          <div className="mt-4 space-y-2 rounded-2xl border border-[#DFCBB3] bg-[#FAF4EA] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#9A5339]">
                  Upload Host Poses (Live Browser Preview)
                </p>
                <p className="text-[10.5px] text-[#6B5443]">
                  Pre-loaded from <code>public/host/*.png</code>. Drop transparent PNGs below to hot-swap any frame live.
                </p>
              </div>
              <label className="cursor-pointer rounded-xl bg-[#C8552E] px-3 py-1.5 text-[10.5px] font-semibold text-white hover:bg-[#AE4725]">
                Upload Multiple PNGs
                <input
                  type="file"
                  accept="image/png,image/webp,image/jpeg"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    const files = Array.from(e.target.files || []);
                    for (const file of files) {
                      const name = file.name.toLowerCase();
                      const url = URL.createObjectURL(file);
                      if (name.includes('talk-open') || name.includes('talk_open')) onUploadHostPose('talkOpen', url);
                      else if (name.includes('talk-closed') || name.includes('talk_closed')) onUploadHostPose('talkClosed', url);
                      else if (name.includes('point-left') || name.includes('point_left') || name.includes('left')) onUploadHostPose('pointLeft', url);
                      else if (name.includes('point-right') || name.includes('point_right') || name.includes('right')) onUploadHostPose('pointRight', url);
                      else if (name.includes('cook') || name.includes('stir')) onUploadHostPose('cook', url);
                      else onUploadHostPose('idle', url);
                    }
                  }}
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {HOST_POSE_SLOTS.map((slot) => (
                <label
                  key={slot.key}
                  className={`flex cursor-pointer items-center justify-between rounded-xl border px-2.5 py-1.5 text-[10.5px] transition ${
                    customHostPoses[slot.key]
                      ? 'border-[#C8552E] bg-[#FFFDF8]'
                      : 'border-[#E6D6C2] bg-white/80 hover:border-[#C8552E]'
                  }`}
                >
                  <span className="truncate font-semibold text-[#2B211B]">{slot.label}</span>
                  <span className="ml-1 shrink-0 text-[9.5px] font-bold text-[#9A5339]">
                    {customHostPoses[slot.key] ? 'Custom ✓' : 'Swap'}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/webp,image/jpeg"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) onUploadHostPose(slot.key, URL.createObjectURL(file));
                    }}
                  />
                </label>
              ))}
            </div>
          </div>
        )}

        {/* AWS Service Endpoints for Kiro */}
        <div className="mt-4 space-y-2 rounded-2xl border border-[#DFCBB3] bg-[#FAF4EA] p-4">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#2B211B]">
            <Cloud className="h-4 w-4 text-[#C46D4E]" />
            <span>AWS Endpoints (Kiro Integration) & Real-Photo API Keys</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              type="url"
              value={awsConfig.recipeApiUrl}
              onChange={(e) => onChangeAwsConfig({ ...awsConfig, recipeApiUrl: e.target.value })}
              placeholder="Lambda Recipe API URL"
              className="rounded-xl border border-[#D8C3AA] bg-white px-3 py-1.5 text-xs"
            />
            <input
              type="url"
              value={awsConfig.checkPanApiUrl}
              onChange={(e) => onChangeAwsConfig({ ...awsConfig, checkPanApiUrl: e.target.value })}
              placeholder="Check My Pan Lambda URL"
              className="rounded-xl border border-[#D8C3AA] bg-white px-3 py-1.5 text-xs"
            />
            <input
              type="url"
              value={awsConfig.cloudFrontMediaUrl}
              onChange={(e) =>
                onChangeAwsConfig({ ...awsConfig, cloudFrontMediaUrl: e.target.value })
              }
              placeholder="CloudFront Real Photo Vault URL"
              className="rounded-xl border border-[#D8C3AA] bg-white px-3 py-1.5 text-xs"
            />
            <input
              type="url"
              value={awsConfig.s3AudioBaseUrl}
              onChange={(e) => onChangeAwsConfig({ ...awsConfig, s3AudioBaseUrl: e.target.value })}
              placeholder="S3 / CloudFront Audio Base URL"
              className="rounded-xl border border-[#D8C3AA] bg-white px-3 py-1.5 text-xs"
            />
            <input
              type="password"
              value={awsConfig.pexelsApiKey}
              onChange={(e) => onChangeAwsConfig({ ...awsConfig, pexelsApiKey: e.target.value })}
              placeholder="Optional Pexels API Key"
              className="rounded-xl border border-[#D8C3AA] bg-white px-3 py-1.5 text-xs"
            />
            <input
              type="password"
              value={awsConfig.unsplashAccessKey}
              onChange={(e) =>
                onChangeAwsConfig({ ...awsConfig, unsplashAccessKey: e.target.value })
              }
              placeholder="Optional Unsplash Access Key"
              className="rounded-xl border border-[#D8C3AA] bg-white px-3 py-1.5 text-xs"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          {onToggleSyncMonitor ? (
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#DFCBB3] bg-[#FAF4EA] px-3 py-1.5 text-xs font-semibold text-[#2B211B]">
              <input
                type="checkbox"
                checked={showSyncMonitor}
                onChange={onToggleSyncMonitor}
                className="h-3.5 w-3.5 accent-[#264222]"
              />
              <span>Show Live Sync Monitor (clock, host state, RMS)</span>
            </label>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            {onUploadHostVideo && (
              <label className="cursor-pointer rounded-xl border border-[#C65D3B] bg-[#F8EBE4] px-3 py-2 text-xs font-semibold text-[#9E462A] hover:bg-[#F2DDD1]">
                Upload Host Video (.webm/.mp4)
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
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-[#2B211B] px-5 py-2 text-xs font-semibold text-white hover:bg-[#41322A]"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
