export default function LoadingSpinner({ size = 'md', text = '' }) {
  const sizes = { sm: 'w-4 h-4', md: 'w-8 h-8', lg: 'w-12 h-12' };
  return (
    <div className="flex flex-col items-center justify-center gap-3">
      <div className={`${sizes[size]} border-[3px] border-surface-200 dark:border-surface-700 border-t-brand-600 rounded-full animate-spin`} />
      {text && <p className="text-sm text-surface-500 dark:text-surface-400 font-medium">{text}</p>}
    </div>
  );
}
