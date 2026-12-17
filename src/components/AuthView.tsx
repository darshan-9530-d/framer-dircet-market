import { useState, type FormEvent } from 'react';
import { api } from '../api';
import type { User } from '../types';

interface AuthViewProps {
  onSuccess: (user: User) => void;
  onCancel: () => void;
  initialMode?: 'login' | 'register';
}

export function AuthView({ onSuccess, onCancel, initialMode = 'login' }: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [role, setRole] = useState<'customer' | 'farmer'>('customer');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [farmName, setFarmName] = useState('');
  const [location, setLocation] = useState('');
  const [address, setAddress] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [bio, setBio] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await api.login(email, password);
        onSuccess(res.user);
      } else {
        const res = await api.register({
          name,
          email,
          password,
          phone,
          role,
          farm_name: role === 'farmer' ? farmName : undefined,
          location: role === 'farmer' ? location : undefined,
          address: role === 'farmer' ? address : undefined,
          specialty: role === 'farmer' ? specialty : undefined,
          bio: role === 'farmer' ? bio : undefined,
        });
        onSuccess(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(demoEmail: string, demoPassword: string) {
    setMode('login');
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError(null);
  }

  return (
    <div className="max-w-3xl mx-auto px-6 py-12">
      <div className="bg-white border border-[#E2E7E0] rounded-xl p-8 md:p-10">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E7E0] pb-6 mb-8">
          <div>
            <h1 className="font-display text-2xl md:text-3xl font-semibold text-[#17211B] tracking-tight">
              {mode === 'login' ? 'Sign in to your account' : 'Create a market account'}
            </h1>
            <p className="text-sm text-[#4F5D54] mt-1">
              {mode === 'login'
                ? 'Access your farmer inventory, customer requests, or administrator console.'
                : 'Register as a regional farmer to list produce or as a customer to send enquiries and orders.'}
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#F3F5F2] rounded-lg">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mode === 'login' ? 'bg-white text-[#17211B] shadow-xs' : 'text-[#4F5D54] hover:text-[#17211B]'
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
              className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mode === 'register' ? 'bg-white text-[#17211B] shadow-xs' : 'text-[#4F5D54] hover:text-[#17211B]'
              }`}
            >
              Register
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-6 p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-sm text-[#991B1B]" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs font-semibold text-[#3E5245] mb-2">Account Role</label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setRole('customer')}
                    className={`py-3 px-4 rounded-lg border text-left transition-colors ${
                      role === 'customer'
                        ? 'border-[#1B4332] bg-[#F3F7F4] text-[#17211B]'
                        : 'border-[#E2E7E0] bg-white text-[#4F5D54] hover:border-[#C5D0C3]'
                    }`}
                  >
                    <div className="text-sm font-semibold">Customer</div>
                    <div className="text-xs text-[#5C6B61] mt-0.5">Compare prices & request orders</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole('farmer')}
                    className={`py-3 px-4 rounded-lg border text-left transition-colors ${
                      role === 'farmer'
                        ? 'border-[#1B4332] bg-[#F3F7F4] text-[#17211B]'
                        : 'border-[#E2E7E0] bg-white text-[#4F5D54] hover:border-[#C5D0C3]'
                    }`}
                  >
                    <div className="text-sm font-semibold">Farmer</div>
                    <div className="text-xs text-[#5C6B61] mt-0.5">List crops & manage requests</div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#3E5245] mb-1.5" htmlFor="reg-name">
                    Full Name
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Suresh Patil"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D4DDD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B4332]/20 focus:border-[#1B4332]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3E5245] mb-1.5" htmlFor="reg-phone">
                    Phone Number
                  </label>
                  <input
                    id="reg-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98000 00000"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D4DDD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B4332]/20 focus:border-[#1B4332]"
                  />
                </div>
              </div>
            </>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#3E5245] mb-1.5" htmlFor="auth-email">
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-3.5 py-2.5 text-sm border border-[#D4DDD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B4332]/20 focus:border-[#1B4332]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3E5245] mb-1.5" htmlFor="auth-password">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full px-3.5 py-2.5 text-sm border border-[#D4DDD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B4332]/20 focus:border-[#1B4332]"
              />
            </div>
          </div>

          {mode === 'register' && role === 'farmer' && (
            <div className="pt-4 border-t border-[#E2E7E0] space-y-4">
              <div className="text-sm font-semibold text-[#17211B]">Farm Profile Details</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#3E5245] mb-1.5" htmlFor="reg-farm-name">
                    Farm Name
                  </label>
                  <input
                    id="reg-farm-name"
                    type="text"
                    required
                    value={farmName}
                    onChange={(e) => setFarmName(e.target.value)}
                    placeholder="e.g. Riverbend Organics"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D4DDD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B4332]/20 focus:border-[#1B4332]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3E5245] mb-1.5" htmlFor="reg-location">
                    City / Region
                  </label>
                  <input
                    id="reg-location"
                    type="text"
                    required
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. Pune, Maharashtra"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D4DDD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B4332]/20 focus:border-[#1B4332]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#3E5245] mb-1.5" htmlFor="reg-address">
                    Farm Pickup Address
                  </label>
                  <input
                    id="reg-address"
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Plot number, road, taluka"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D4DDD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B4332]/20 focus:border-[#1B4332]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3E5245] mb-1.5" htmlFor="reg-specialty">
                    Primary Harvest Specialty
                  </label>
                  <input
                    id="reg-specialty"
                    type="text"
                    value={specialty}
                    onChange={(e) => setSpecialty(e.target.value)}
                    placeholder="e.g. Heirloom Vegetables & Pulses"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D4DDD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B4332]/20 focus:border-[#1B4332]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3E5245] mb-1.5" htmlFor="reg-bio">
                  Farm Description (Optional)
                </label>
                <textarea
                  id="reg-bio"
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Share growing practices, harvest schedule, or packing notes..."
                  className="w-full px-3.5 py-2.5 text-sm border border-[#D4DDD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B4332]/20 focus:border-[#1B4332]"
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2.5 text-sm font-medium text-[#4F5D54] hover:text-[#17211B] transition-colors whitespace-nowrap shrink-0"
            >
              Back to Home
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-2.5 text-sm font-medium text-white bg-[#1B4332] hover:bg-[#143326] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {loading ? 'Processing...' : mode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </div>
        </form>

        {mode === 'login' && (
          <div className="mt-8 pt-6 border-t border-[#E2E7E0]">
            <div className="text-xs font-medium text-[#4F5D54] mb-3">
              Quick Demo Credentials (pre-seeded accounts)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => fillDemo('ananya@freshbuyer.org', 'demo1234')}
                className="p-3 text-left border border-[#E2E7E0] hover:border-[#1B4332] rounded-lg transition-colors"
              >
                <div className="text-xs font-semibold text-[#17211B]">Customer Demo</div>
                <div className="text-xs text-[#5C6B61] truncate mt-0.5">ananya@freshbuyer.org</div>
              </button>
              <button
                type="button"
                onClick={() => fillDemo('rajan@greenvalley.farm', 'demo1234')}
                className="p-3 text-left border border-[#E2E7E0] hover:border-[#1B4332] rounded-lg transition-colors"
              >
                <div className="text-xs font-semibold text-[#17211B]">Farmer Demo</div>
                <div className="text-xs text-[#5C6B61] truncate mt-0.5">rajan@greenvalley.farm</div>
              </button>
              <button
                type="button"
                onClick={() => fillDemo('admin@farmerdirect.market', 'admin1234')}
                className="p-3 text-left border border-[#E2E7E0] hover:border-[#1B4332] rounded-lg transition-colors"
              >
                <div className="text-xs font-semibold text-[#17211B]">Administrator Demo</div>
                <div className="text-xs text-[#5C6B61] truncate mt-0.5">admin@farmerdirect.market</div>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
