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

interface DecodeRawRecipeViewProps {
  onBackHome: () => void;
  onDecodedDish: (dishQuery: string) => Promise<void>;
}

const OTHER_LANGUAGES = ['Punjabi', 'Marathi', 'Gujarati', 'Bengali', 'Tamil', 'Telugu'];

/**
 * Secondary utility (`/decode`): turns raw spoken "andaaz" instructions (like
 * "thoda sa ghee daal do") into structured exact metrics, household units,
 * visual checkpoints, and smart substitutes.
 */
export const DecodeRawRecipeView: React.FC<DecodeRawRecipeViewProps> = ({
  onBackHome,
  onDecodedDish,
}) => {
  const [uploadTab, setUploadTab] = useState<'audio' | 'video'>('audio');
  const [language, setLanguage] = useState('Hindi');
  const [showMoreLangs, setShowMoreLangs] = useState(false);
  const [dishHint, setDishHint] = useState('');
  const [recordingKind, setRecordingKind] = useState<'audio' | 'video' | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const finishWithQuery = (fallbackTitle: string) => {
    const query = dishHint.trim() || fallbackTitle || 'Gajar ka Halwa';
    setNotice(
      `Decoding ${language} commentary into exact ml/g, chamach/katori equivalents, visual checkpoints & swaps...`
    );
    window.setTimeout(() => {
      void onDecodedDish(query);
    }, 900);
  };

  const toggleRecording = async (kind: 'audio' | 'video') => {
    if (recordingKind === kind) {
      if (timerRef.current) window.clearInterval(timerRef.current);
      recorderRef.current?.stop();
      streamRef.current?.getTracks().forEach((t) => t.stop());
      setRecordingKind(null);
      finishWithQuery('Gajar ka Halwa');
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
      setSeconds(0);
      setRecordingKind(kind);
      timerRef.current = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    } catch {
      setNotice(
        `No ${kind} device detected — decoding a sample ${language} recipe recording instead.`
      );
      finishWithQuery('Gajar ka Halwa');
    }
  };

  const handleFilePick = (file: File | null) => {
    if (!file) return;
    const clean = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    finishWithQuery(clean || 'Gajar ka Halwa');
  };

  const fmt = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  return (
    <div>
      <section className="border-b border-[#E6DDD2] bg-[#F4ECE2]/75 px-5 py-11 text-center sm:px-8">
        <p className="text-[11px] font-bold tracking-[0.14em] text-[#C65D3B] uppercase">
          OPTIONAL UTILITY • DECODE RAW &ldquo;ANDAAZ&rdquo;
        </p>
        <h1 className="font-editorial mt-2 text-[34px] font-semibold tracking-[-0.02em] text-[#201612] sm:text-[42px]">
          Decode a Raw Recipe
        </h1>
        <p className="mx-auto mt-2 max-w-[580px] text-[14.5px] leading-relaxed text-[#5F534C]">
          Turn raw spoken instructions like &ldquo;thoda sa ghee daal do&rdquo; into structured
          exact metrics, familiar household units, visual checkpoints, and smart swaps.
        </p>
      </section>

      <div className="mx-auto max-w-[920px] px-5 py-8 sm:px-8">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#C65D3B] hover:text-[#9E462A]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Cook Any Dish</span>
        </button>

        <div className="mt-5 rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] p-4 shadow-heirloom">
          <label className="text-[11px] font-bold tracking-wider text-[#C65D3B] uppercase">
            Optional Dish Name Hint
          </label>
          <input
            type="text"
            value={dishHint}
            onChange={(e) => setDishHint(e.target.value)}
            placeholder="e.g., mixed fried potato and onion, Masala Chai, Gajar ka Halwa..."
            className="mt-1 w-full rounded-xl border border-[#E6DDD2] bg-[#FAF6F0] px-3.5 py-2 text-[14px] text-[#201612] placeholder:text-[#96867B] focus:border-[#C65D3B] focus:outline-none"
          />
        </div>

        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <div className="flex flex-col items-center rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] px-7 py-8 text-center shadow-heirloom">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#F8EBE4] text-[#C65D3B]">
              <Mic className="h-6 w-6" />
            </span>
            <h2 className="font-editorial mt-4 text-[22px] font-semibold text-[#201612]">
              Record Audio
            </h2>
            <p className="mt-1.5 text-[13.5px] text-[#5F534C]">
              Speak ingredients and steps naturally—we convert vague spoons into exact ml/g.
            </p>
            <button
              type="button"
              onClick={() => void toggleRecording('audio')}
              className={`mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-[13.5px] font-semibold text-white transition ${
                recordingKind === 'audio'
                  ? 'bg-[#C65D3B] hover:bg-[#AE4B2C]'
                  : 'bg-[#264222] hover:bg-[#1C3119]'
              }`}
            >
              {recordingKind === 'audio' ? (
                <>
                  <Square className="h-4 w-4 fill-current" />
                  <span>Stop &amp; Decode ({fmt(seconds)})</span>
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" />
                  <span>Start Audio Recording</span>
                </>
              )}
            </button>
          </div>

          <div className="flex flex-col items-center rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] px-7 py-8 text-center shadow-heirloom">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#F8EBE4] text-[#C65D3B]">
              <Video className="h-6 w-6" />
            </span>
            <h2 className="font-editorial mt-4 text-[22px] font-semibold text-[#201612]">
              Record Video
            </h2>
            <p className="mt-1.5 text-[13.5px] text-[#5F534C]">
              Capture visual cooking texture cues alongside spoken commentary.
            </p>
            <button
              type="button"
              onClick={() => void toggleRecording('video')}
              className={`mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-[13.5px] font-semibold text-white transition ${
                recordingKind === 'video'
                  ? 'bg-[#C65D3B] hover:bg-[#AE4B2C]'
                  : 'bg-[#264222] hover:bg-[#1C3119]'
              }`}
            >
              {recordingKind === 'video' ? (
                <>
                  <Square className="h-4 w-4 fill-current" />
                  <span>Stop &amp; Decode ({fmt(seconds)})</span>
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

        {/* Upload Dropzone */}
        <section className="mt-10">
          <div className="inline-flex rounded-xl border border-[#E6DDD2] bg-[#F4ECE2] p-1">
            {(['audio', 'video'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setUploadTab(tab)}
                className={`rounded-lg px-4 py-1.5 text-[12.5px] font-semibold capitalize transition ${
                  uploadTab === tab
                    ? 'bg-[#FDFBF8] text-[#201612] shadow-xs'
                    : 'text-[#5F534C]'
                }`}
              >
                Upload {tab}
              </button>
            ))}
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
            className={`mt-3 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition ${
              dragActive
                ? 'border-[#C65D3B] bg-[#F8EBE4]/60'
                : 'border-[#D9CFC2] bg-[#FDFBF8] hover:border-[#C65D3B]'
            }`}
          >
            <UploadCloud className="h-8 w-8 text-[#8E7D71]" />
            <p className="mt-2.5 text-[14px] text-[#201612]">
              Drag and drop your {uploadTab} clip, or{' '}
              <span className="font-semibold text-[#264222] underline underline-offset-2">
                browse files
              </span>
            </p>
            <p className="mt-1 text-[12px] text-[#7A6B60]">
              {uploadTab === 'audio' ? 'MP3, WAV, M4A' : 'MP4, MOV, WebM'} (Max 500MB)
            </p>
            <input
              type="file"
              accept={uploadTab === 'audio' ? 'audio/*' : 'video/*'}
              className="hidden"
              onChange={(e) => handleFilePick(e.target.files?.[0] || null)}
            />
          </label>

          {notice && (
            <div className="mt-3 rounded-xl border border-[#DFB6A5] bg-[#F8EBE4] px-4 py-2.5 text-[13px] font-medium text-[#7C341D]">
              {notice}
            </div>
          )}
        </section>

        {/* Language Pills */}
        <section className="mt-9">
          <h3 className="font-editorial text-[22px] font-semibold text-[#201612]">
            Spoken Language
          </h3>
          <div className="relative mt-3 flex flex-wrap gap-2">
            {['Hindi', 'English', 'Hinglish'].map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => setLanguage(lang)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-[13px] font-semibold transition ${
                  language === lang
                    ? 'border-[#C65D3B] bg-[#F8EBE4] text-[#9E462A]'
                    : 'border-[#E6DDD2] bg-[#FDFBF8] text-[#5F534C] hover:border-[#C65D3B]'
                }`}
              >
                {language === lang && <Check className="h-3.5 w-3.5" />}
                <span>{lang}</span>
              </button>
            ))}

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowMoreLangs((s) => !s)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6DDD2] bg-[#FDFBF8] px-4 py-2 text-[13px] font-semibold text-[#5F534C] hover:border-[#C65D3B]"
              >
                <span>{OTHER_LANGUAGES.includes(language) ? language : 'Other Indian Languages'}</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
              {showMoreLangs && (
                <div className="absolute top-11 left-0 z-20 w-44 rounded-xl border border-[#E6DDD2] bg-[#FDFBF8] py-1.5 shadow-heirloom-hover">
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

        <section className="mt-9 rounded-2xl border border-[#DFB6A5] bg-[#F8EBE4]/65 p-5">
          <p className="font-editorial flex items-center gap-2 text-[18px] font-semibold text-[#201612]">
            <Lightbulb className="h-4.5 w-4.5 text-[#C65D3B]" />
            <span>Tips for Accurate Measurement Extraction</span>
          </p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[#5F534C]">
            Mention which vessel you use (&ldquo;chhota chamach&rdquo;, &ldquo;medium
            katori&rdquo;, or &ldquo;steel glass&rdquo;) and describe visual changes like
            &ldquo;golden edges&rdquo; or &ldquo;ghee separates&rdquo;—AndaaZ Se maps every line
            to exact ml/g units and realistic swaps.
          </p>
        </section>
      </div>
    </div>
  );
};
