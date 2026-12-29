import React, { useEffect, useRef } from 'react';
import { extraerYoutubeId, youtubePartidoEmbedUrl } from '../../utils/youtube';

export interface VideoPartidoProps {
  /** URL de YouTube en cualquier formato (watch, youtu.be, shorts, embed, live) o el ID pelado. */
  url?: string | null;
  className?: string;
  /** Al pasar a `true` lo pausa sin recargarlo: al volver sigue en el minuto por el que iba. */
  pausado?: boolean;
}

/**
 * Reproductor del video del partido (en vivo o ya finalizado). A diferencia de
 * `VideoFondoYoutube`, este es interactivo: tiene controles y no hace autoplay/loop.
 */
const VideoPartido: React.FC<VideoPartidoProps> = ({ url, className = 'aspect-video w-full', pausado = false }) => {
  const marco = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    if (!pausado) return;
    marco.current?.contentWindow?.postMessage(
      JSON.stringify({ event: 'command', func: 'pauseVideo', args: [] }),
      'https://www.youtube-nocookie.com',
    );
  }, [pausado]);
  const videoId = extraerYoutubeId(url);
  if (!videoId) return null;

  return (
    <div className={`overflow-hidden rounded-lg bg-black ${className}`}>
      <iframe
        ref={marco}
        title="Video del partido"
        src={youtubePartidoEmbedUrl(videoId)}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        className="h-full w-full border-0"
      />
    </div>
  );
};

export default VideoPartido;
