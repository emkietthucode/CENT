"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { addDiaryEntry, deleteDiaryEntry } from "@/lib/supabase";
import type { DiaryEntry, NewDiaryEntry } from "@/types";
import { importFromCSV } from "@/components/diary/diary-csv";
import { DeleteEntryDialog, ImportStatusDialog } from "@/components/diary/diary-dialogs";
import { DiaryFiltersBar } from "@/components/diary/diary-filters-bar";
import { DiaryTable } from "@/components/diary/diary-table";
import { useDiaryEnrichment } from "@/components/diary/use-diary-enrichment";
import { useDiaryFilters } from "@/components/diary/use-diary-filters";

interface DiarySectionProps {
  entries: DiaryEntry[];
  onDelete: () => void;
  onEdit: (entry: DiaryEntry) => void;
  onRefresh: () => void;
}

export function DiarySection({ entries, onDelete, onEdit, onRefresh }: DiarySectionProps) {
  const entriesWithOmdb = useDiaryEnrichment(entries);
  const filters = useDiaryFilters(entries, entriesWithOmdb);
  const { filteredEntries, filterKey } = filters;

  // Infinite Scroll state
  const [visibleCount, setVisibleCount] = useState<number>(20);
  const [loadMoreTrigger, setLoadMoreTrigger] = useState<HTMLDivElement | null>(null);

  // Reset visibleCount when filters change
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (filterKey !== prevFilterKey) {
    setPrevFilterKey(filterKey);
    setVisibleCount(20);
  }

  // Load more on intersection
  useEffect(() => {
    if (!loadMoreTrigger) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setVisibleCount((prev) => prev + 20);
        }
      },
      { threshold: 0.1, rootMargin: "200px" }
    );
    observer.observe(loadMoreTrigger);
    return () => observer.disconnect();
  }, [loadMoreTrigger]);

  // Import/Export and Custom Delete Dialog states
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<{ success: number; failed: number } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const handleImportCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImporting(true);
    setImportError(null);
    setImportResult(null);

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const text = event.target?.result as string;
        if (!text) {
          throw new Error("Could not read file content.");
        }

        const result = await importFromCSV(text, async (entry) => {
          await addDiaryEntry(entry as NewDiaryEntry);
        });

        setImportResult(result);
        onRefresh();
      } catch (err) {
        setImportError(err instanceof Error && err.message ? err.message : "An error occurred during import.");
      } finally {
        setImporting(false);
        e.target.value = "";
      }
    };
    reader.onerror = () => {
      setImportError("Failed to read the file.");
      setImporting(false);
      e.target.value = "";
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      <DiaryFiltersBar entries={entries} filters={filters} onImportCSV={handleImportCSV} />

      <DiaryTable
        entries={filteredEntries.slice(0, visibleCount)}
        onEdit={onEdit}
        onRequestDelete={setDeleteConfirmId}
      />

      {/* Infinite Scroll Trigger */}
      {visibleCount < filteredEntries.length && (
        <div
          ref={setLoadMoreTrigger}
          className="flex justify-center items-center py-6 w-full select-none"
        >
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-primary" />
          <span className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">Loading more entries...</span>
        </div>
      )}
      
      {filteredEntries.length === 0 && (
        <div className="text-center py-12 border border-dashed border-border/40 rounded-lg">
          <p className="text-sm text-muted-foreground">No movies found matching the selected filters.</p>
        </div>
      )}

      {deleteConfirmId && (
        <DeleteEntryDialog
          onCancel={() => setDeleteConfirmId(null)}
          onConfirm={async () => {
            await deleteDiaryEntry(deleteConfirmId);
            setDeleteConfirmId(null);
            onDelete();
          }}
        />
      )}

      {(importResult || importError || importing) && (
        <ImportStatusDialog
          importing={importing}
          importError={importError}
          importResult={importResult}
          onDismissError={() => setImportError(null)}
          onDismissResult={() => setImportResult(null)}
        />
      )}
    </div>
  );
}
