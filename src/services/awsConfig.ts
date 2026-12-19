import { AwsConfigState } from '../types/cooking';

export function getDefaultAwsConfig(): AwsConfigState {
  const env = (import.meta as unknown as { env?: Record<string, string> }).env || {};
  let savedVoiceURI: string | undefined;
  try {
    savedVoiceURI = localStorage.getItem('andaaz_preferred_voice_uri') || undefined;
  } catch {
    savedVoiceURI = undefined;
  }
  return {
    recipeApiUrl: env.VITE_AWS_RECIPE_API_URL || '',
    checkPanApiUrl: env.VITE_AWS_CHECK_PAN_URL || '',
    cloudFrontMediaUrl: env.VITE_CLOUDFRONT_MEDIA_URL || '',
    s3AudioBaseUrl: env.VITE_AWS_S3_AUDIO_BASE_URL || '',
    pexelsApiKey: env.VITE_PEXELS_API_KEY || '',
    unsplashAccessKey: env.VITE_UNSPLASH_ACCESS_KEY || '',
    voiceMode: 'auto_hindi_woman',
    preferredBrowserVoiceURI: savedVoiceURI,
    speechRate: 0.94,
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
