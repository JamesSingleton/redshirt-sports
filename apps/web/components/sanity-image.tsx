"use client";
import {
  processImageData,
  SANITY_BASE_URL,
  type SanityImageProps,
} from "@redshirt-sports/sanity/image";
import { type ComponentProps, useCallback, useState } from "react";
import {
  SanityImage as BaseSanityImage,
  type WrapperProps,
} from "sanity-image";

type CustomSanityImageProps = SanityImageProps & {
  quality?: number;
  priority?: boolean;
};

type LqipImgProps = ComponentProps<"img"> & {
  /** Blurred LQIP data URL, shown behind the image until it loads. */
  "data-lqip-src"?: string;
};

/**
 * Element for sanity-image's `as` prop. The blurred preview (LQIP) is the
 * image's own CSS background, so the real image paints as soon as the browser
 * decodes it, before React hydrates.
 *
 * Don't pass sanity-image's `preview` prop instead: it renders the real image
 * at 10x10px and `opacity: 0` until a React `onLoad` handler reveals it, so
 * every hero image waited for the whole JS bundle to download and hydrate.
 * That held back desktop LCP by seconds on slow connections.
 *
 * The background is cleared once the image loads, so a transparent logo
 * doesn't keep a blurred blob behind it. Before hydration it stays, which
 * only shows through transparent pixels.
 */
function LqipImg({
  "data-lqip-src": lqip,
  style,
  onLoad,
  ...props
}: LqipImgProps) {
  const [loaded, setLoaded] = useState(false);
  // Covers images that finished loading before hydration, when onLoad has
  // already fired and React will never see it.
  const ref = useCallback((node: HTMLImageElement | null) => {
    if (node?.complete && node.naturalWidth > 0) setLoaded(true);
  }, []);

  const placeholder =
    lqip && !loaded
      ? {
          backgroundImage: `url("${lqip}")`,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }
      : undefined;

  return (
    // biome-ignore lint/a11y/useAltText: sanity-image always passes alt through props
    <img
      {...props}
      ref={ref}
      style={placeholder ? { ...placeholder, ...style } : style}
      onLoad={(event) => {
        setLoaded(true);
        onLoad?.(event);
      }}
    />
  );
}

function ImageWrapper({
  preview,
  ...props
}: WrapperProps<"img"> & { preview?: string }) {
  return (
    <BaseSanityImage
      as={LqipImg}
      baseUrl={SANITY_BASE_URL}
      {...props}
      {...(preview ? { "data-lqip-src": preview } : {})}
    />
  );
}

/**
 * Render dimensions: explicit props first; a missing side is derived from the
 * asset's aspect ratio; with neither prop, fall back to the asset's size.
 */
export function renderSize(
  width: number | undefined,
  height: number | undefined,
  assetWidth: number | undefined,
  assetHeight: number | undefined,
): { width?: number; height?: number } {
  const ratio =
    assetWidth && assetHeight ? assetHeight / assetWidth : undefined;
  if (width && height) return { width, height };
  if (width) {
    return ratio ? { width, height: Math.round(width * ratio) } : { width };
  }
  if (height) {
    return ratio ? { width: Math.round(height / ratio), height } : { height };
  }
  return {
    ...(assetWidth ? { width: assetWidth } : {}),
    ...(assetHeight ? { height: assetHeight } : {}),
  };
}

function warnMissingAlt(id: string, alt: string) {
  if (process.env.NODE_ENV === "development" && !alt) {
    console.warn(`[SanityImage] Missing alt text for image: ${id}`);
  }
}

function SanityImage({
  image,
  quality = 75,
  priority = false,
  queryParams,
  alt,
  width,
  height,
  className,
  loading,
  sizes,
  ...props
}: CustomSanityImageProps) {
  if (typeof image === "string") {
    if (!image) {
      return null;
    }

    return (
      <img
        src={image}
        alt={alt ?? ""}
        width={width}
        height={height}
        className={className}
        loading={priority ? "eager" : (loading ?? "lazy")}
        fetchPriority={priority ? "high" : undefined}
        sizes={sizes}
      />
    );
  }

  const processedImageData = processImageData(image);

  if (!processedImageData) {
    return null;
  }

  const resolvedAlt = alt ?? processedImageData.alt;
  warnMissingAlt(processedImageData.id, resolvedAlt);

  const {
    width: assetWidth,
    height: assetHeight,
    ...imageData
  } = processedImageData;

  return (
    <ImageWrapper
      {...props}
      {...imageData}
      // The caller's render size wins over the asset's original dimensions,
      // which would otherwise build a full-size srcset for small images.
      {...renderSize(width, height, assetWidth, assetHeight)}
      className={className}
      // Only pass `loading` when set: an explicit `undefined` overrides
      // sanity-image's `lazy` default and makes every image load eagerly.
      {...(priority
        ? { loading: "eager" as const, fetchPriority: "high" as const }
        : loading
          ? { loading }
          : {})}
      sizes={sizes}
      alt={resolvedAlt}
      queryParams={{ ...queryParams, q: quality }}
    />
  );
}

export default SanityImage;
