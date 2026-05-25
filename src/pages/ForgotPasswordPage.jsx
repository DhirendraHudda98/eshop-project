import { useState } from 'react';
import { Mail, ArrowLeft, Package, Send } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { motion } from 'framer-motion';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import toast from 'react-hot-toast';

const forgotPasswordSchema = yup.object().shape({
  email: yup.string()
    .required('Email address is required')
    .email('Enter a valid email address')
});

export default function ForgotPasswordPage({ onNavigate }) {
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState('');

  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: yupResolver(forgotPasswordSchema),
    mode: 'onChange'
  });

  const onSubmit = async (data) => {
    setLoading(true);
    setSubmittedEmail(data.email);
    // Simulate API delay
    setTimeout(() => {
      setLoading(false);
      setSubmitted(true);
      toast.success('Password reset link sent to your email!');
    }, 1500);
  };

  return (
    <div className="min-h-screen bg-surface-50 dark:bg-surface-950 flex items-center justify-center px-4 py-16">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <button onClick={() => onNavigate('/')} className="inline-flex items-center justify-center w-14 h-14 bg-brand-600 rounded-2xl mb-4 shadow-btn">
            <Package className="w-7 h-7 text-white" />
          </button>
          <h1 className="text-2xl font-bold tracking-tight text-surface-900 dark:text-surface-100">Reset Password</h1>
          <p className="text-surface-500 dark:text-surface-400 mt-1 text-sm">We'll help you get back into your account</p>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-card p-6 sm:p-8"
        >
          {submitted ? (
            <div className="text-center space-y-4 py-4 animate-scale-in">
              <div className="w-12 h-12 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto border border-emerald-100 dark:border-emerald-900/50">
                <Send className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-surface-900 dark:text-white">Check your email</h3>
              <p className="text-sm text-surface-500 dark:text-surface-400 leading-relaxed">
                We have sent reset instructions to <span className="font-semibold text-surface-900 dark:text-white">{submittedEmail}</span>. Please check your inbox and spam folder.
              </p>
              <Button
                variant="ghost"
                onClick={() => onNavigate('/login')}
                className="inline-flex items-center gap-2 mt-4 font-semibold text-brand-600 dark:text-brand-400 hover:underline"
              >
                <ArrowLeft className="w-4 h-4" /> Back to Login
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
              <p className="text-sm text-surface-500 dark:text-surface-400 leading-relaxed">
                Enter your email address and we'll send you instructions to reset your password.
              </p>

              <div>
                <label className="block text-sm font-semibold text-surface-700 dark:text-surface-300 mb-1.5">Email address</label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-surface-400" />
                  <input
                    type="email"
                    {...register('email')}
                    placeholder="you@example.com"
                    className={`w-full pl-10 pr-4 py-3 border rounded-xl bg-white dark:bg-surface-800 text-sm text-surface-900 dark:text-surface-100 placeholder:text-surface-400 dark:placeholder:text-surface-500 focus:ring-2 focus:ring-brand-500 focus:border-brand-300 transition-all duration-200 ${
                      errors.email ? 'border-danger-500 focus:ring-danger-500/20' : 'border-surface-200 dark:border-surface-700'
                    }`}
                  />
                </div>
                {errors.email && (
                  <p className="text-xs text-danger-500 mt-1 font-semibold">{errors.email.message}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 bg-brand-600 text-white py-3 rounded-xl font-semibold text-sm hover:bg-brand-700 shadow-btn hover:shadow-btn-hover transition-all duration-200"
              >
                {loading ? (
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Sending link...
                  </span>
                ) : (
                  'Send Reset Link'
                )}
              </button>

              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="w-full flex items-center justify-center gap-2 text-surface-600 dark:text-surface-400 hover:text-surface-800 dark:hover:text-white py-2 text-xs font-semibold hover:underline transition-all duration-200"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Login
              </button>
            </form>
          )}
        </motion.div>
      </div>
    </div>
  );
}
