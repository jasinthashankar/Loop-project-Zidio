import React, { useState, useEffect } from 'react';
import { workspaceService } from '../services';
import { useAuth } from '../context/AuthContext';
import { LoadingSkeleton, ErrorState } from '../components/ui/CardsAndStates';
import { Building, Users, Shield, UserCheck, Trash2, Edit2, Save, X, CheckCircle, AlertCircle } from 'lucide-react';

export const Settings = () => {
  const { user, isAdmin, updateProfile } = useAuth();

  const [workspace, setWorkspace] = useState(null);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Workspace Form State
  const [wsName, setWsName] = useState('');
  const [saveLoading, setSaveLoading] = useState(false);

  // Profile Edit State
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [profileName, setProfileName] = useState('');
  const [profileEmail, setProfileEmail] = useState('');
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState('');
  const [profileError, setProfileError] = useState('');

  const loadSettingsData = async () => {
    setLoading(true);
    setError('');
    try {
      const [wsRes, memRes] = await Promise.all([
        workspaceService.getCurrent(),
        workspaceService.getMembers(),
      ]);

      if (wsRes.data.success) {
        setWorkspace(wsRes.data.data);
        setWsName(wsRes.data.data.name);
      }
      if (memRes.data.success) {
        setMembers(memRes.data.data);
      }
    } catch (err) {
      console.error('Failed to load settings:', err);
      setError('Unable to load workspace settings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettingsData();
  }, []);

  useEffect(() => {
    if (user) {
      setProfileName(user.name || '');
      setProfileEmail(user.email || '');
    }
  }, [user]);

  const handleUpdateWorkspace = async (e) => {
    e.preventDefault();
    setSaveLoading(true);
    try {
      const res = await workspaceService.updateCurrent({ name: wsName });
      if (res.data.success) {
        setWorkspace(res.data.data);
        alert('Workspace updated successfully.');
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update workspace.');
    } finally {
      setSaveLoading(false);
    }
  };

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setProfileSuccess('');
    setProfileError('');

    const nameTrimmed = profileName.trim();
    const emailTrimmed = profileEmail.trim();

    // Client-side Validation
    if (!nameTrimmed || nameTrimmed.length < 2) {
      setProfileError('Name must be at least 2 characters.');
      return;
    }
    const emailRegex = /^\S+@\S+\.\S+$/;
    if (!emailTrimmed || !emailRegex.test(emailTrimmed)) {
      setProfileError('Please enter a valid email address.');
      return;
    }

    setProfileLoading(true);
    try {
      await updateProfile(nameTrimmed, emailTrimmed);
      setProfileSuccess('Profile updated successfully.');
      setIsEditingProfile(false);
      // Synchronize in local members list if user exists in table
      setMembers((prev) =>
        prev.map((m) => (m._id === user._id ? { ...m, name: nameTrimmed, email: emailTrimmed } : m))
      );
    } catch (err) {
      setProfileError(err.response?.data?.message || 'Failed to update profile.');
    } finally {
      setProfileLoading(false);
    }
  };

  const cancelProfileEdit = () => {
    setIsEditingProfile(false);
    setProfileError('');
    if (user) {
      setProfileName(user.name || '');
      setProfileEmail(user.email || '');
    }
  };

  const handleRoleChange = async (memberId, newRole) => {
    try {
      await workspaceService.updateMemberRole(memberId, newRole);
      setMembers((prev) =>
        prev.map((m) => (m._id === memberId ? { ...m, role: newRole } : m))
      );
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to change role.');
    }
  };

  const handleRemoveMember = async (memberId) => {
    if (!window.confirm('Remove this member from workspace?')) return;
    try {
      await workspaceService.removeMember(memberId);
      setMembers((prev) => prev.filter((m) => m._id !== memberId));
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to remove member.');
    }
  };

  if (loading) return <LoadingSkeleton rows={6} />;
  if (error) return <ErrorState message={error} onRetry={loadSettingsData} />;

  return (
    <div className="space-y-8 max-w-4xl">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold text-slate-100 tracking-tight">Workspace & Security Settings</h1>
        <p className="text-xs text-slate-400 mt-1">Manage team members, roles, and tenant configuration</p>
      </div>

      {/* Profile Overview & Edit Card */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-brand-500/10 text-brand-400 rounded-lg">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-100">My Account Profile</h2>
              <p className="text-xs text-slate-400">Authenticated user details</p>
            </div>
          </div>
          {!isEditingProfile && (
            <button
              type="button"
              onClick={() => {
                setIsEditingProfile(true);
                setProfileSuccess('');
                setProfileError('');
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-medium transition border border-slate-700"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>Edit Profile</span>
            </button>
          )}
        </div>

        {/* Feedback Messages */}
        {profileSuccess && (
          <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-lg flex items-center gap-2 text-xs text-emerald-400">
            <CheckCircle className="w-4 h-4 flex-shrink-0" />
            <span>{profileSuccess}</span>
          </div>
        )}

        {profileError && (
          <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-lg flex items-center gap-2 text-xs text-rose-400">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{profileError}</span>
          </div>
        )}

        {!isEditingProfile ? (
          /* View Mode */
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs pt-2">
            <div className="p-3 bg-slate-950 rounded-lg border border-slate-800">
              <span className="text-[10px] font-bold text-slate-500 uppercase block">Name</span>
              <span className="font-semibold text-slate-200">{user?.name}</span>
            </div>
            <div className="p-3 bg-slate-950 rounded-lg border border-slate-800">
              <span className="text-[10px] font-bold text-slate-500 uppercase block">Email</span>
              <span className="font-semibold text-slate-200">{user?.email}</span>
            </div>
            <div className="p-3 bg-slate-950 rounded-lg border border-slate-800">
              <span className="text-[10px] font-bold text-slate-500 uppercase block">Assigned Role</span>
              <span className="font-bold text-brand-400 uppercase">{user?.role}</span>
            </div>
          </div>
        ) : (
          /* Edit Mode Form */
          <form onSubmit={handleUpdateProfile} className="space-y-4 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">Name</label>
                <input
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-brand-500"
                  placeholder="Enter your name"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">Email</label>
                <input
                  type="email"
                  value={profileEmail}
                  onChange={(e) => setProfileEmail(e.target.value)}
                  className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-brand-500"
                  placeholder="Enter your email"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">
                  Assigned Role <span className="text-[10px] text-slate-500 font-normal lowercase">(RBAC managed)</span>
                </label>
                <input
                  type="text"
                  disabled
                  value={user?.role || ''}
                  className="w-full p-2.5 bg-slate-950/60 border border-slate-800 text-slate-500 rounded-xl text-xs font-bold uppercase cursor-not-allowed select-none"
                />
              </div>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={profileLoading}
                className="flex items-center gap-1.5 px-4 py-2 bg-brand-500 hover:bg-brand-600 text-white rounded-lg text-xs font-semibold shadow transition disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{profileLoading ? 'Saving...' : 'Save Profile'}</span>
              </button>
              <button
                type="button"
                onClick={cancelProfileEdit}
                disabled={profileLoading}
                className="flex items-center gap-1.5 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-semibold transition border border-slate-700 disabled:opacity-50"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Workspace Configuration (ADMIN Only) */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-brand-500/10 text-brand-400 rounded-lg">
            <Building className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-100">Workspace Identity</h2>
            <p className="text-xs text-slate-400">Tenant-isolated organization details</p>
          </div>
        </div>

        <form onSubmit={handleUpdateWorkspace} className="space-y-4 max-w-md pt-2">
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">Organization Name</label>
            <input
              type="text"
              disabled={!isAdmin}
              value={wsName}
              onChange={(e) => setWsName(e.target.value)}
              className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-brand-500 disabled:opacity-50"
            />
          </div>

          {isAdmin && (
            <button
              type="submit"
              disabled={saveLoading}
              className="px-4 py-2 bg-brand-500 hover:bg-brand-600 text-white rounded-lg text-xs font-semibold shadow"
            >
              {saveLoading ? 'Saving...' : 'Save Workspace Name'}
            </button>
          )}
        </form>
      </div>

      {/* Workspace Members & RBAC */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-brand-500/10 text-brand-400 rounded-lg">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-100">Team Members & Role RBAC</h2>
            <p className="text-xs text-slate-400">Manage permissions: ADMIN, ANALYST, VIEWER</p>
          </div>
        </div>

        <div className="overflow-x-auto pt-2">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950 border-b border-slate-800 text-slate-400 font-semibold uppercase tracking-wider">
              <tr>
                <th className="p-3">Member</th>
                <th className="p-3">Email</th>
                <th className="p-3">Role</th>
                {isAdmin && <th className="p-3 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {members.map((m) => (
                <tr key={m._id} className="hover:bg-slate-800/40">
                  <td className="p-3 font-semibold text-slate-200">{m.name}</td>
                  <td className="p-3 text-slate-400">{m.email}</td>
                  <td className="p-3">
                    {isAdmin && m._id !== user._id ? (
                      <select
                        value={m.role}
                        onChange={(e) => handleRoleChange(m._id, e.target.value)}
                        className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-brand-500"
                      >
                        <option value="ADMIN">ADMIN</option>
                        <option value="ANALYST">ANALYST</option>
                        <option value="VIEWER">VIEWER</option>
                      </select>
                    ) : (
                      <span className="font-bold text-brand-400">{m.role}</span>
                    )}
                  </td>
                  {isAdmin && (
                    <td className="p-3 text-right">
                      {m._id !== user._id && (
                        <button
                          onClick={() => handleRemoveMember(m._id)}
                          className="p-1 text-slate-400 hover:text-rose-400"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Security & Multi-Tenancy Guarantee Card */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm space-y-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-emerald-500/10 text-emerald-400 rounded-lg">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-100">Security & Multi-Tenancy Architecture</h2>
            <p className="text-xs text-slate-400">Strict server-enforced workspace isolation</p>
          </div>
        </div>

        <div className="p-4 bg-slate-950 rounded-xl border border-slate-800 text-xs text-slate-300 space-y-2">
          <p>✓ All database queries are automatically scoped by <code className="text-brand-400 font-mono">workspaceId</code> derived from JWT token.</p>
          <p>✓ Passwords stored securely using bcrypt 12-round salted hashing.</p>
          <p>✓ AI integration strictly server-side — API keys never exposed to browser client.</p>
          <p>✓ Server-side RBAC enforces ADMIN / ANALYST / VIEWER role restrictions on API endpoints.</p>
        </div>
      </div>
    </div>
  );
};
