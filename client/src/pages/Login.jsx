import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ArrowRight, Lock, Mail, AlertCircle } from 'lucide-react';

export const Login = () => {
  const [email, setEmail] = useState('admin@acme.com');
  const [password, setPassword] = useState('Admin1234!');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid login credentials. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Quick-login: fills credentials AND immediately submits
  const handleDemoLogin = async (roleEmail, rolePass) => {
    setEmail(roleEmail);
    setPassword(rolePass);
    setError('');
    setLoading(true);
    try {
      await login(roleEmail, rolePass);
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || 'Demo login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-gradient-to-tr from-brand-600 to-brand-500 font-extrabold text-white text-2xl tracking-wider shadow-lg shadow-brand-500/25 mb-4">
          L
        </div>
        <h2 className="text-2xl font-extrabold text-white tracking-tight">
          Welcome back to LOOP
        </h2>
        <p className="mt-2 text-sm text-slate-400">
          Close the loop on customer feedback with AI intelligence
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-slate-900 border border-slate-800 py-8 px-6 shadow-xl rounded-2xl sm:px-10">
          {error && (
            <div className="mb-5 p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 flex items-center gap-2 text-xs text-rose-400 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form className="space-y-5" onSubmit={handleSubmit}>
            <div>
              <label htmlFor="login-email" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
                Work Email
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 transition"
                  placeholder="admin@acme.com"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label htmlFor="login-password" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-brand-400 hover:text-brand-300 transition"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  id="login-password"
                  name="password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 transition"
                  placeholder="••••••••"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-brand-500 hover:bg-brand-600 text-white font-semibold text-sm rounded-xl shadow-md shadow-brand-500/20 transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Signing in...' : 'Sign in to LOOP'}
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          {/* Quick Demo Sign-ins — clicking immediately logs in */}
          <div className="mt-6 pt-6 border-t border-slate-800/80">
            <p className="text-xs font-semibold text-slate-400 mb-3 text-center uppercase tracking-wider">
              Quick Demo Accounts
            </p>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => handleDemoLogin('admin@acme.com', 'Admin1234!')}
                className="py-1.5 px-2 bg-slate-800/60 hover:bg-brand-500/20 text-slate-300 hover:text-brand-300 rounded-lg text-xs font-medium border border-slate-700/50 hover:border-brand-500/40 transition text-center disabled:opacity-50"
              >
                Admin
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleDemoLogin('analyst@acme.com', 'Analyst1234!')}
                className="py-1.5 px-2 bg-slate-800/60 hover:bg-brand-500/20 text-slate-300 hover:text-brand-300 rounded-lg text-xs font-medium border border-slate-700/50 hover:border-brand-500/40 transition text-center disabled:opacity-50"
              >
                Analyst
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleDemoLogin('viewer@acme.com', 'Viewer1234!')}
                className="py-1.5 px-2 bg-slate-800/60 hover:bg-brand-500/20 text-slate-300 hover:text-brand-300 rounded-lg text-xs font-medium border border-slate-700/50 hover:border-brand-500/40 transition text-center disabled:opacity-50"
              >
                Viewer
              </button>
            </div>
            <p className="text-[10px] text-slate-500 text-center mt-2">
              Click any button above to instantly log in as that role.
            </p>
          </div>

          <div className="mt-6 text-center">
            <p className="text-xs text-slate-400">
              Don't have a workspace?{' '}
              <Link
                to="/register"
                className="font-semibold text-brand-400 hover:text-brand-300 transition"
              >
                Create one now
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
