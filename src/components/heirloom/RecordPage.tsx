import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Lightbulb,
  Mic,
  Square,
  UploadCloud,
  Video,
} from 'lucide-react';
import { AppRoute } from '../../types/heirloom';

interface RecordPageProps {
  initialTab?: 'audio' | 'video';
  onNavigate: (next: AppRoute) => void;
  onFinishCapture: (meta: { titleHint: string; language: string; sourceFile?: string }) => void;
}

const OTHER_LANGUAGES = ['Punjabi', 'Marathi', 'Gujarati', 'Bengali', 'Tamil', 'Telugu', 'Kannada'];

export const RecordPage: React.FC<RecordPageProps> = ({
  initialTab = 'audio',
  onNavigate,
  onFinishCapture,
}) => {
  const [uploadTab, setUploadTab] = useState<'audio' | 'video'>(initialTab);
  const [language, setLanguage] = useState<string>('Hindi');
  const [showMoreLangs, setShowMoreLangs] = useState(false);

  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [isRecordingVideo, setIsRecordingVideo] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [dragActive, setDragActive] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const stopTimer = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const triggerAiTransform = (titleHint: string, sourceFile?: string) => {
    setIsProcessing(true);
    setStatusNotice(`Transcribing ${language} commentary & extracting sensory cooking cues...`);
    window.setTimeout(() => {
      setIsProcessing(false);
      onFinishCapture({ titleHint, language, sourceFile });
    }, 1100);
  };

  const toggleRecording = async (kind: 'audio' | 'video') => {
    setStatusNotice(null);
    const active = kind === 'audio' ? isRecordingAudio : isRecordingVideo;

    if (active) {
      stopTimer();
      recorderRef.current?.stop();
      streamRef.current?.getTracks().forEach((t) => t.stop());
      setIsRecordingAudio(false);
      setIsRecordingVideo(false);
      triggerAiTransform("Grandma's Special Gajar Ka Halwa", `${kind}-recording-${recordSeconds}s`);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: kind === 'video',
      });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.start();
      setRecordSeconds(0);
      if (kind === 'audio') setIsRecordingAudio(true);
      else setIsRecordingVideo(true);
      timerRef.current = window.setInterval(() => setRecordSeconds((s) => s + 1), 1000);
    } catch {
      // Graceful demo flow if microphone/camera permission is unavailable on desktop
      setStatusNotice(
        `No ${kind === 'audio' ? 'microphone' : 'camera'} detected — running our sample family recording demo instead.`
      );
      triggerAiTransform("Grandma's Special Gajar Ka Halwa", `sample-${kind}.mp4`);
    }
  };

  const handleFilePick = (file: File | null) => {
    if (!file) return;
    const base = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    triggerAiTransform(base || "Grandma's Special Gajar Ka Halwa", file.name);
  };

  const fmtTime = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  return (
    <div>
      {/* Warm Linen Header Band */}
      <section className="border-b border-[#E6DDD2] bg-[#F4ECE2]/75 px-5 py-12 text-center sm:px-8">
        <p className="text-[11px] font-bold tracking-[0.14em] text-[#C65D3B] uppercase">
          PRESERVE A FAMILY MEMORY
        </p>
        <h1 className="font-editorial mt-2.5 text-[36px] font-semibold tracking-[-0.02em] text-[#201612] sm:text-[44px]">
          Let&apos;s Capture That Special Recipe.
        </h1>
        <p className="mx-auto mt-2.5 max-w-[560px] text-[15px] leading-relaxed text-[#5F534C]">
          Record your loved one&apos;s cooking and let us turn their kitchen wisdom into a recipe
          worth preserving.
        </p>
      </section>

      <div className="mx-auto max-w-[920px] px-5 py-9 sm:px-8">
        <button
          type="button"
          onClick={() => onNavigate({ view: 'dashboard' })}
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#C65D3B] hover:text-[#9E462A]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Dashboard</span>
        </button>

        {/* 2 Big Capture Cards */}
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <div className="flex flex-col items-center rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] px-7 py-9 text-center shadow-heirloom">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#F8EBE4] text-[#C65D3B]">
              <Mic className="h-7 w-7" />
            </span>
            <h2 className="font-editorial mt-5 text-[24px] font-semibold text-[#201612]">
              Record Audio
            </h2>
            <p className="mt-2 max-w-[290px] text-[13.5px] leading-relaxed text-[#5F534C]">
              Capture your grandmother&apos;s cooking instructions in her own voice.
            </p>
            <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#F4ECE2] px-3 py-1 text-[11.5px] font-medium text-[#5F534C]">
              <Check className="h-3.5 w-3.5 text-[#264222]" />
              <span>Best for casual, storytelling sessions</span>
            </span>
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => void toggleRecording('audio')}
              className={`mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-[13.5px] font-semibold text-white transition ${
                isRecordingAudio
                  ? 'bg-[#C65D3B] hover:bg-[#AE4B2C]'
                  : 'bg-[#264222] hover:bg-[#1C3119]'
              }`}
            >
              {isRecordingAudio ? (
                <>
                  <Square className="h-4 w-4 fill-current" />
                  <span>Stop Audio ({fmtTime(recordSeconds)})</span>
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" />
                  <span>Start Audio Recording</span>
                </>
              )}
            </button>
          </div>

          <div className="flex flex-col items-center rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] px-7 py-9 text-center shadow-heirloom">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#F8EBE4] text-[#C65D3B]">
              <Video className="h-7 w-7" />
            </span>
            <h2 className="font-editorial mt-5 text-[24px] font-semibold text-[#201612]">
              Record Video
            </h2>
            <p className="mt-2 max-w-[290px] text-[13.5px] leading-relaxed text-[#5F534C]">
              Capture cooking techniques, gestures, and visual details up close.
            </p>
            <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#F4ECE2] px-3 py-1 text-[11.5px] font-medium text-[#5F534C]">
              <Check className="h-3.5 w-3.5 text-[#264222]" />
              <span>Best for capturing visual techniques &amp; cues</span>
            </span>
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => void toggleRecording('video')}
              className={`mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-[13.5px] font-semibold text-white transition ${
                isRecordingVideo
                  ? 'bg-[#C65D3B] hover:bg-[#AE4B2C]'
                  : 'bg-[#264222] hover:bg-[#1C3119]'
              }`}
            >
              {isRecordingVideo ? (
                <>
                  <Square className="h-4 w-4 fill-current" />
                  <span>Stop Video ({fmtTime(recordSeconds)})</span>
                </>
              ) : (
                <>
                  <Video className="h-4 w-4" />
                  <span>Start Video Recording</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Already Have a Recording? Dropzone */}
        <section className="mt-12">
          <h2 className="font-editorial text-[26px] font-semibold text-[#201612]">
            Already Have a Recording?
          </h2>
          <p className="mt-1 text-[14px] text-[#5F534C]">
            Select or drag your audio or video file here to let our AI transcribe and structure it.
          </p>

          <div className="mt-4 inline-flex rounded-xl border border-[#E6DDD2] bg-[#F4ECE2] p-1">
            <button
              type="button"
              onClick={() => setUploadTab('audio')}
              className={`rounded-lg px-4 py-1.5 text-[12.5px] font-semibold transition ${
                uploadTab === 'audio' ? 'bg-[#FDFBF8] text-[#201612] shadow-xs' : 'text-[#5F534C]'
              }`}
            >
              Upload Audio
            </button>
            <button
              type="button"
              onClick={() => setUploadTab('video')}
              className={`rounded-lg px-4 py-1.5 text-[12.5px] font-semibold transition ${
                uploadTab === 'video' ? 'bg-[#FDFBF8] text-[#201612] shadow-xs' : 'text-[#5F534C]'
              }`}
            >
              Upload Video
            </button>
          </div>

          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              handleFilePick(e.dataTransfer.files?.[0] || null);
            }}
            className={`mt-4 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition ${
              dragActive
                ? 'border-[#C65D3B] bg-[#F8EBE4]/60'
                : 'border-[#D9CFC2] bg-[#FDFBF8] hover:border-[#C65D3B]'
            }`}
          >
            <UploadCloud className="h-9 w-9 text-[#8E7D71]" />
            <p className="mt-3 text-[14.5px] text-[#201612]">
              Drag and drop your file here, or{' '}
              <span className="font-semibold text-[#264222] underline underline-offset-2">
                browse files
              </span>
            </p>
            <p className="mt-1 text-[12px] text-[#7A6B60]">
              Supported formats: {uploadTab === 'audio' ? 'MP3, WAV, M4A' : 'MP4, MOV, WebM'} (Max
              500MB)
            </p>
            <input
              type="file"
              accept={uploadTab === 'audio' ? 'audio/*' : 'video/*'}
              className="hidden"
              onChange={(e) => handleFilePick(e.target.files?.[0] || null)}
            />
          </label>

          {statusNotice && (
            <div className="mt-4 rounded-xl border border-[#DFB6A5] bg-[#F8EBE4] px-4 py-3 text-[13px] font-medium text-[#7C341D]">
              {statusNotice}
            </div>
          )}
        </section>

        {/* Choose Your Language */}
        <section className="mt-12">
          <h2 className="font-editorial text-[26px] font-semibold text-[#201612]">
            Choose Your Language
          </h2>
          <p className="mt-1 text-[14px] text-[#5F534C]">
            Select the primary language spoken in the recording for accurate AI transcription.
          </p>

          <div className="relative mt-4 flex flex-wrap items-center gap-2.5">
            {['Hindi', 'English', 'Hinglish'].map((lang) => {
              const active = language === lang;
              return (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setLanguage(lang)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-[13px] font-semibold transition ${
                    active
                      ? 'border-[#C65D3B] bg-[#F8EBE4] text-[#9E462A]'
                      : 'border-[#E6DDD2] bg-[#FDFBF8] text-[#5F534C] hover:border-[#C65D3B]'
                  }`}
                >
                  {active && <Check className="h-3.5 w-3.5" />}
                  <span>{lang}</span>
                </button>
              );
            })}

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowMoreLangs((s) => !s)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-[13px] font-semibold transition ${
                  OTHER_LANGUAGES.includes(language)
                    ? 'border-[#C65D3B] bg-[#F8EBE4] text-[#9E462A]'
                    : 'border-[#E6DDD2] bg-[#FDFBF8] text-[#5F534C] hover:border-[#C65D3B]'
                }`}
              >
                <span>
                  {OTHER_LANGUAGES.includes(language) ? language : 'Other Indian Languages'}
                </span>
                <ChevronDown className="h-3.5 w-3.5" />
              </button>

              {showMoreLangs && (
                <div className="absolute left-0 top-11 z-20 w-44 rounded-xl border border-[#E6DDD2] bg-[#FDFBF8] py-1.5 shadow-heirloom-hover">
                  {OTHER_LANGUAGES.map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => {
                        setLanguage(lang);
                        setShowMoreLangs(false);
                      }}
                      className="block w-full px-4 py-1.5 text-left text-[13px] text-[#201612] hover:bg-[#F8EBE4]"
                    >
                      {lang}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Recording Tips */}
        <section className="mt-10 overflow-hidden rounded-2xl border border-[#DFB6A5] bg-[#F8EBE4]/65 shadow-heirloom">
          <div className="h-1 bg-[#C65D3B]" />
          <div className="p-6">
            <h3 className="font-editorial flex items-center gap-2 text-[20px] font-semibold text-[#201612]">
              <Lightbulb className="h-5 w-5 text-[#C65D3B]" />
              <span>Recording Tips for Best Results</span>
            </h3>
            <ul className="mt-4 space-y-3.5 text-[13.5px]">
              {[
                {
                  lead: 'Keep the microphone close.',
                  sub: "Ensure your loved one's voice is clear and background kitchen noises are minimized.",
                },
                {
                  lead: 'Capture important cooking steps.',
                  sub: 'Ask them to mention key visual cues like "when it changes color" or "until aromatic".',
                },
                {
                  lead: 'Record natural conversations.',
                  sub: "Don't worry about script or structure—let them talk freely about how they learned it.",
                },
                {
                  lead: 'Show important ingredient textures and cooking changes in video.',
                  sub: 'Capture hand gestures, consistency checks, and visual milestones.',
                },
              ].map((tip) => (
                <li key={tip.lead} className="flex items-start gap-2.5">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#201612]" />
                  <div>
                    <p className="font-semibold text-[#201612]">{tip.lead}</p>
                    <p className="text-[#5F534C]">{tip.sub}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
};
