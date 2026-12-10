import { useState, type FormEvent } from 'react';
import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, Mail, MapPinned, School, Timer } from 'lucide-react';
import { errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { BrandMark } from '../components/layout/BrandMark';
import { Button } from '../components/ui/Button';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState('admin@lunchboxvizag.in');
  const [password, setPassword] = useState('admin123');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    if (!EMAIL_RE.test(email.trim())) return setError('Enter a valid email address.');
    if (!password) return setError('Enter your password.');
    setError(null);
    setLoading(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      setError(errorMessage(err));
      setLoading(false);
    }
  };

  return (
    <div className="login">
      <section className="login__brand">
        <div className="login__brand-top">
          <BrandMark size={48} />
          <div>
            <div className="login__brand-name">Lunch Box Vizag</div>
            <div className="login__brand-sub">Operations Console</div>
          </div>
        </div>

        <div className="login__hero">
          <h1>
            Every lunch box, <span>on time</span> — from home kitchen to classroom.
          </h1>
          <p>Batch school deliveries, assign partners and follow every trip live.</p>
        </div>

        <LoginIllustration />

        <ul className="login__features">
          <li>
            <span><School size={18} /></span> School-wise batch assignment
          </li>
          <li>
            <span><MapPinned size={18} /></span> Live partner tracking
          </li>
          <li>
            <span><Timer size={18} /></span> Instant new-order alerts
          </li>
        </ul>
      </section>

      <section className="login__form-side">
        <form className="login__card" onSubmit={submit} noValidate>
          <div className="login__mobile-brand">
            <BrandMark size={40} />
            <span>Lunch Box Vizag</span>
          </div>
          <h2>Welcome back</h2>
          <p className="login__lead">Sign in with your admin account to continue.</p>

          {error && (
            <div className="alert alert--error" role="alert">
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
          )}

          <label className="field">
            <span className="field__label">Email address</span>
            <div className="input-icon">
              <Mail size={18} />
              <input
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@lunchboxvizag.in"
                autoFocus
              />
            </div>
          </label>

          <label className="field">
            <span className="field__label">Password</span>
            <div className="input-icon">
              <Lock size={18} />
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
              />
              <button
                type="button"
                className="input-icon__toggle"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </label>

          <Button type="submit" variant="accent" size="lg" block loading={loading}>
            {loading ? 'Signing in…' : 'Sign in'}
            {!loading && <ArrowRight size={18} className="login__arrow" />}
          </Button>

          <p className="login__foot">Protected area · Authorised Lunch Box Vizag staff only</p>
        </form>
      </section>
    </div>
  );
}

function LoginIllustration() {
  return (
    <svg className="login__illustration" viewBox="0 0 420 220" aria-hidden="true">
      <defs>
        <linearGradient id="routeGrad" x1="0" x2="1">
          <stop offset="0%" stopColor="#F97316" stopOpacity="0.2" />
          <stop offset="100%" stopColor="#F97316" />
        </linearGradient>
      </defs>
      <rect x="10" y="120" width="70" height="80" rx="10" fill="#2d3062" />
      <rect x="90" y="95" width="56" height="105" rx="10" fill="#2a2d5c" />
      <rect x="300" y="105" width="60" height="95" rx="10" fill="#2a2d5c" />
      <rect x="368" y="130" width="44" height="70" rx="10" fill="#2d3062" />
      <path d="M318 70 L352 50 L386 70 Z" fill="#F97316" />
      <rect x="324" y="70" width="56" height="40" rx="4" fill="#fff" />
      <rect x="346" y="88" width="12" height="22" rx="2" fill="#22244A" />
      <rect x="330" y="78" width="10" height="8" rx="2" fill="#fdba74" />
      <rect x="364" y="78" width="10" height="8" rx="2" fill="#fdba74" />
      <path d="M22 96 L50 74 L78 96 Z" fill="#fff" opacity="0.9" />
      <rect x="28" y="96" width="44" height="30" rx="3" fill="#fff" opacity="0.9" />
      <rect x="44" y="106" width="12" height="20" rx="2" fill="#F97316" />
      <path
        d="M60 150 C 130 150, 140 60, 210 90 S 300 160, 350 120"
        fill="none"
        stroke="url(#routeGrad)"
        strokeWidth="4"
        strokeDasharray="10 9"
        strokeLinecap="round"
        className="login__route"
      />
      <circle cx="60" cy="150" r="7" fill="#fff" />
      <circle cx="350" cy="120" r="7" fill="#F97316" />
      <g className="login__scooter">
        <circle cx="190" cy="118" r="11" fill="none" stroke="#fff" strokeWidth="4" />
        <circle cx="236" cy="118" r="11" fill="none" stroke="#fff" strokeWidth="4" />
        <path d="M186 104 h40 l12 14 h-58 z" fill="#F97316" />
        <rect x="196" y="78" width="30" height="22" rx="5" fill="#fff" />
        <rect x="193" y="72" width="36" height="8" rx="4" fill="#F97316" />
        <path d="M232 104 l8 -24 h8" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" />
      </g>
    </svg>
  );
}
