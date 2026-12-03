import { useEffect, useState } from 'react';
import {
  loginAdmin,
  loginUser,
  registerPartner,
  requestPasswordReset,
  setStoredToken,
  type AuthSessionResponse,
} from '../api';
import type { UserRole } from '../types';
import { BrandMark } from './BrandMark';

interface AuthOnboardingModalProps {
  open: boolean;
  initialMode: 'login' | 'register' | 'admin';
  initialRole?: Exclude<UserRole, 'admin'>;
  onClose: () => void;
  onAuthenticated: (session: AuthSessionResponse) => void;
}

const LAHORE_ZONES = [
  'Gulberg III',
  'MM Alam Road',
  'Mall Road',
  'DHA Phase 5',
  'Model Town',
  'Johar Town',
  'Shadman',
  'Faisal Town',
  'Bahria Town',
  'Wapda Town',
];

export function AuthOnboardingModal({
  open,
  initialMode,
  initialRole = 'donor',
  onClose,
  onAuthenticated,
}: AuthOnboardingModalProps) {
  const [mode, setMode] = useState<'login' | 'register' | 'forgot' | 'admin'>(initialMode);
  const [regRole, setRegRole] = useState<'donor' | 'ngo' | 'volunteer'>(initialRole);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [orgName, setOrgName] = useState('');
  const [city, setCity] = useState('Lahore');
  const [zone, setZone] = useState('Gulberg III');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [businessType, setBusinessType] = useState('Restaurant');
  const [dailyCapacityKg, setDailyCapacityKg] = useState('120');
  const [coldChainAvailable, setColdChainAvailable] = useState(true);
  const [vehicleType, setVehicleType] = useState<'motorbike' | 'car' | 'van' | 'bicycle'>('motorbike');
  const [carryingCapacityKg, setCarryingCapacityKg] = useState('25');
  const [hasInsulatedBox, setHasInsulatedBox] = useState(true);
  const [adminAccessCode, setAdminAccessCode] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setRegRole(initialRole);
      setError(null);
      setNotice(null);
    }
  }, [open, initialMode, initialRole]);

  if (!open) return null;

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const session = await loginUser({ email, password });
      setStoredToken(session.token);
      onAuthenticated(session);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setSubmitting(true);
    try {
      const session = await registerPartner({
        fullName,
        email,
        password,
        role: regRole,
        orgName: regRole === 'volunteer' ? fullName : orgName || fullName,
        city,
        zone,
        address,
        phone,
        businessType: regRole === 'donor' ? businessType : undefined,
        dailyCapacityKg: regRole === 'ngo' ? Number(dailyCapacityKg) : undefined,
        coldChainAvailable: regRole === 'ngo' ? coldChainAvailable : undefined,
        vehicleType: regRole === 'volunteer' ? vehicleType : undefined,
        carryingCapacityKg: regRole === 'volunteer' ? Number(carryingCapacityKg) : undefined,
        hasInsulatedBox: regRole === 'volunteer' ? hasInsulatedBox : undefined,
      });
      setStoredToken(session.token);
      onAuthenticated(session);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAdminLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const session = await loginAdmin({
        email,
        password,
        accessCode: adminAccessCode,
      });
      setStoredToken(session.token);
      onAuthenticated(session);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Administrator sign in failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotPassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const res = await requestPasswordReset(email);
      setNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-deep-charcoal/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-dialog-title"
    >
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-light-outline-variant flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <BrandMark size={24} />
            <h2 id="auth-dialog-title" className="font-headline text-headline-sm text-light-on-surface">
              {mode === 'login' && 'Sign In to RescuePlate AI'}
              {mode === 'register' && 'Register Partner Account'}
              {mode === 'forgot' && 'Reset Password'}
              {mode === 'admin' && 'Authorized Administrator Access'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded hover:bg-light-surface-container-low text-light-on-surface-variant"
            aria-label="Close dialog"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        {mode !== 'admin' && mode !== 'forgot' && (
          <div className="px-6 pt-3 border-b border-light-outline-variant flex gap-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`pb-3 font-label text-label-lg border-b-2 transition-colors ${
                mode === 'login'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`pb-3 font-label text-label-lg border-b-2 transition-colors ${
                mode === 'register'
                  ? 'border-light-primary text-light-primary'
                  : 'border-transparent text-light-on-surface-variant'
              }`}
            >
              Create Account
            </button>
          </div>
        )}

        <div className="p-6 overflow-y-auto">
          {error && (
            <div className="mb-4 p-3 rounded bg-light-error-container text-light-on-error-container font-body text-body-sm">
              {error}
            </div>
          )}
          {notice && (
            <div className="mb-4 p-3 rounded bg-success-container text-on-success-container font-body text-body-sm">
              {notice}
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="flex flex-col gap-4">
              <div>
                <label className="block font-label text-label-md text-light-on-surface mb-1">
                  Work or Personal Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface font-body text-body-md text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
                />
              </div>

              <div>
                <label className="block font-label text-label-md text-light-on-surface mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface font-body text-body-md text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
                />
              </div>

              <div className="flex items-center justify-between text-body-sm">
                <button
                  type="button"
                  onClick={() => setMode('forgot')}
                  className="text-light-primary hover:underline font-medium"
                >
                  Forgot password?
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('admin');
                    setError(null);
                  }}
                  className="text-light-on-surface-variant hover:text-light-on-surface"
                >
                  Administrator Sign In
                </button>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-secondary disabled:opacity-60"
              >
                {submitting ? 'Signing In...' : 'Sign In'}
              </button>
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={handleForgotPassword} className="flex flex-col gap-4">
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Enter your registered email address to request a password reset.
              </p>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@organization.org"
                className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface font-body text-body-md"
              />
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="px-4 py-2 rounded border border-light-outline-variant font-label text-label-md"
                >
                  Back to Sign In
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-lg"
                >
                  {submitting ? 'Sending...' : 'Request Reset'}
                </button>
              </div>
            </form>
          )}

          {mode === 'admin' && (
            <form onSubmit={handleAdminLogin} className="flex flex-col gap-4">
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Administrator accounts cannot be created via public registration. Enter an
                authorized administrator credential and the server <code>ADMIN_ACCESS_CODE</code>.
              </p>
              <div>
                <label className="block font-label text-label-md mb-1">Admin Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface font-body text-body-md"
                />
              </div>
              <div>
                <label className="block font-label text-label-md mb-1">Password (8+ chars)</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface font-body text-body-md"
                />
              </div>
              <div>
                <label className="block font-label text-label-md mb-1">
                  Administrator Access Code
                </label>
                <input
                  type="password"
                  required
                  value={adminAccessCode}
                  onChange={(e) => setAdminAccessCode(e.target.value)}
                  placeholder="Configured in environment secrets"
                  className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface font-mono text-body-md"
                />
              </div>
              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="px-4 py-2 rounded border border-light-outline-variant font-label text-label-md"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg"
                >
                  {submitting ? 'Verifying...' : 'Authorize & Enter'}
                </button>
              </div>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="flex flex-col gap-4">
              <div>
                <label className="block font-label text-label-md text-light-on-surface mb-1.5">
                  Select Your Role
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['donor', 'ngo', 'volunteer'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRegRole(r)}
                      className={`py-2 px-3 rounded border font-label text-label-md transition-colors ${
                        regRole === r
                          ? 'bg-light-primary text-light-on-primary border-light-primary'
                          : 'bg-light-surface text-light-on-surface border-light-outline-variant'
                      }`}
                    >
                      {r === 'donor' ? 'Food Donor' : r === 'ngo' ? 'NGO / Recipient' : 'Volunteer'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-label-md mb-1">Your Full Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface font-body text-body-md"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-md mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface font-body text-body-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-label-md mb-1">Password (8+ chars)</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface font-body text-body-md"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-md mb-1">Phone Number</label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+92 300 0000000"
                    className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface font-body text-body-md"
                  />
                </div>
              </div>

              {regRole !== 'volunteer' && (
                <div>
                  <label className="block font-label text-label-md mb-1">
                    {regRole === 'donor' ? 'Business / Kitchen Name' : 'NGO / Kitchen Name'}
                  </label>
                  <input
                    type="text"
                    required
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface font-body text-body-md"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-label-md mb-1">City</label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface font-body text-body-md"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-md mb-1">Zone / Area</label>
                  <select
                    value={zone}
                    onChange={(e) => setZone(e.target.value)}
                    className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface font-body text-body-md"
                  >
                    {LAHORE_ZONES.map((z) => (
                      <option key={z} value={z}>
                        {z}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-label text-label-md mb-1">Street Address</label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface font-body text-body-md"
                />
              </div>

              {regRole === 'donor' && (
                <div>
                  <label className="block font-label text-label-md mb-1">Business Type</label>
                  <select
                    value={businessType}
                    onChange={(e) => setBusinessType(e.target.value)}
                    className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface font-body text-body-md"
                  >
                    <option value="Restaurant">Restaurant</option>
                    <option value="Hotel">Hotel</option>
                    <option value="Bakery">Bakery</option>
                    <option value="Supermarket">Supermarket</option>
                    <option value="Caterer">Caterer</option>
                    <option value="Food Manufacturer">Food Manufacturer</option>
                  </select>
                </div>
              )}

              {regRole === 'ngo' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <label className="block font-label text-label-md mb-1">
                      Daily Intake Capacity (kg)
                    </label>
                    <input
                      type="number"
                      min={5}
                      value={dailyCapacityKg}
                      onChange={(e) => setDailyCapacityKg(e.target.value)}
                      className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface font-mono text-body-md"
                    />
                  </div>
                  <label className="flex items-center gap-2 py-2 font-body text-body-sm text-light-on-surface">
                    <input
                      type="checkbox"
                      checked={coldChainAvailable}
                      onChange={(e) => setColdChainAvailable(e.target.checked)}
                    />
                    <span>Refrigerated / cold-chain storage available</span>
                  </label>
                </div>
              )}

              {regRole === 'volunteer' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-label text-label-md mb-1">Transport Type</label>
                    <select
                      value={vehicleType}
                      onChange={(e) =>
                        setVehicleType(e.target.value as 'motorbike' | 'car' | 'van' | 'bicycle')
                      }
                      className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface font-body text-body-md"
                    >
                      <option value="motorbike">Motorbike</option>
                      <option value="car">Car / Hatchback</option>
                      <option value="van">Cargo Van</option>
                      <option value="bicycle">Bicycle</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-label text-label-md mb-1">
                      Carrying Capacity (kg)
                    </label>
                    <input
                      type="number"
                      min={2}
                      value={carryingCapacityKg}
                      onChange={(e) => setCarryingCapacityKg(e.target.value)}
                      className="w-full px-3 py-2 rounded border border-light-outline-variant bg-light-surface font-mono text-body-md"
                    />
                  </div>
                  <label className="sm:col-span-2 flex items-center gap-2 font-body text-body-sm">
                    <input
                      type="checkbox"
                      checked={hasInsulatedBox}
                      onChange={(e) => setHasInsulatedBox(e.target.checked)}
                    />
                    <span>Equipped with insulated food-grade delivery carrier</span>
                  </label>
                </div>
              )}

              <p className="font-body text-body-sm text-light-on-surface-variant">
                New accounts enter <strong>Pending Verification</strong> until reviewed by an
                administrator before participating in live rescues.
              </p>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-secondary disabled:opacity-60"
              >
                {submitting ? 'Creating Account...' : 'Create Partner Account'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
