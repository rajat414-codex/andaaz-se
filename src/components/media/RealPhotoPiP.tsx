import React, { useEffect, useState } from 'react';
import {
  getCategoryFallbackPhoto,
  getVaultPhotoSync,
  resolveRealMedia,
} from '../../services/mediaResolver';
import { AwsConfigState, MediaAsset } from '../../types/cooking';

interface RealPhotoPiPProps {
  imageKey: string;
  searchQuery?: string;
  parentIngredientKey?: string;
  alt: string;
  awsConfig: AwsConfigState;
  className?: string;
  showAttribution?: boolean;
  captionOverride?: string;
}

/**
 * 100% Real-Image Picture-in-Picture component.
 * Resolves via verified local /photos/*.jpg vault (or CloudFront), live real-photo fetchers,
 * and falls back cleanly to a verified parent photo or hides gracefully (zero grey placeholders!).
 */
export const RealPhotoPiP: React.FC<RealPhotoPiPProps> = ({
  imageKey,
  searchQuery = '',
  parentIngredientKey,
  alt,
  awsConfig,
  className = 'h-12 w-12',
  showAttribution = false,
  captionOverride,
}) => {
  const [asset, setAsset] = useState<MediaAsset | null>(() => {
    const direct = getVaultPhotoSync(imageKey, awsConfig.cloudFrontMediaUrl);
    if (direct && !awsConfig.cloudFrontMediaUrl) return direct as MediaAsset;
    const catHit = getCategoryFallbackPhoto(`${imageKey} ${searchQuery} ${alt}`);
    if (catHit?.url) return catHit as MediaAsset;
    if (parentIngredientKey) {
      const parent = getVaultPhotoSync(parentIngredientKey, '');
      if (parent) return parent as MediaAsset;
    }
    return null;
  });
  const [fallbackLevel, setFallbackLevel] = useState(0);

  useEffect(() => {
    let active = true;
    setFallbackLevel(0);
    // Sync immediate hit so thumbnail changes never flash blank while fetching
    const instant = getVaultPhotoSync(imageKey, awsConfig.cloudFrontMediaUrl);
    if (instant && !awsConfig.cloudFrontMediaUrl) {
      setAsset(instant as MediaAsset);
      return () => {
        active = false;
      };
    }
    setAsset(getCategoryFallbackPhoto(`${imageKey} ${searchQuery} ${alt}`) as MediaAsset);

    void resolveRealMedia({
      imageKey,
      searchQuery,
      parentIngredientKey,
      config: awsConfig,
    }).then((resolved) => {
      if (active && resolved?.url) setAsset(resolved as MediaAsset);
    });
    return () => {
      active = false;
    };
  }, [imageKey, searchQuery, parentIngredientKey, alt, awsConfig]);

  // Guaranteed real-photo fallback chain: primary -> category local photo -> indian-cuisine.jpg (no loops!)
  const catFallback = getCategoryFallbackPhoto(`${imageKey} ${searchQuery} ${alt}`) as MediaAsset;
  const finalUrl =
    fallbackLevel >= 2
      ? '/photos/indian-cuisine.jpg'
      : fallbackLevel === 1
      ? catFallback?.url || '/photos/indian-cuisine.jpg'
      : asset?.url || catFallback?.url || '/photos/indian-cuisine.jpg';

  return (
    <figure
      className={`relative overflow-hidden rounded-xl border border-white/30 bg-[#2A201A]/35 shadow-[0_8px_22px_-6px_rgba(20,14,10,0.48)] ${className}`}
    >
      <img
        src={finalUrl}
        alt={alt}
        loading="eager"
        onError={() => setFallbackLevel((lvl) => Math.min(2, lvl + 1))}
        className="h-full w-full object-cover"
      />
      {showAttribution && (
        <figcaption className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-[#1A130F]/88 via-[#1A130F]/50 to-transparent px-2 py-0.5 text-[9px] font-medium text-[#FFFDF8]/92">
          {captionOverride || asset?.source || 'Real Photo'}
        </figcaption>
      )}
    </figure>
  );
};
