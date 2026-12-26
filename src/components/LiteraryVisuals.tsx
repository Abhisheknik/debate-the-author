"use client";

import type { PersonaId } from "@/lib/types";

const BOOK_COVERS: Record<string, { src: string; alt: string }> = {
  "atomic-habits-ch1": {
    src: "/covers/atomic-habits.jpg",
    alt: "Atomic Habits by James Clear cover",
  },
  "psychology-of-money-ch1": {
    src: "/covers/psychology-of-money.jpg",
    alt: "The Psychology of Money by Morgan Housel cover",
  },
  "wings-of-fire-ch1": {
    src: "/covers/wings-of-fire.jpg",
    alt: "Wings of Fire by A.P.J. Abdul Kalam cover",
  },
};

export function BookCoverThumb({ id }: { id: string }) {
  const cover = BOOK_COVERS[id];
  if (cover) {
    return (
      <div className="relative h-16 w-12 shrink-0 overflow-hidden rounded-[6px] border border-[#E5E7EB] bg-[#F4F1EA] shadow-[0_2px_8px_-2px_rgba(24,24,27,0.22)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={cover.src}
          alt={cover.alt}
          className="h-full w-full object-cover"
          loading="eager"
        />
      </div>
    );
  }
  return null;
}

export function PersonaAvatar({ id, active }: { id: PersonaId; active: boolean }) {
  const bg = active ? "bg-[#FEF3C7]" : "bg-[#F4F1EA]";
  const ring = active ? "ring-1 ring-[#B45309]/40" : "ring-1 ring-[#E7E3DA]";

  if (id === "author") {
    return (
      <div className={`flex h-9 w-9 items-center justify-center rounded-full ${bg} ${ring}`} aria-hidden="true">
        <svg viewBox="0 0 36 36" className="h-8 w-8">
          <circle cx="18" cy="14" r="6.5" fill="#18181B" />
          <circle cx="18" cy="15.5" r="5.5" fill="#FDE6C4" />
          <path d="M12.5 14c1.2-3 4-4 5.5-4s4.3 1 5.5 4" fill="#18181B" />
          {/* Glasses */}
          <circle cx="15.6" cy="15.6" r="1.8" fill="none" stroke="#18181B" strokeWidth="1" />
          <circle cx="20.4" cy="15.6" r="1.8" fill="none" stroke="#18181B" strokeWidth="1" />
          <line x1="17.4" y1="15.6" x2="18.6" y2="15.6" stroke="#18181B" strokeWidth="1" />
          {/* Shoulders & warm scarf */}
          <path d="M8.5 29c1.2-5 4.8-7.5 9.5-7.5s8.3 2.5 9.5 7.5" fill="#18181B" />
          <path d="M14.5 21.5h7l-1.2 4h-4.6z" fill="#B45309" />
        </svg>
      </div>
    );
  }

  if (id === "skeptic") {
    return (
      <div className={`flex h-9 w-9 items-center justify-center rounded-full ${bg} ${ring}`} aria-hidden="true">
        <svg viewBox="0 0 36 36" className="h-8 w-8">
          <circle cx="18" cy="15" r="6" fill="#3F3F46" />
          <circle cx="18" cy="16" r="5.2" fill="#F5D5B0" />
          <path d="M12.6 15c1-2.8 3.2-4.2 5.4-4.2 2.4 0 4.4 1.3 5.4 4.2" fill="#3F3F46" />
          {/* One raised curious brow */}
          <path d="M14.2 14.3h2.6" stroke="#18181B" strokeWidth="1" strokeLinecap="round" />
          <path d="M19.2 13.4l2.7.9" stroke="#18181B" strokeWidth="1" strokeLinecap="round" />
          <circle cx="15.6" cy="16.2" r="0.9" fill="#18181B" />
          <circle cx="20.4" cy="16.2" r="0.9" fill="#18181B" />
          <path d="M16 18.8h3.8" stroke="#18181B" strokeWidth="1" strokeLinecap="round" />
          {/* Blazer + magnifier accent */}
          <path d="M8.5 29c1.2-4.8 4.8-7.3 9.5-7.3s8.3 2.5 9.5 7.3" fill="#27272A" />
          <circle cx="24.5" cy="24.5" r="2.6" fill="#FAF9F6" stroke="#B45309" strokeWidth="1.2" />
          <line x1="26.4" y1="26.4" x2="28.5" y2="28.5" stroke="#B45309" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      </div>
    );
  }

  return (
    <div className={`flex h-9 w-9 items-center justify-center rounded-full ${bg} ${ring}`} aria-hidden="true">
      <svg viewBox="0 0 36 36" className="h-8 w-8">
        <circle cx="18" cy="16.5" r="5.6" fill="#FDE6C4" />
        <path d="M12.2 16c0-4 2.6-6.2 5.8-6.2 3.4 0 5.8 2.2 5.8 6.2-1.5-1.5-3.4-2.1-5.8-2.1-2.4 0-4.3.6-5.8 2.1z" fill="#18181B" />
        <circle cx="15.8" cy="16.8" r="1" fill="#18181B" />
        <circle cx="20.2" cy="16.8" r="1" fill="#18181B" />
        <path d="M15.8 19.2c1 1.1 3.4 1.1 4.4 0" fill="none" stroke="#18181B" strokeWidth="1" strokeLinecap="round" />
        <path d="M10 29c1-4.3 4-6.4 8-6.4s7 2.1 8 6.4" fill="#B45309" />
        {/* Sparkle */}
        <path d="M27.5 8.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" fill="#B45309" />
      </svg>
    </div>
  );
}
