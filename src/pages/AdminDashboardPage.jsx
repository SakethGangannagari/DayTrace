import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  addAdminMemberApi,
  fetchAdminMembersApi,
  removeAdminMemberApi,
  updateAdminMemberApi,
} from '../lib/apiService';
import { formatRelativeTime } from '../lib/dateUtils';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';

export function AdminDashboardPage() {
  const { user, addToast } = useApp();
  const isAdmin = Boolean(user?.isAdmin);

  const [members, setMembers] = useState([]);
  const [stats, setStats] = useState({ total: 0, active: 0, inactive: 0, signedIn: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [addOpen, setAddOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [removeTarget, setRemoveTarget] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const loadMembers = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError('');
    try {
      const data = await fetchAdminMembersApi();
      setMembers(Array.isArray(data.members) ? data.members : []);
      setStats(data.stats || { total: 0, active: 0, inactive: 0, signedIn: 0 });
    } catch (err) {
      setError(err?.message || 'Access denied. Please contact the administrator');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) {
      loadMembers();
    } else {
      setLoading(false);
    }
  }, [isAdmin, loadMembers]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return members.filter((m) => {
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (!q) return true;
      return (
        m.email.toLowerCase().includes(q) ||
        (m.displayName || '').toLowerCase().includes(q) ||
        (m.notes || '').toLowerCase().includes(q)
      );
    });
  }, [members, query, statusFilter]);

  const handleAddMember = async (e) => {
    e.preventDefault();
    const trimmed = newEmail.trim().toLowerCase();
    if (!trimmed) {
      setFormError('Email address is required.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      await addAdminMemberApi({
        email: trimmed,
        displayName: newName.trim(),
        notes: newNotes.trim(),
        role: 'member',
      });
      setNewEmail('');
      setNewName('');
      setNewNotes('');
      setAddOpen(false);
      addToast(`${trimmed} added to approved members.`);
      await loadMembers();
    } catch (err) {
      setFormError(err?.message || 'Could not add approved email.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (member, decision) => {
    setBusyId(member.id);
    const nextStatus = decision || (member.status === 'active' ? 'inactive' : 'active');
    try {
      await updateAdminMemberApi(member.id, { status: nextStatus, expectedStatus: member.status });
      addToast(
        nextStatus === 'rejected' ? `${member.email} declined.` : nextStatus === 'active'
          ? `${member.email} activated.`
          : `${member.email} deactivated. Their data remains preserved.`,
        'info'
      );
      await loadMembers();
    } catch (err) {
      addToast(err?.message || 'Could not update member status.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmRemove = async () => {
    if (!removeTarget) return;
    setBusyId(removeTarget.id);
    try {
      await removeAdminMemberApi(removeTarget.id);
      addToast(`Access removed for ${removeTarget.email}. Saved user data is preserved.`, 'info');
      await loadMembers();
    } catch (err) {
      addToast(err?.message || 'Could not remove member access.', 'error');
    } finally {
      setBusyId(null);
      setRemoveTarget(null);
    }
  };

  // Strict UI guard for non-admin users navigating directly to /admin
  if (!isAdmin) {
    return (
      <div className="max-w-lg mx-auto py-16">
        <div className="dt-card p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-bold text-[#111827] dark:text-[#F8FAFC]">
            Access denied. Please contact the administrator
          </h1>
          <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
            The Admin Dashboard is restricted strictly to the designated administrator account.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#A78BFA] flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-[#111827] dark:text-[#F8FAFC] tracking-tight">
              Admin Dashboard
            </h1>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
              Review registration requests and manage access
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormError('');
            setAddOpen(true);
          }}
          className="dt-btn-primary self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Add Approved Email
        </button>
      </div>

      {/* Privacy Guarantee Notice */}
      <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/20 px-4 py-3 text-xs text-emerald-800 dark:text-emerald-300">
        <Lock className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          <strong>Privacy enforced:</strong> Administrators can manage approved emails and access
          status only. Members’ private diaries, tasks, reminders, and finances are strictly
          isolated and inaccessible here.
        </span>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Pending Requests', value: stats.pending ?? 0, color: 'text-[#7C3AED] dark:text-[#A78BFA]' },
          { label: 'Active Members', value: stats.active, color: 'text-emerald-600 dark:text-emerald-400' },
          { label: 'Inactive', value: stats.inactive, color: 'text-slate-600 dark:text-[#94A3B8]' },
          { label: 'Verified Sign-Ins', value: stats.signedIn, color: 'text-sky-600 dark:text-sky-400' },
        ].map((card) => (
          <div key={card.label} className="dt-card p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#94A3B8]">
              {card.label}
            </p>
            <p className={`text-2xl font-bold tabular-nums mt-2 ${card.color}`}>
              {loading ? '—' : card.value}
            </p>
          </div>
        ))}
      </div>

      {/* Manage Members Table Card */}
      <section className="dt-card overflow-hidden">
        <div className="px-5 pt-4 pb-0">
          <h2 className="text-base font-bold text-[#111827] dark:text-[#F8FAFC]">
            Manage Members
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
            Review new accounts here. Approved members must verify their email before accessing DayTrace.
          </p>
        </div>
        <div className="p-5 border-b border-slate-100 dark:border-[#263247] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search members..."
              className="dt-input pl-9 py-2 text-xs"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={loadMembers} disabled={loading} className="text-xs font-semibold text-brand-600 dark:text-brand-400">Refresh</button>
            {['all', 'pending', 'active', 'inactive', 'rejected'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                  statusFilter === st
                    ? 'bg-[#7C3AED] text-white'
                    : 'text-slate-600 dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-[#1E293B]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="m-5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-14 text-sm text-slate-500 gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#7C3AED]" />
            Loading approved members...
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No matching members"
            description="New registration requests appear under Pending."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-[#263247] bg-slate-50/70 dark:bg-[#111827]/70 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#94A3B8]">
                  <th className="py-3 px-4">Member Email</th>
                  <th className="py-3 px-3">Role</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Last Sign-In</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#263247]/70 text-sm">
                {filtered.map((m) => (
                  <tr
                    key={m.id}
                    className="hover:bg-slate-50/60 dark:hover:bg-[#1E293B]/40 transition"
                  >
                    <td className="py-3 px-4 min-w-[220px]">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#111827] dark:text-[#F8FAFC]">
                          {m.email}
                        </span>
                        {m.hasSignedIn && (
                          <CheckCircle2
                            title="Verified sign-in completed"
                            className="w-3.5 h-3.5 text-emerald-500 shrink-0"
                          />
                        )}
                      </div>
                      {(m.displayName || m.notes) && (
                        <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] mt-0.5 truncate">
                          {[m.displayName, m.notes].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                          m.isDesignatedAdmin || m.role === 'admin'
                            ? 'bg-[#F5F3FF] text-[#6D28D9] dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD]'
                            : 'bg-slate-100 text-slate-600 dark:bg-[#1E293B] dark:text-[#CBD5E1]'
                        }`}
                      >
                        {m.isDesignatedAdmin ? 'Admin' : m.role}
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          m.status === 'active'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                            : 'bg-slate-200/70 text-slate-600 dark:bg-[#1E293B] dark:text-[#94A3B8]'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            m.status === 'active' ? 'bg-emerald-500' : 'bg-slate-400'
                          }`}
                        />
                        {m.status.charAt(0).toUpperCase() + m.status.slice(1)}
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-xs text-slate-500 dark:text-[#94A3B8] tabular-nums">
                      {m.lastLoginAt ? formatRelativeTime(m.lastLoginAt) : 'Not signed in yet'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-right">
                      {m.isDesignatedAdmin ? (
                        <span className="text-[11px] text-slate-400 dark:text-[#64748B]">
                          Protected Admin
                        </span>
                      ) : m.status === 'pending' ? (
                        <div className="inline-flex items-center gap-2">
                          <button className="dt-btn-primary px-3 py-2 text-xs" disabled={busyId !== null}
                            onClick={() => handleToggleStatus(m, 'active')}>Approve</button>
                          <button className="rounded-lg px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-300 border border-rose-400/50"
                            disabled={busyId !== null} onClick={() => handleToggleStatus(m, 'rejected')}>Reject</button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === m.id}
                            onClick={() => handleToggleStatus(m)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-[#263247] bg-white dark:bg-[#111827] px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#7C3AED]/50 hover:text-[#7C3AED] transition disabled:opacity-50"
                          >
                            {m.status === 'active' ? (
                              <>
                                <UserMinus className="w-3.5 h-3.5" />
                                Deactivate
                              </>
                            ) : (
                              <>
                                <UserCheck className="w-3.5 h-3.5" />
                                {m.status === 'rejected' ? 'Approve' : 'Activate'}
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === m.id}
                            onClick={() => setRemoveTarget(m)}
                            title="Remove access (preserves data)"
                            aria-label="Remove member access"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Add Approved Email Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add Approved Email"
        subtitle="Only verified accounts matching an active approved email can sign in."
        size="sm"
        footer={
          <>
            <button type="button" onClick={() => setAddOpen(false)} className="dt-btn-secondary">
              Cancel
            </button>
            <button
              type="submit"
              form="add-member-form"
              disabled={saving}
              className="dt-btn-primary"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Approve Email
            </button>
          </>
        }
      >
        <form id="add-member-form" onSubmit={handleAddMember} className="space-y-4">
          {formError && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 px-3 py-2 text-xs text-rose-600 dark:text-rose-400">
              {formError}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Email Address *
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => {
                  setNewEmail(e.target.value);
                  setFormError('');
                }}
                placeholder="member@example.com"
                className="dt-input pl-9"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Display Name (Optional)
            </label>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Alex"
              className="dt-input"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Internal Note (Optional)
            </label>
            <input
              type="text"
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              placeholder="e.g. Family / Team invite"
              className="dt-input"
            />
          </div>
        </form>
      </Modal>

      {/* Remove Access Confirmation */}
      <ConfirmModal
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        title="Remove Member Access?"
        message={
          removeTarget
            ? `Revoke login access for "${removeTarget.email}"? Their existing diaries, tasks, reminders, and finances will NOT be deleted and remain preserved if you re-approve them later.`
            : ''
        }
        confirmLabel="Remove Access"
        danger
        onConfirm={handleConfirmRemove}
      />
    </div>
  );
}
