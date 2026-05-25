import { useEffect, useState } from 'react';
import { CheckCircle, XCircle, AlertTriangle, Info, X } from 'lucide-react';

const ICONS = {
  success: CheckCircle,
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
};

const STYLES = {
  success: 'bg-success-600 text-white',
  error: 'bg-danger-600 text-white',
  warning: 'bg-warning-500 text-white',
  info: 'bg-brand-600 text-white',
};

export default function Toast({ message, type = 'success', onClose }) {
  const [exiting, setExiting] = useState(false);
  const Icon = ICONS[type] || CheckCircle;

  useEffect(() => {
    const timer = setTimeout(() => {
      setExiting(true);
      setTimeout(onClose, 250);
    }, 3500);
    return () => clearTimeout(timer);
  }, [onClose]);

  const handleClose = () => {
    setExiting(true);
    setTimeout(onClose, 250);
  };

  return (
    <div
      className={`flex items-center gap-3 px-5 py-3.5 rounded-2xl shadow-dropdown text-sm font-medium max-w-sm ${
        STYLES[type] || STYLES.success
      } ${exiting ? 'animate-toast-exit' : 'animate-toast-enter'}`}
    >
      <Icon className="w-5 h-5 flex-shrink-0" />
      <span className="flex-1">{message}</span>
      <button onClick={handleClose} className="ml-2 opacity-70 hover:opacity-100 transition-opacity">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
