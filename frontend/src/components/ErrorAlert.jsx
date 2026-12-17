import { AlertCircle } from 'lucide-react';

export default function ErrorAlert({ message, onRetry }) {
  if (!message) return null;
  return (
    <div role="alert" className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-sm">
      <div className="flex items-center gap-2">
        <AlertCircle size={16} className="flex-shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry} className="text-xs font-semibold underline hover:text-red-900">
          Retry
        </button>
      )}
    </div>
  );
}
