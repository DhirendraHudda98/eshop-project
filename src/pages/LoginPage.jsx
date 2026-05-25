import { useState } from 'react';
import {
  Eye, EyeOff, Package, LogIn, ArrowRight, ShieldCheck,
  KeyRound, Mail, AlertTriangle, Shield
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { isValidEmail } from '../lib/validation';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import LoginHeroSection from '../components/LoginHeroSection';
import OTPInput from '../components/OTPInput';

// ── Error Banner ──────────────────────────────────────────────────────────────
function ErrorBanner({ message, code }) {
  if (!message) return null;
  const isLocked = code === 'ACCOUNT_LOCKED';
  return (
    <motion.div
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex items-start gap-2.5 text-sm px-4 py-3 rounded-xl mb-4 bg-danger-50 dark:bg-danger-900/20 border border-danger-200 dark:border-danger-800 text-danger-700 dark:text-danger-400"
    >
      {isLocked ? <Shield className="w-4 h-4 flex-shrink-0 mt-0.5" /> : <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />}
      <span>{message}</span>
    </motion.div>
  );
}

// ── Main Component ─────────────────────────────────────────────────────────────
export default function LoginPage({ onNavigate }) {
  const { login, verify2FALogin } = useAuth();

  const [step, setStep] = useState('input'); // 'input' or 'mfa_verify'

  const [emailForm, setEmailForm] = useState({ email: '', password: '' });
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState('');
  const [loading, setLoading] = useState(false);

  // 2FA state
  const [preAuthToken, setPreAuthToken] = useState('');
  const [mfaCode, setMfaCode] = useState(['', '', '', '', '', '']);
  const [mfaError, setMfaError] = useState(false);

  const setErr = (msg, code = '') => { setError(msg); setErrorCode(code); };
  const clearErr = () => { setError(''); setErrorCode(''); };

  const handleEmailLoginSubmit = async (e) => {
    e.preventDefault();
    clearErr();
    const email = emailForm.email.trim().toLowerCase();
    if (!isValidEmail(email)) return setErr('Please enter a valid email address.');
    if (!emailForm.password) return setErr('Password is required.');

    setLoading(true);
    const result = await login(email, emailForm.password);
    setLoading(false);
    if (result.success) {
      if (result.requires2FA) { 
        setPreAuthToken(result.preAuthToken); 
        setStep('mfa_verify'); 
      } else { 
        toast.success('Signed in successfully!'); 
        if (result.role === 'admin') {
          onNavigate('/admin');
        } else {
          onNavigate('/');
        }
      }
    } else {
      setErr(result.message, result.code);
    }
  };

  const handleVerify2FASubmit = async (e) => {
    e.preventDefault();
    clearErr();
    const code = mfaCode.join('');
    if (code.length < 6) return setErr('Please enter the full 6-digit code.');

    toast.loading('Verifying security code…', { id: 'mfa-verify' });
    const result = await verify2FALogin(preAuthToken, code);
    if (result.success) {
      toast.success('Welcome back!', { id: 'mfa-verify' });
      if (result.role === 'admin') {
        onNavigate('/admin');
      } else {
        onNavigate('/');
      }
    } else {
      setMfaError(true);
      setTimeout(() => setMfaError(false), 600);
      toast.dismiss('mfa-verify');
      setErr(result.message, result.code);
    }
  };

  return (
    <div className="min-h-screen bg-surface-50 dark:bg-surface-955 flex">
      <LoginHeroSection />

      <div className="flex-1 flex items-center justify-center px-4 pt-16 pb-8">
        <div className="w-full max-w-md">
          <AnimatePresence mode="wait">

            {/* ── Step 1: Input (email & password) ─────────────────────────── */}
            {step === 'input' && (
              <motion.div key="input-stage"
                initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }} transition={{ duration: 0.25 }}>

                <div className="text-center lg:text-left mb-8">
                  <div className="lg:hidden inline-flex items-center justify-center w-14 h-14 bg-brand-600 rounded-2xl mb-4 shadow-btn">
                    <Package className="w-7 h-7 text-white" />
                  </div>
                  <h1 className="text-2xl font-bold tracking-tight text-surface-900 dark:text-surface-100">Welcome to EShop</h1>
                  <p className="text-surface-500 dark:text-surface-400 mt-1 text-sm">
                    Sign in with email and password to access your account
                  </p>
                </div>

                <div className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-card p-6 sm:p-8">

                  <ErrorBanner message={error} code={errorCode} />

                  <form onSubmit={handleEmailLoginSubmit} className="space-y-4">
                    <div>
                      <label className="block text-sm font-semibold text-surface-700 dark:text-surface-300 mb-1.5">Email Address</label>
                      <input type="email" value={emailForm.email}
                        onChange={(e) => setEmailForm({ ...emailForm, email: e.target.value })}
                        placeholder="name@example.com" required
                        className="w-full px-4 py-3 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-sm text-surface-900 dark:text-surface-100 placeholder:text-surface-400 focus:ring-2 focus:ring-brand-500 focus:border-brand-300 transition-all"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-surface-700 dark:text-surface-300 mb-1.5">Password</label>
                      <div className="relative">
                        <input type={showPass ? 'text' : 'password'} value={emailForm.password}
                          onChange={(e) => setEmailForm({ ...emailForm, password: e.target.value })}
                          placeholder="Min. 6 characters" required minLength={6}
                          className="w-full px-4 py-3 pr-11 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-sm text-surface-900 dark:text-surface-100 placeholder:text-surface-400 focus:ring-2 focus:ring-brand-500 focus:border-brand-300 transition-all"
                        />
                        <button type="button" onClick={() => setShowPass(!showPass)}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-surface-400 hover:text-surface-600 transition-colors">
                          {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" className="w-4 h-4 rounded border-surface-300 text-brand-600 focus:ring-brand-500" />
                        <span className="text-xs text-surface-500 dark:text-surface-400">Remember me</span>
                      </label>
                      <button type="button" onClick={() => onNavigate('/forgot-password')}
                        className="text-xs text-brand-600 dark:text-brand-400 hover:underline">Forgot Password?</button>
                    </div>
                    <button type="submit" disabled={loading}
                      className="w-full flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 text-white py-3 rounded-xl font-semibold text-sm shadow-btn hover:shadow-btn-hover hover:-translate-y-px transition-all active:scale-[0.98] disabled:opacity-60">
                      {loading ? <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Signing in…</> : <><LogIn className="w-4 h-4" /> Sign In</>}
                    </button>
                  </form>

                  <div className="mt-6 flex items-center gap-3">
                    <div className="flex-1 h-px bg-surface-200 dark:bg-surface-700" />
                    <span className="text-[10px] text-surface-400 font-semibold tracking-wider">NEW CUSTOMER?</span>
                    <div className="flex-1 h-px bg-surface-200 dark:bg-surface-700" />
                  </div>
                  <p className="text-center text-sm text-surface-500 dark:text-surface-400 mt-4">
                    Don't have an account?{' '}
                    <button onClick={() => onNavigate('/register')}
                      className="text-brand-600 dark:text-brand-400 font-bold hover:underline inline-flex items-center gap-1">
                      Create account <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </p>
                </div>
              </motion.div>
            )}

            {/* ── Step 2: 2FA Verify ──────────────────────────────────────── */}
            {step === 'mfa_verify' && (
              <motion.div key="2fa-verify-stage"
                initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }} transition={{ duration: 0.25 }}>

                <div className="text-center mb-8">
                  <div className="inline-flex items-center justify-center w-14 h-14 bg-brand-50 dark:bg-brand-900/30 rounded-2xl mb-4 border border-brand-100 dark:border-brand-900/50">
                    <ShieldCheck className="w-7 h-7 text-brand-600 dark:text-brand-400" />
                  </div>
                  <h1 className="text-2xl font-bold tracking-tight text-surface-900 dark:text-surface-100">Security Verification</h1>
                  <p className="text-surface-500 dark:text-surface-400 mt-1.5 text-sm">
                    Enter the 6-digit code from your authenticator app.
                  </p>
                </div>

                <div className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-card p-6 sm:p-8">
                  <ErrorBanner message={error} code={errorCode} />

                  <form onSubmit={handleVerify2FASubmit} className="space-y-6">
                    <OTPInput
                      id="mfa-otp"
                      value={mfaCode}
                      onChange={setMfaCode}
                      error={mfaError}
                      disabled={loading}
                    />

                    <button type="submit" disabled={loading || mfaCode.join('').length < 6}
                      className="w-full flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 text-white py-3 rounded-xl font-semibold text-sm shadow-btn hover:shadow-btn-hover transition-all active:scale-[0.98] disabled:opacity-60">
                      {loading
                        ? <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Verifying…</>
                        : <><KeyRound className="w-4 h-4" /> Verify & Continue</>}
                    </button>

                    <button type="button"
                      onClick={() => { setStep('input'); setPreAuthToken(''); clearErr(); setMfaCode(['','','','','','']); }}
                      className="w-full text-xs text-surface-500 dark:text-surface-400 hover:text-surface-800 dark:hover:text-white transition-colors text-center">
                      ← Back to sign in
                    </button>
                  </form>
                </div>
              </motion.div>
            )}

          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
