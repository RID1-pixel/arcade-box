import { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export function ConfirmDialog() {
  const { confirmDialog, closeConfirm } = useApp();
  const [secondaryChecked, setSecondaryChecked] = useState(false);

  useEffect(() => {
    setSecondaryChecked(false);
  }, [confirmDialog]);

  if (!confirmDialog) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-screen-reveal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 p-6 shadow-2xl animate-arcade-pop">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                confirmDialog.destructive
                  ? 'bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400'
                  : 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400'
              }`}
            >
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
            <h3
              id="confirm-dialog-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              {confirmDialog.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={closeConfirm}
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors cursor-pointer"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {confirmDialog.message}
        </p>

        {confirmDialog.secondaryToggleLabel && (
          <label className="mt-4 flex items-start gap-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-[#080D1B] border border-slate-200 dark:border-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={secondaryChecked}
              onChange={(e) => setSecondaryChecked(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded border-slate-300 text-red-600 focus:ring-red-500 cursor-pointer"
            />
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300 leading-snug">
              {confirmDialog.secondaryToggleLabel}
            </span>
          </label>
        )}

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={closeConfirm}
            className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              confirmDialog.onConfirm(secondaryChecked);
              closeConfirm();
            }}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold text-white transition-colors whitespace-nowrap cursor-pointer ${
              confirmDialog.destructive
                ? 'bg-red-600 hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-500'
                : 'bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400'
            }`}
          >
            {confirmDialog.confirmLabel ?? 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
}
