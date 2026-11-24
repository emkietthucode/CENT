"use client";

import { Loader2 } from "lucide-react";

export interface DiaryImportResult {
  success: number;
  failed: number;
}

export function DeleteEntryDialog({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: () => void }) {
  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-[#1c242c] border border-border/80 max-w-md w-full rounded-lg shadow-2xl p-6 relative animate-in fade-in zoom-in-95 duration-200">
        <h3 className="text-base font-extrabold text-white tracking-wide uppercase mb-3 text-red-500 select-none">
          Remove from Diary?
        </h3>
        <p className="text-sm text-muted-foreground leading-relaxed mb-6 select-none">
          Are you sure you want to delete this movie log from your personal diary? This action is permanent and cannot be undone.
        </p>
        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded text-xs font-bold uppercase tracking-wider text-[#9ab] hover:text-white bg-transparent hover:bg-white/5 transition-all select-none cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-4 py-2 rounded text-xs font-bold uppercase tracking-wider text-white bg-red-600 hover:bg-red-500 active:scale-95 transition-all select-none cursor-pointer shadow-lg shadow-red-600/10"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}

export function ImportStatusDialog({
  importing,
  importError,
  importResult,
  onDismissError,
  onDismissResult,
}: {
  importing: boolean;
  importError: string | null;
  importResult: DiaryImportResult | null;
  onDismissError: () => void;
  onDismissResult: () => void;
}) {
  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-[#1c242c] border border-border/80 max-w-md w-full rounded-lg shadow-2xl p-6 relative animate-in fade-in zoom-in-95 duration-200">
        {importing && (
          <div className="flex flex-col items-center justify-center py-6 space-y-4">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm font-semibold text-white uppercase tracking-wider select-none">Importing diary data...</p>
            <p className="text-xs text-muted-foreground select-none">Parsing CSV and matching with TMDB metadata...</p>
          </div>
        )}

        {importError && (
          <div>
            <h3 className="text-base font-extrabold text-white tracking-wide uppercase mb-3 text-red-500 select-none">
              Import Failed
            </h3>
            <p className="text-sm text-muted-foreground leading-relaxed mb-6 select-none">
              {importError}
            </p>
            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={onDismissError}
                className="px-4 py-2 rounded text-xs font-bold uppercase tracking-wider text-white bg-red-600 hover:bg-red-500 active:scale-95 transition-all select-none cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}

        {importResult && (
          <div>
            <h3 className="mb-3 select-none text-base font-extrabold uppercase tracking-wide text-primary">
              Import Complete
            </h3>
            <div className="space-y-2 mb-6">
              <p className="text-sm text-white select-none">
                Your movie diary has been successfully updated.
              </p>
              <div className="grid grid-cols-2 gap-4 rounded border border-border/20 bg-background/50 p-3 text-xs">
                <div className="text-center p-2 select-none">
                  <div className="text-lg font-black text-primary">{importResult.success}</div>
                  <div className="text-muted-foreground uppercase font-semibold text-[9px] tracking-wider mt-1">Imported</div>
                </div>
                <div className="text-center p-2 border-l border-border/20 select-none">
                  <div className="text-lg font-black text-red-400">{importResult.failed}</div>
                  <div className="text-muted-foreground uppercase font-semibold text-[9px] tracking-wider mt-1">Failed</div>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={onDismissResult}
                className="cursor-pointer select-none rounded bg-primary px-4 py-2 text-xs font-bold uppercase tracking-wider text-primary-foreground transition-all hover:brightness-105 active:scale-95"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
