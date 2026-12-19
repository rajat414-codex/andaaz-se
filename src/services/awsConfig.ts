import { AwsConfigState } from '../types/cooking';

export function getDefaultAwsConfig(): AwsConfigState {
  const env = (import.meta as unknown as { env?: Record<string, string> }).env || {};
  let savedVoiceURI: string | undefined;
  let savedStyle: 'warm_creator' | 'crisp_quick' = 'warm_creator';
  let savedProxy: string | undefined;
  let savedProvider: 'polly_kajal' | 'sarvam' | 'elevenlabs' = 'polly_kajal';
  try {
    savedVoiceURI = localStorage.getItem('andaaz_preferred_voice_uri') || undefined;
    const rawStyle = localStorage.getItem('andaaz_voice_style');
    if (rawStyle === 'crisp_quick' || rawStyle === 'warm_creator') savedStyle = rawStyle;
    savedProxy = localStorage.getItem('andaaz_cloud_tts_proxy') || undefined;
    const rawProv = localStorage.getItem('andaaz_cloud_tts_provider');
    if (rawProv === 'polly_kajal' || rawProv === 'sarvam' || rawProv === 'elevenlabs') {
      savedProvider = rawProv;
    }
  } catch {
    // Ignore storage access errors
  }
  return {
    recipeApiUrl: env.VITE_AWS_RECIPE_API_URL || '',
    checkPanApiUrl: env.VITE_AWS_CHECK_PAN_URL || '',
    cloudFrontMediaUrl: env.VITE_CLOUDFRONT_MEDIA_URL || '',
    s3AudioBaseUrl: env.VITE_AWS_S3_AUDIO_BASE_URL || '',
    cloudTtsProxyUrl: env.VITE_CLOUD_TTS_PROXY_URL || savedProxy || '',
    cloudTtsProvider: savedProvider,
    pexelsApiKey: env.VITE_PEXELS_API_KEY || '',
    unsplashAccessKey: env.VITE_UNSPLASH_ACCESS_KEY || '',
    voiceMode: 'auto_hindi_woman',
    voiceStyle: savedStyle,
    preferredBrowserVoiceURI: savedVoiceURI,
    speechRate: 0.92,
    sarvamSpeaker: 'anushka',
  };
}

export function resolveAudioAssetUrl(audioAssetKey: string, s3BaseUrl: string): string {
  const trimmedBase = s3BaseUrl.trim().replace(/\/+$/, '');
  const cleanKey = audioAssetKey.replace(/^\/+/, '');
  return trimmedBase ? `${trimmedBase}/${cleanKey}` : `/${cleanKey}`;
}

export async function probeAudioUrlExists(url: string): Promise<boolean> {
  if (!url || url.startsWith('blob:') || url.startsWith('data:')) return Boolean(url);
  try {
    const res = await fetch(url, { method: 'HEAD' });
    const ct = res.headers.get('content-type') || '';
    return res.ok && (ct.startsWith('audio/') || ct.includes('octet-stream'));
  } catch {
    return false;
  }
}
