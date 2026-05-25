import { createContext, useContext, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';

const SheetContext = createContext(null);

export function Sheet({ open, onOpenChange, children }) {
  // Prevent background scrolling when sheet is open
  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  return (
    <SheetContext.Provider value={{ open, onOpenChange }}>
      {children}
    </SheetContext.Provider>
  );
}

export function SheetTrigger({ children, asChild }) {
  const { open, onOpenChange } = useContext(SheetContext);

  if (asChild) {
    // Clone child to inject onClick trigger
    const child = Array.isArray(children) ? children[0] : children;
    return (
      <child.type
        {...child.props}
        onClick={(e) => {
          if (child.props.onClick) child.props.onClick(e);
          onOpenChange(!open);
        }}
      />
    );
  }

  return (
    <button onClick={() => onOpenChange(!open)}>
      {children}
    </button>
  );
}

export function SheetContent({ children, side = 'left' }) {
  const { open, onOpenChange } = useContext(SheetContext);

  const slideVariants = {
    hidden: { x: side === 'left' ? '-100%' : '100%' },
    visible: { x: 0 },
    exit: { x: side === 'left' ? '-100%' : '100%' },
  };

  const backdropVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1 },
    exit: { opacity: 0 },
  };

  const transition = { type: 'spring', damping: 28, stiffness: 260 };

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex">
          {/* Backdrop */}
          <motion.div
            initial="hidden"
            animate="visible"
            exit="exit"
            variants={backdropVariants}
            onClick={() => onOpenChange(false)}
            className="fixed inset-0 bg-black/40 backdrop-blur-[2px]"
          />

          {/* Drawer content */}
          <motion.div
            initial="hidden"
            animate="visible"
            exit="exit"
            variants={slideVariants}
            transition={transition}
            className={`fixed top-0 bottom-0 z-50 w-full max-w-sm bg-white dark:bg-surface-900 border-r border-surface-200 dark:border-surface-800 p-6 shadow-2xl flex flex-col ${
              side === 'left' ? 'left-0' : 'right-0'
            }`}
          >
            {/* Close Button */}
            <button
              onClick={() => onOpenChange(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-surface-400 hover:text-surface-600 dark:hover:text-white hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}

export function SheetHeader({ children }) {
  return (
    <div className="mb-6 flex flex-col gap-1.5 text-left border-b border-surface-100 dark:border-surface-800 pb-4">
      {children}
    </div>
  );
}

export function SheetTitle({ children }) {
  return (
    <h2 className="text-lg font-bold text-surface-900 dark:text-white">
      {children}
    </h2>
  );
}

export function SheetBody({ children, className = '' }) {
  return (
    <div className={`flex-1 overflow-y-auto pr-1 ${className}`}>
      {children}
    </div>
  );
}
