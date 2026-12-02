import React from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { useApp } from '../context/AuthContext.jsx';

export function Toast() {
  const { toast, dismissToast } = useApp();
  if (!toast) return null;

  return (
    <div role="status" className={`toast ${toast.type}`}>
      {toast.type === 'error' || toast.type === 'warning' ? (
        <AlertCircle size={20} />
      ) : (
        <CheckCircle2 size={20} />
      )}
      <span>{toast.message}</span>
      <button type="button" aria-label="إغلاق التنبيه" onClick={dismissToast}>
        <X size={16} />
      </button>
    </div>
  );
}
