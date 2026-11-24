"use client";

import { useState, useEffect, useCallback } from "react";
import { Header } from "@/components/header";
import { DiarySection } from "@/components/diary-section";
import { getDiaryEntries } from "@/lib/supabase";
import { LogModal } from "@/components/log-modal";
import { Footer } from "@/components/footer";
import type { DiaryEntry } from "@/types";

export default function DiaryPage() {
  const [searchQuery] = useState("");
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [editEntry, setEditEntry] = useState<DiaryEntry | null>(null);
  const [diaryEntries, setDiaryEntries] = useState<DiaryEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const loadDiary = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const entries = await getDiaryEntries();
      setDiaryEntries(entries);
    } catch (err) {
      console.error("Failed to load diary entries:", err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  // Silent refresh — dùng cho mọi thao tác add/edit/delete để tránh loading flash
  const silentRefresh = useCallback(() => loadDiary(true), [loadDiary]);

  // Initial load; `loading` already starts as true
  useEffect(() => {
    let active = true;
    getDiaryEntries()
      .then((entries) => { if (active) setDiaryEntries(entries); })
      .catch((err) => console.error("Failed to load diary entries:", err))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const handleEdit = (entry: DiaryEntry) => {
    setEditEntry(entry);
    setLogModalOpen(true);
  };

  const handleOpenChange = (open: boolean) => {
    setLogModalOpen(open);
    if (!open) {
      setEditEntry(null);
    }
  };

  return (
    <div className="cinematic-shell min-h-screen bg-background">
      <Header
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          // Khi gõ tìm kiếm từ trang Nhật ký, chuyển hướng về trang chủ kèm query parameter
          window.location.href = `/?search=${encodeURIComponent(q)}`;
        }}
        onLogClick={() => setLogModalOpen(true)}
      />

      <main className="cinematic-container py-8">
        <div className="mb-6 flex items-baseline justify-between border-b border-border/70 pb-4">
          <h1 className="text-xl font-black text-white tracking-[0.28em] uppercase">DIARY</h1>
          <span className="text-xs text-muted-foreground font-semibold">
            {diaryEntries.length} {diaryEntries.length === 1 ? "ENTRY" : "ENTRIES"} LOGGED
          </span>
        </div>

        {loading ? (
          <div className="flex h-60 items-center justify-center">
            <span className="animate-pulse text-sm text-muted-foreground">Loading movie diary...</span>
          </div>
        ) : diaryEntries.length > 0 ? (
          <div className="cinematic-surface rounded-2xl p-6">
            <DiarySection
              entries={diaryEntries}
              onDelete={silentRefresh}
              onEdit={handleEdit}
              onRefresh={silentRefresh}
            />
          </div>
        ) : (
          <div className="flex h-60 flex-col items-center justify-center rounded-2xl border border-dashed border-border/70 p-8 text-center bg-card/10">
            <p className="mb-4 text-muted-foreground">You haven&apos;t logged any movies in your personal diary yet.</p>
            <button
              onClick={() => setLogModalOpen(true)}
              className="rounded-full bg-primary px-6 py-2.5 font-semibold text-primary-foreground transition-all hover:brightness-105 active:scale-95"
            >
              Log your first movie
            </button>
          </div>
        )}
      </main>

      <LogModal
        open={logModalOpen}
        onOpenChange={handleOpenChange}
        onSaved={silentRefresh}
        editEntry={editEntry}
      />
      <Footer />
    </div>
  );
}
