import { useEffect, useState } from "react";

import { logoTraits, type LogoTraits } from "@/ui/card-face/logo-traits";

const size = 32;
const cache = new Map<string, LogoTraits | undefined>();
const loading = new Map<string, Promise<LogoTraits | undefined>>();

export function useLogoTraits(url: string | undefined): LogoTraits | undefined {
  const [loaded, setLoaded] = useState<{
    url: string;
    traits: LogoTraits | undefined;
  }>();

  useEffect(() => {
    if (!url || cache.has(url)) {
      return;
    }

    let current = true;

    void loadLogoTraits(url).then((traits) => {
      if (current) {
        setLoaded({ url, traits });
      }
    });

    return () => {
      current = false;
    };
  }, [url]);

  if (!url) {
    return undefined;
  }

  if (cache.has(url)) {
    return cache.get(url);
  }

  return loaded?.url === url ? loaded.traits : undefined;
}

// Reads the traits of a logo into the cache of useLogoTraits, so a face drawn after it has
// its colour on the first frame. A logo that fails to load has no traits.
export function loadLogoTraits(url: string): Promise<LogoTraits | undefined> {
  if (cache.has(url)) {
    return Promise.resolve(cache.get(url));
  }

  // An environment without an offscreen canvas (a test's document) has no pixels to read.
  if (typeof OffscreenCanvas === "undefined") {
    cache.set(url, undefined);

    return Promise.resolve(undefined);
  }

  const pending =
    loading.get(url) ??
    new Promise<LogoTraits | undefined>((resolve) => {
      const image = new Image();

      image.decoding = "async";
      image.onload = () => {
        resolve(readTraits(image));
      };
      image.onerror = () => {
        resolve(undefined);
      };
      image.src = url;
    }).then((traits) => {
      cache.set(url, traits);
      loading.delete(url);

      return traits;
    });

  loading.set(url, pending);

  return pending;
}

function readTraits(image: HTMLImageElement): LogoTraits | undefined {
  const context = new OffscreenCanvas(size, size).getContext("2d");

  if (!context) {
    return undefined;
  }

  context.drawImage(image, 0, 0, size, size);

  try {
    return logoTraits(context.getImageData(0, 0, size, size).data, size, size);
  } catch {
    // A cross-origin image taints the canvas and getImageData throws.
    return undefined;
  }
}
