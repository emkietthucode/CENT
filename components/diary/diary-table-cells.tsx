"use client";

import { useState } from "react";
import { Heart } from "lucide-react";
import { updateDiaryEntry } from "@/lib/supabase";
import { STAR_PATH } from "@/components/star-path";

export function TableStarRating({
  entryId,
  initialRating,
}: {
  entryId: string;
  initialRating: number;
}) {
  const [rating, setRating] = useState(initialRating);
  const [prevInitialRating, setPrevInitialRating] = useState(initialRating);
  if (initialRating !== prevInitialRating) {
    setPrevInitialRating(initialRating);
    setRating(initialRating);
  }
  const [hover, setHover] = useState(0);
  const display = hover || rating;

  const getVal = (star: number, e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return e.clientX - rect.left < rect.width / 2 ? star - 0.5 : star;
  };

  const handleRatingChange = async (newVal: number) => {
    const targetVal = newVal === rating ? 0 : newVal;
    setRating(targetVal);
    
    try {
      await updateDiaryEntry(entryId, { rating: targetVal });
      // Không gọi onRefresh() ở đây — local state đã cập nhật, tránh reload toàn bộ bảng
    } catch (err) {
      console.error("Failed to update rating directly in table:", err);
      setRating(initialRating);
    }
  };

  return (
    <div className="flex items-center gap-0.5 justify-center">
      {[1, 2, 3, 4, 5].map((star) => {
        const isFull = display >= star;
        const isHalf = !isFull && display >= star - 0.5;

        return (
          <button
            key={star}
            type="button"
            className="relative h-4 w-4 cursor-pointer flex-shrink-0"
            onMouseMove={(e) => setHover(getVal(star, e))}
            onMouseLeave={() => setHover(0)}
            onClick={(e) => {
              const v = getVal(star, e);
              handleRatingChange(v);
            }}
          >
            {/* Background: Empty star */}
            <svg viewBox="0 0 24 24" className="absolute inset-0 h-4 w-4 text-muted-foreground/30" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path strokeLinecap="round" strokeLinejoin="round" d={STAR_PATH} />
            </svg>

            {/* Foreground: Filled star / Half star */}
            {(isFull || isHalf) && (
              <svg
                viewBox="0 0 24 24"
                className="absolute inset-0 h-4 w-4 text-primary"
                fill="currentColor"
                style={isHalf ? { clipPath: "inset(0 50% 0 0)" } : undefined}
              >
                <path d={STAR_PATH} />
              </svg>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function TableLikeToggle({
  entryId,
  initialLiked,
}: {
  entryId: string;
  initialLiked: boolean;
}) {
  const [liked, setLiked] = useState(initialLiked);
  const [prevInitialLiked, setPrevInitialLiked] = useState(initialLiked);
  if (initialLiked !== prevInitialLiked) {
    setPrevInitialLiked(initialLiked);
    setLiked(initialLiked);
  }

  const handleToggle = async () => {
    const targetVal = !liked;
    setLiked(targetVal);

    try {
      await updateDiaryEntry(entryId, { liked: targetVal });
      // Không gọi onRefresh() ở đây — local state đã cập nhật, tránh reload toàn bộ bảng
    } catch (err) {
      console.error("Failed to toggle like directly in table:", err);
      setLiked(initialLiked);
    }
  };

  return (
    <button type="button" onClick={handleToggle} className="block mx-auto focus:outline-none">
      {liked ? (
        <Heart className="h-4 w-4 fill-primary text-primary hover:scale-110 active:scale-95 transition-all" />
      ) : (
        <Heart className="h-4 w-4 text-muted-foreground hover:text-primary hover:scale-110 active:scale-95 transition-all opacity-0 group-hover/row:opacity-100" />
      )}
    </button>
  );
}
