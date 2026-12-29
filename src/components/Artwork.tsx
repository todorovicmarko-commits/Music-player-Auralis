import { useState, useEffect } from 'react';
import { Disc3 } from 'lucide-react';
import { AudioFormat } from '../types/audio';

interface ArtworkProps {
  src?: string;
  alt: string;
  format?: AudioFormat;
  className?: string;
  iconSize?: number;
}

export function Artwork({ src, alt, format, className = '', iconSize = 36 }: ArtworkProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`object-cover select-none ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={alt}
      className={`relative flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#101826] via-[#0B101B] to-[#08151D] text-slate-400 select-none ${className}`}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-35"
        style={{
          backgroundImage:
            'radial-gradient(circle at 30% 25%, rgba(34,211,238,0.22), transparent 55%), radial-gradient(circle at 75% 80%, rgba(245,158,11,0.12), transparent 50%)',
        }}
      />
      <Disc3 size={iconSize} className="relative text-cyan-300/70" strokeWidth={1.35} />
      {format && (
        <span className="relative mt-2 font-mono text-[11px] tracking-[0.2em] text-slate-400">
          {format}
        </span>
      )}
    </div>
  );
}
