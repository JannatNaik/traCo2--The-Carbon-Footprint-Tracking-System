import { useEffect, useState } from 'react';
import { WifiOff, X } from 'lucide-react';

export default function ApiConnectionBanner() {
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    const handler = (e) => {
      if (e.detail?.reachable) {
        setErrorMessage('');
      } else if (e.detail?.message) {
        setErrorMessage(e.detail.message);
      }
    };
    window.addEventListener('traco2:api-status', handler);
    return () => window.removeEventListener('traco2:api-status', handler);
  }, []);

  if (!errorMessage) return null;

  return (
    <div
      role="alert"
      className="fixed bottom-4 right-4 z-50 max-w-md bg-red-50 border border-red-200 text-red-800 rounded-xl shadow-lg px-4 py-3 flex items-start gap-3 text-sm"
    >
      <WifiOff size={18} className="mt-0.5 flex-shrink-0 text-red-600" />
      <div className="flex-1">
        <p className="font-semibold">Connection Error</p>
        <p className="text-xs text-red-700 mt-0.5">{errorMessage}</p>
      </div>
      <button
        type="button"
        onClick={() => setErrorMessage('')}
        aria-label="Dismiss error"
        className="text-red-500 hover:text-red-700"
      >
        <X size={16} />
      </button>
    </div>
  );
}
