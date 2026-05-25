import { useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

/**
 * OTPInput — Premium animated 6-digit OTP input component.
 *
 * Features:
 *  - Auto-focus progression on digit entry
 *  - Backspace moves focus backwards
 *  - Paste support (paste 6 digits fills all boxes)
 *  - Shake animation on error state
 *  - Visual states: idle → filled → success → error
 *  - ARIA accessible
 *
 * @param {string[]}  value       - Array of 6 digit strings
 * @param {Function}  onChange    - Called with updated array on change
 * @param {boolean}   error       - Trigger red + shake animation
 * @param {boolean}   success     - Trigger green check state
 * @param {boolean}   disabled    - Disable all inputs
 * @param {string}    id          - Base ID for ARIA (will be suffixed with index)
 */
export default function OTPInput({
  value = ['', '', '', '', '', ''],
  onChange,
  error = false,
  success = false,
  disabled = false,
  id = 'otp',
}) {
  const inputRefs = [
    useRef(null), useRef(null), useRef(null),
    useRef(null), useRef(null), useRef(null),
  ];

  // Auto-focus first empty box when mounted
  useEffect(() => {
    const firstEmpty = value.findIndex((v) => !v);
    const targetIdx = firstEmpty === -1 ? 5 : firstEmpty;
    inputRefs[targetIdx]?.current?.focus();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleChange = useCallback((index, rawValue) => {
    // Only accept digits
    const digit = rawValue.replace(/\D/g, '').slice(-1);
    const newValue = [...value];
    newValue[index] = digit;
    onChange(newValue);

    // Auto-advance focus
    if (digit && index < 5) {
      inputRefs[index + 1]?.current?.focus();
    }
  }, [value, onChange]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleKeyDown = useCallback((index, e) => {
    if (e.key === 'Backspace') {
      if (value[index]) {
        // Clear current box
        const newValue = [...value];
        newValue[index] = '';
        onChange(newValue);
      } else if (index > 0) {
        // Move focus backwards and clear that box
        inputRefs[index - 1]?.current?.focus();
        const newValue = [...value];
        newValue[index - 1] = '';
        onChange(newValue);
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      inputRefs[index - 1]?.current?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault();
      inputRefs[index + 1]?.current?.focus();
    } else if (e.key === 'Enter') {
      // Submit the parent form on Enter in last box
      if (index === 5) {
        const form = inputRefs[5]?.current?.closest('form');
        if (form) form.requestSubmit();
      }
    }
  }, [value, onChange]); // eslint-disable-line react-hooks/exhaustive-deps

  const handlePaste = useCallback((e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').trim().replace(/\D/g, '');
    if (pasted.length >= 6) {
      const newValue = pasted.slice(0, 6).split('');
      onChange(newValue);
      // Focus last box after paste
      inputRefs[5]?.current?.focus();
    }
  }, [onChange]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Box style states ──────────────────────────────────────────────────────

  const getBoxStyle = (index) => {
    const isFilled  = !!value[index];
    const baseClasses =
      'w-11 h-14 sm:w-13 sm:h-16 text-center text-xl font-bold rounded-xl border-2 transition-all duration-150 outline-none focus:scale-105 select-none bg-white dark:bg-surface-800 caret-transparent';

    if (disabled) {
      return `${baseClasses} border-surface-200 dark:border-surface-700 text-surface-400 dark:text-surface-500 cursor-not-allowed`;
    }
    if (success) {
      return `${baseClasses} border-emerald-400 dark:border-emerald-500 text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/20`;
    }
    if (error) {
      return `${baseClasses} border-danger-400 dark:border-danger-500 text-danger-600 dark:text-danger-400 bg-danger-50 dark:bg-danger-950/20`;
    }
    if (isFilled) {
      return `${baseClasses} border-brand-500 dark:border-brand-400 text-surface-900 dark:text-surface-100 shadow-sm`;
    }
    return `${baseClasses} border-surface-300 dark:border-surface-600 text-surface-900 dark:text-surface-100 focus:border-brand-400 dark:focus:border-brand-500 focus:shadow-ring`;
  };

  return (
    <motion.div
      className="flex items-center gap-2 sm:gap-3 justify-center"
      // Shake animation on error
      animate={error ? { x: [0, -8, 8, -8, 8, -4, 4, 0] } : { x: 0 }}
      transition={{ duration: 0.5, ease: 'easeInOut' }}
      role="group"
      aria-label="OTP input"
    >
      {value.map((digit, index) => (
        <input
          key={index}
          ref={inputRefs[index]}
          id={`${id}-${index}`}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={1}
          value={digit}
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          aria-label={`OTP digit ${index + 1} of 6`}
          disabled={disabled}
          className={getBoxStyle(index)}
          onChange={(e) => handleChange(index, e.target.value)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onPaste={handlePaste}
          onFocus={(e) => e.target.select()}
        />
      ))}
    </motion.div>
  );
}
