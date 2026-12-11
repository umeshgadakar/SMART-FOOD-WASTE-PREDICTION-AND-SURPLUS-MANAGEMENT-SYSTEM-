import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Leaf } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Button from '../components/Button';
import Input from '../components/Input';
import OrnamentalDivider from '../components/OrnamentalDivider';
import BotanicalBackground from '../components/BotanicalBackground';

export default function LoginPage() {
  const [mode, setMode] = useState('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('staff@freshplate.in');
  const [password, setPassword] = useState('password123');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const { login, register } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const validate = () => {
    const next = {};
    if (mode === 'register' && fullName.trim().length < 2) {
      next.fullName = 'Please enter your full name.';
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = 'Enter a valid email address.';
    }
    if (!password || password.length < 6) {
      next.password = 'Password must be at least 6 characters.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    try {
      if (mode === 'login') {
        const loggedUser = await login({ email, password });
        showToast(`Welcome back, ${loggedUser.fullName || loggedUser.name}!`, 'success');
      } else {
        const newUser = await register({ fullName, email, password });
        showToast(`Account created for ${newUser.fullName || newUser.name}.`, 'success');
      }
      navigate('/', { replace: true });
    } catch (err) {
      const msg = err.message || 'Authentication failed.';
      showToast(msg, 'error');
      const nextErrs = { form: msg };
      if (err.field) {
        nextErrs[err.field] = msg;
      }
      setErrors(nextErrs);
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoRole) => {
    setMode('login');
    setEmail(demoRole === 'manager' ? 'manager@freshplate.in' : 'staff@freshplate.in');
    setPassword('password123');
    setErrors({});
  };

  return (
    <div className="relative flex min-h-screen flex-col bg-cream dark:bg-surface-dark">
      <BotanicalBackground />

      <div className="relative z-10 flex h-8 items-center justify-center bg-maroon px-4 text-center text-[11px] font-medium uppercase tracking-[0.2em] text-cream">
        FreshPlate · Smart Campus Kitchen Surplus System
      </div>

      <div className="relative z-10 flex flex-1 items-center justify-center px-4 py-10">
        <div className="animate-fade-up w-full max-w-md rounded-2xl border border-copper/30 bg-cream-card p-6 shadow-card dark:border-copper/20 dark:bg-surface-darkCard sm:p-8">
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-copper/40 bg-maroon text-cream shadow-soft">
              <Leaf className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="eyebrow-label mb-1">Welcome Back</p>
            <h1 className="font-display text-[34px] font-semibold leading-[1.15] text-maroon-heading dark:text-cream">
              FreshPlate
            </h1>
            <p className="mt-1.5 text-[15px] text-ink-muted dark:text-ink-muted">
              Smart food waste prediction &amp; kitchen surplus management
            </p>
          </div>

          <div className="mb-6 grid grid-cols-2 rounded-full border border-copper/25 bg-cream p-1 dark:border-copper/20 dark:bg-surface-darkElevated">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrors({});
              }}
              className={`min-h-[42px] rounded-full text-[12px] font-semibold uppercase tracking-[0.14em] transition-all ${
                mode === 'login'
                  ? 'bg-maroon text-cream shadow-sm'
                  : 'text-ink-muted hover:text-maroon dark:text-ink-muted'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrors({});
              }}
              className={`min-h-[42px] rounded-full text-[12px] font-semibold uppercase tracking-[0.14em] transition-all ${
                mode === 'register'
                  ? 'bg-maroon text-cream shadow-sm'
                  : 'text-ink-muted hover:text-maroon dark:text-ink-muted'
              }`}
            >
              Register
            </button>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {mode === 'register' && (
              <Input
                label="Full Name"
                placeholder="e.g. Rohan Kulkarni"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                error={errors.fullName}
                required
              />
            )}

            <Input
              label="Email Address"
              type="email"
              placeholder="you@canteen.in"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={errors.email}
              autoComplete="email"
              required
            />

            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              placeholder="Minimum 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errors.password}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              required
              rightElement={
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="flex h-10 w-10 items-center justify-center rounded-full text-ink-muted hover:text-maroon dark:text-ink-muted dark:hover:text-cream"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              }
            />

            {errors.form && (
              <p
                className="rounded-xl border border-status-expired/30 bg-status-expired/10 px-3.5 py-2.5 text-[13px] font-medium text-status-expired"
                role="alert"
              >
                {errors.form}
              </p>
            )}

            <Button type="submit" loading={submitting} className="w-full" size="lg">
              {mode === 'login' ? 'Sign In to FreshPlate' : 'Create Account'}
            </Button>
          </form>

          <OrnamentalDivider className="mt-5" />

          <div className="pt-1">
            <p className="mb-2.5 text-center text-[13px] font-medium text-ink-muted dark:text-ink-muted">
              Demo Accounts (password: password123)
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => fillDemo('staff')}
              >
                Staff Demo
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => fillDemo('manager')}
              >
                Manager Demo
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
