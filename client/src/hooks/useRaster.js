import { useEffect, useState } from 'react';
import { renderRaster } from '../engines/image/rasterService.js';

/**
 * Requests one raster from the shared pipeline and shows it as an `<img>` source.
 *
 * The object URL belongs to this hook: the cache hands back bytes it may drop at
 * any time, so the component creates its own URL for the blob and revokes it when
 * the image changes or unmounts. That is what keeps eight copies of one photo from
 * revoking each other's URLs.
 *
 * @module hooks/useRaster
 * @returns {{url:string|null,widthPx:number,heightPx:number,upscale:number,error:Object|null,loading:boolean}}
 */
export function useRaster(request) {
  const [state, setState] = useState({ url: null, widthPx: 0, heightPx: 0, upscale: 1, error: null, loading: true });

  const key = request?.assetId ? rasterKey(request) : '';

  useEffect(() => {
    if (!key) {
      setState({ url: null, widthPx: 0, heightPx: 0, upscale: 1, error: null, loading: false });
      return undefined;
    }

    let cancelled = false;
    let url = null;
    setState((previous) => ({ ...previous, loading: true }));

    renderRaster(request)
      .then((raster) => {
        if (cancelled) return;
        url = URL.createObjectURL(raster.blob);
        setState({ url, widthPx: raster.widthPx, heightPx: raster.heightPx, upscale: raster.upscale, error: null, loading: false });
      })
      .catch((error) => {
        if (cancelled) return;
        setState({ url: null, widthPx: 0, heightPx: 0, upscale: 1, error, loading: false });
      });

    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [key]);

  return state;
}

/** Stable identity for a request, mirroring the engine's own cache key inputs. */
function rasterKey(request) {
  const crop = request.crop ?? {};
  return [
    request.assetId,
    request.widthMm ?? 0,
    request.heightMm ?? 0,
    request.widthPx ?? 0,
    request.heightPx ?? 0,
    request.dpi ?? 0,
    crop.x ?? 0,
    crop.y ?? 0,
    crop.width ?? 1,
    crop.height ?? 1,
    crop.rotationDeg ?? 0,
    crop.flipX ? 1 : 0,
    crop.flipY ? 1 : 0,
    crop.fit ?? 'cover',
    JSON.stringify(request.adjustments ?? {}),
    request.forceFormat ?? '',
    request.background ?? '',
  ].join('|');
}
