import { forwardRef } from 'react';

export const Badge = forwardRef(({
  children,
  className = '',
  variant = 'default',
  ...props
}, ref) => {
  const baseStyle = 'inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider transition-colors';

  const variants = {
    default: 'bg-brand-100 dark:bg-brand-900/30 text-brand-700 dark:text-brand-400',
    secondary: 'bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-300',
    outline: 'border border-surface-200 dark:border-surface-700 text-surface-600 dark:text-surface-400',
    success: 'bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-400 border border-emerald-100/30',
    danger: 'bg-red-50 dark:bg-red-950/20 text-red-700 dark:text-red-400 border border-red-100/30',
    warning: 'bg-amber-50 dark:bg-amber-950/20 text-amber-700 dark:text-amber-400 border border-amber-100/30',
  };

  return (
    <span
      ref={ref}
      className={`${baseStyle} ${variants[variant] || variants.default} ${className}`}
      {...props}
    >
      {children}
    </span>
  );
});

Badge.displayName = 'Badge';
export default Badge;
