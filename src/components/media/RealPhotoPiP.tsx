import React, { useEffect, useState } from 'react';
import { getVaultPhotoSync, resolveRealMedia } from '../../services/mediaResolver';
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
    if (parentIngredientKey) {
      const parent = getVaultPhotoSync(parentIngredientKey, '');
      if (parent) return parent as MediaAsset;
    }
    return null;
  });
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadFailed(false);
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
  }, [imageKey, searchQuery, parentIngredientKey, awsConfig]);

  // If image failed, fall back silently to a real parent/category photo or hide cleanly (no grey box!)
  const fallbackParent =
    parentIngredientKey && loadFailed
      ? (getVaultPhotoSync(parentIngredientKey, '') as MediaAsset | null)
      : null;

  const finalUrl = loadFailed ? fallbackParent?.url : asset?.url;
  if (!finalUrl) return null;

  return (
    <figure
      className={`relative overflow-hidden rounded-xl border border-white/30 bg-[#2A201A]/35 shadow-[0_8px_22px_-6px_rgba(20,14,10,0.48)] ${className}`}
    >
      <img
        src={finalUrl}
        alt={alt}
        loading="lazy"
        onError={() => setLoadFailed(true)}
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
