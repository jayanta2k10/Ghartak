import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { useStore } from '../context/StoreContext';

export function ToastContainer() {
  const { toasts } = useStore();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-[70] flex flex-col gap-2 max-w-xs sm:max-w-sm pointer-events-none no-print">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={`animate-fade-up pointer-events-auto flex items-center gap-2.5 rounded-2xl px-4 py-3 text-xs font-bold shadow-lg ${
            t.tone === 'error'
              ? 'bg-[#991B1B] text-white'
              : t.tone === 'info'
              ? 'bg-[#202020] text-white'
              : 'bg-[#087333] text-white'
          }`}
        >
          {t.tone === 'error' ? (
            <AlertCircle className="h-4 w-4 text-[#FCA5A5] shrink-0" />
          ) : t.tone === 'info' ? (
            <Info className="h-4 w-4 text-[#FFD600] shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-[#FFD600] shrink-0" />
          )}
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
}
