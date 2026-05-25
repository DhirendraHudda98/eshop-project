import { useState } from 'react';
import { Eye, EyeOff, Package, UserPlus, ArrowRight, Check } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { motion } from 'framer-motion';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import toast from 'react-hot-toast';

// Yup Schema definition for strict form validation
const registerSchema = yup.object().shape({
  name: yup.string()
    .required('Full name is required')
    .min(2, 'Name must be at least 2 characters')
    .max(100, 'Name must be under 100 characters')
    .matches(/^[A-Za-z\s]+$/, 'Name must contain only letters and spaces'),
  email: yup.string()
    .required('Email address is required')
    .email('Enter a valid email address'),
  phone: yup.string()
    .optional()
    .nullable()
    .transform((value) => (value === '' ? null : value))
    .test('is-10-digits', 'Phone number must be exactly 10 digits', (value) => {
      if (!value) return true; // optional
      return /^\d{10}$/.test(value);
    }),
  password: yup.string()
    .required('Password is required')
    .min(6, 'Password must be at least 6 characters'),
  confirm: yup.string()
    .required('Please confirm your password')
    .oneOf([yup.ref('password')], 'Passwords must match')
});

export default function RegisterPage({ onNavigate }) {
  const { register: registerUser, loading } = useAuth();
  const [showPass, setShowPass] = useState(false);
  const [apiError, setApiError] = useState('');

  const { register, handleSubmit, watch, formState: { errors, isValid } } = useForm({
    resolver: yupResolver(registerSchema),
    mode: 'onChange',
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      password: '',
      confirm: ''
    }
  });

  // Real-time password strength analyzer
  const passwordValue = watch('password', '');
  const passwordStrength = (pwd) => {
    if (!pwd) return 0;
    let score = 0;
    if (pwd.length >= 6) score++;
    if (pwd.length >= 10) score++;
    if (/[A-Z]/.test(pwd)) score++;
    if (/[0-9]/.test(pwd)) score++;
    if (/[^A-Za-z0-9]/.test(pwd)) score++;
    return score;
  };

  const strength = passwordStrength(passwordValue);
  const strengthLabel = ['', 'Weak', 'Fair', 'Good', 'Strong', 'Very Strong'][strength];
  const strengthColor = ['', 'bg-danger-500', 'bg-warning-500', 'bg-warning-500', 'bg-success-500', 'bg-success-600'][strength];

  const onSubmit = async (data) => {
    setApiError('');
    try {
      const formattedPhone = data.phone ? `+91${data.phone.trim()}` : undefined;
      const result = await registerUser(data.name, data.email, data.password, formattedPhone);
      if (result.success) {
        toast.success('Account created successfully!');
        onNavigate('/');
      } else {
        setApiError(result.message || 'An error occurred during registration.');
        toast.error(result.message || 'Registration failed');
      }
    } catch (err) {
      setApiError('An unexpected server error occurred.');
      toast.error('Registration failed');
    }
  };

  return (
    <div className="min-h-screen bg-surface-50 dark:bg-surface-955 flex">
      {/* Left decorative panel */}
      <div className="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-brand-600 to-brand-800 relative overflow-hidden items-center justify-center">
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV4ZW5kb2QiPjxnIGZpbGw9IiNmZmYiIGZpbGwtb3BhY2l0eT0iMC4wNSI+PGNpcmNsZSBjeD0iMzAiIGN5PSIzMCIgcj0iMiIvPjwvZz48L2c+PC9zdmc+')] opacity-40" />
        <div className="relative text-center px-12 max-w-md">
          <div className="w-20 h-20 bg-white/10 rounded-3xl flex items-center justify-center mx-auto mb-8 backdrop-blur-sm border border-white/20 shadow-card">
            <Package className="w-10 h-10 text-white" />
          </div>
          <h2 className="text-3xl font-bold tracking-tight text-white mb-4">Join EShop Today</h2>
          <p className="text-brand-100 text-lg leading-relaxed">Create your account and get access to exclusive deals, fast delivery, and a seamless shopping experience.</p>
          <div className="mt-8 space-y-3 text-left">
            {[
              'Track orders in real-time',
              'Save products to your wishlist',
              'Get exclusive member-only deals',
              'Faster checkout experience',
            ].map((benefit) => (
              <div key={benefit} className="flex items-center gap-3 text-white/80">
                <div className="w-5 h-5 bg-white/20 rounded-full flex items-center justify-center flex-shrink-0">
                  <Check className="w-3 h-3 text-white" />
                </div>
                <span className="text-sm">{benefit}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right form panel */}
      <div className="flex-1 flex items-center justify-center px-4 pt-16 pb-8">
        <div className="w-full max-w-md animate-fade-in-up">
          <div className="lg:hidden text-center mb-8">
            <div className="inline-flex items-center justify-center w-14 h-14 bg-brand-600 rounded-2xl mb-4 shadow-btn">
              <Package className="w-7 h-7 text-white" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-surface-900 dark:text-surface-100">Create account</h1>
            <p className="text-surface-500 dark:text-surface-400 mt-1 text-sm">Join EShop and start shopping today</p>
          </div>

          <div className="hidden lg:block mb-8">
            <h1 className="text-2xl font-bold tracking-tight text-surface-900 dark:text-surface-100">Create account</h1>
            <p className="text-surface-500 dark:text-surface-400 mt-1 text-sm">Fill in your details to get started</p>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-card p-6 sm:p-8"
          >
            {apiError && (
              <div className="bg-danger-50 dark:bg-danger-900/20 border border-danger-200 dark:border-danger-800 text-danger-700 dark:text-danger-400 text-sm px-4 py-3 rounded-xl mb-5 animate-scale-in">
                {apiError}
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-surface-700 dark:text-surface-300 mb-1.5">Full name</label>
                <input
                  type="text"
                  {...register('name')}
                  placeholder="Rahul Sharma"
                  className={`w-full px-4 py-3 border rounded-xl bg-white dark:bg-surface-800 text-sm text-surface-900 dark:text-surface-100 placeholder:text-surface-400 dark:placeholder:text-surface-500 focus:ring-2 focus:ring-brand-500 focus:border-brand-300 transition-all duration-200 ${
                    errors.name ? 'border-danger-500 focus:ring-danger-500/20' : 'border-surface-200 dark:border-surface-700'
                  }`}
                />
                {errors.name && (
                  <p className="text-xs text-danger-500 mt-1 font-semibold">{errors.name.message}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-semibold text-surface-700 dark:text-surface-300 mb-1.5">Email address</label>
                <input
                  type="email"
                  {...register('email')}
                  placeholder="rahul@example.com"
                  className={`w-full px-4 py-3 border rounded-xl bg-white dark:bg-surface-800 text-sm text-surface-900 dark:text-surface-100 placeholder:text-surface-400 dark:placeholder:text-surface-500 focus:ring-2 focus:ring-brand-500 focus:border-brand-300 transition-all duration-200 ${
                    errors.email ? 'border-danger-500 focus:ring-danger-500/20' : 'border-surface-200 dark:border-surface-700'
                  }`}
                />
                {errors.email && (
                  <p className="text-xs text-danger-500 mt-1 font-semibold">{errors.email.message}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-semibold text-surface-700 dark:text-surface-300 mb-1.5">Phone number (Optional)</label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-surface-400 dark:text-surface-500 text-sm font-semibold">+91</span>
                  <input
                    type="tel"
                    {...register('phone')}
                    placeholder="9876543210"
                    maxLength={10}
                    className={`w-full pl-14 pr-4 py-3 border rounded-xl bg-white dark:bg-surface-800 text-sm text-surface-900 dark:text-surface-100 placeholder:text-surface-400 dark:placeholder:text-surface-500 focus:ring-2 focus:ring-brand-500 focus:border-brand-300 transition-all duration-200 ${
                      errors.phone ? 'border-danger-500 focus:ring-danger-500/20' : 'border-surface-200 dark:border-surface-700'
                    }`}
                  />
                </div>
                {errors.phone && (
                  <p className="text-xs text-danger-500 mt-1 font-semibold">{errors.phone.message}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-semibold text-surface-700 dark:text-surface-300 mb-1.5">Password</label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    {...register('password')}
                    placeholder="Min. 6 characters"
                    className={`w-full px-4 py-3 pr-11 border rounded-xl bg-white dark:bg-surface-800 text-sm text-surface-900 dark:text-surface-100 placeholder:text-surface-400 dark:placeholder:text-surface-500 focus:ring-2 focus:ring-brand-500 focus:border-brand-300 transition-all duration-200 ${
                      errors.password ? 'border-danger-500 focus:ring-danger-500/20' : 'border-surface-200 dark:border-surface-700'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(!showPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-surface-400 dark:text-surface-500 hover:text-surface-600 dark:hover:text-surface-300 transition-all duration-200"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {errors.password && (
                  <p className="text-xs text-danger-500 mt-1 font-semibold">{errors.password.message}</p>
                )}
                {passwordValue && (
                  <div className="mt-2.5">
                    <div className="flex gap-1.5">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <div key={i} className={`h-1 flex-1 rounded-full transition-colors duration-300 ${i < strength ? strengthColor : 'bg-surface-200 dark:bg-surface-700'}`} />
                      ))}
                    </div>
                    <p className={`text-xs mt-1.5 font-semibold ${strength <= 1 ? 'text-danger-500' : strength <= 2 ? 'text-warning-500' : strength <= 3 ? 'text-warning-600' : 'text-success-600 dark:text-success-500'}`}>{strengthLabel}</p>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-sm font-semibold text-surface-700 dark:text-surface-300 mb-1.5">Confirm password</label>
                <input
                  type={showPass ? 'text' : 'password'}
                  {...register('confirm')}
                  placeholder="Repeat your password"
                  className={`w-full px-4 py-3 border rounded-xl bg-white dark:bg-surface-800 text-sm text-surface-900 dark:text-surface-100 placeholder:text-surface-400 dark:placeholder:text-surface-500 focus:ring-2 focus:ring-brand-500 focus:border-brand-300 transition-all duration-200 ${
                    errors.confirm ? 'border-danger-500 focus:ring-danger-500/20' : 'border-surface-200 dark:border-surface-700'
                  }`}
                />
                {errors.confirm && (
                  <p className="text-xs text-danger-500 mt-1 font-semibold">{errors.confirm.message}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 bg-brand-600 text-white py-3 rounded-xl font-semibold text-sm hover:bg-brand-700 shadow-btn hover:shadow-btn-hover hover:-translate-y-px transition-all duration-200 active:scale-[0.97] disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:translate-y-0 mt-2"
              >
                {loading ? (
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Creating account...
                  </span>
                ) : (
                  <><UserPlus className="w-4 h-4" /> Create Account</>
                )}
              </button>
            </form>

            <p className="text-center text-sm text-surface-500 dark:text-surface-400 mt-6">
              Already have an account?{' '}
              <button onClick={() => onNavigate('/login')} className="text-brand-600 dark:text-brand-400 font-semibold hover:underline inline-flex items-center gap-1 transition-all duration-200">
                Sign in <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </p>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
