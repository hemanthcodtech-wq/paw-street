import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Users,
  Search,
  Mail,
  Phone,
  MapPin,
  Wallet,
  ShieldCheck,
  RefreshCw,
  Eye,
  X,
  ShoppingBag,
  KeyRound,
  Calendar,
  HeartHandshake,
  Trash2,
  AlertTriangle
} from 'lucide-react';
import api from '../../services/api';

export default function AdminUsersPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [roleFilter, setRoleFilter] = useState('customer'); // 'customer' | 'all'
  const [verifyFilter, setVerifyFilter] = useState('all'); // 'all' | 'verified' | 'unverified'
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUser, setSelectedUser] = useState(null);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState(null);
  const [deletingUserId, setDeletingUserId] = useState(null);
  const [notice, setNotice] = useState('');

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getAdminUsers(roleFilter);
      if (res?.success && Array.isArray(res.users)) {
        setUsers(res.users);
      } else {
        setUsers([]);
        setError(res?.message || 'Unable to load registered users.');
      }
    } catch (e) {
      setError(e.message || 'Network error while fetching users.');
    } finally {
      setLoading(false);
    }
  }, [roleFilter]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (verifyFilter === 'verified' && !u.isVerified) return false;
      if (verifyFilter === 'unverified' && u.isVerified) return false;
      if (!q) return true;
      const handleDeleteUser = async () => {
    const target = confirmDeleteUser;
    if (!target?._id) return;
    setDeletingUserId(target._id);
    setError('');
    setNotice('');
    try {
      const res = await api.deleteAdminUser(target._id);
      if (res?.success) {
        setUsers((prev) => prev.filter((item) => item._id !== target._id));
        if (selectedUser?._id === target._id) {
          setSelectedUser(null);
        }
        setConfirmDeleteUser(null);
        setNotice(res.message || `User "${target.name || target.email}" deleted permanently.`);
      } else {
        setError(res?.message || 'Unable to delete user account.');
      }
    } catch (e) {
      setError(e.message || 'Failed to delete user account.');
    } finally {
      setDeletingUserId(null);
    }
  };

  return (
        String(u.name || '').toLowerCase().includes(q) ||
        String(u.email || '').toLowerCase().includes(q) ||
        String(u.phone || '').toLowerCase().includes(q) ||
        String(u.city || '').toLowerCase().includes(q) ||
        String(u.pinnedLocation?.city || '').toLowerCase().includes(q) ||
        String(u.pinnedLocation?.area || '').toLowerCase().includes(q) ||
        String(u.deliveryOtp || '').toLowerCase().includes(q)
      );
    });
  }, [users, searchQuery, verifyFilter]);

  const summary = useMemo(() => {
    const verifiedCount = users.filter((u) => u.isVerified).length;
    const withPhoneCount = users.filter((u) => String(u.phone || '').trim().length > 0).length;
    const totalWallet = users.reduce((acc, u) => acc + Number(u.walletBalance || 0), 0);
    return {
      total: users.length,
      verifiedCount,
      withPhoneCount,
      totalWallet: Math.round(totalWallet)
    };
  }, [users]);

  const formatDate = (iso) => {
    if (!iso) return 'N/A';
    try {
      return new Date(iso).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return 'N/A';
    }
  };

  const getPrimaryLocation = (u) => {
    const defaultAddr = Array.isArray(u.addresses)
      ? u.addresses.find((a) => a.isDefault) || u.addresses[0]
      : null;
    if (u.pinnedLocation?.area || u.pinnedLocation?.city) {
      return [u.pinnedLocation.area, u.pinnedLocation.city].filter(Boolean).join(', ');
    }
    if (defaultAddr) {
      return [defaultAddr.street, defaultAddr.city, defaultAddr.pincode].filter(Boolean).join(', ');
    }
    return [u.address, u.city].filter(Boolean).join(', ') || 'Not set';
  };

  const handleDeleteUser = async () => {
    const target = confirmDeleteUser;
    if (!target?._id) return;
    setDeletingUserId(target._id);
    setError('');
    setNotice('');
    try {
      const res = await api.deleteAdminUser(target._id);
      if (res?.success) {
        setUsers((prev) => prev.filter((item) => item._id !== target._id));
        if (selectedUser?._id === target._id) {
          setSelectedUser(null);
        }
        setConfirmDeleteUser(null);
        setNotice(res.message || `User "${target.name || target.email}" deleted permanently.`);
      } else {
        setError(res?.message || 'Unable to delete user account.');
      }
    } catch (e) {
      setError(e.message || 'Failed to delete user account.');
    } finally {
      setDeletingUserId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="bg-amber-100 text-amber-900 border border-amber-300/80 text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider">
              Customer Directory
            </span>
          </div>
          <h1 className="font-heading font-black text-xl sm:text-2xl text-slate-900 tracking-tight">
            Registered Users
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            View all registered user accounts, emails, mobile numbers, delivery PINs, wallet balances, and orders.
          </p>
        </div>

        <button
          type="button"
          onClick={loadUsers}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black shadow-xs self-start sm:self-auto disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 text-[#FFB703] ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Refreshing...' : 'Refresh Users'}</span>
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold mb-1">
            <span>Total Registered</span>
            <Users className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-black text-slate-900">{summary.total}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold mb-1">
            <span>Email Verified</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-black text-emerald-700">{summary.verifiedCount}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold mb-1">
            <span>With Mobile Number</span>
            <Phone className="w-4 h-4 text-sky-600" />
          </div>
          <p className="text-2xl font-black text-slate-900">{summary.withPhoneCount}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold mb-1">
            <span>Total User Wallets</span>
            <Wallet className="w-4 h-4 text-violet-600" />
          </div>
          <p className="text-2xl font-black text-slate-900">₹{summary.totalWallet}</p>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="bg-white p-3.5 sm:p-4 rounded-2xl sm:rounded-3xl border border-slate-200/90 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'customer', label: 'App Customers' },
            { id: 'all', label: 'All Accounts' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRoleFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                roleFilter === tab.id
                  ? 'bg-[#FFB703] text-slate-950 font-black shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
              }`}
            >
              {tab.label}
            </button>
          ))}
          <span className="text-slate-300 mx-1">|</span>
          {[
            { id: 'all', label: 'All Status' },
            { id: 'verified', label: 'Verified ✓' },
            { id: 'unverified', label: 'Unverified' }
          ].map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setVerifyFilter(st.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                verifyFilter === st.id
                  ? 'bg-slate-900 text-white font-black'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, email, phone, PIN, city..."
            className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:border-amber-400"
          />
        </div>
      </div>

      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl p-4 text-xs font-bold flex items-center justify-between gap-3">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice('')}
            className="text-emerald-700 hover:text-emerald-950 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl p-4 text-xs font-bold">
          {error}
        </div>
      )}

      {/* Users Table */}
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-sm font-bold text-slate-500">
            Loading registered users...
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Users className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-700">No users match your filter</p>
            <p className="text-xs text-slate-400">Try clearing search or changing filters.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-4">User</th>
                  <th className="py-3.5 px-4">Email &amp; Mobile</th>
                  <th className="py-3.5 px-4">Location</th>
                  <th className="py-3.5 px-4">Delivery PIN &amp; Wallet</th>
                  <th className="py-3.5 px-4">Orders</th>
                  <th className="py-3.5 px-4">Joined</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredUsers.map((u) => (
                  <tr key={u._id} className="hover:bg-amber-50/30 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        {u.avatar ? (
                          <img
                            src={u.avatar}
                            alt={u.name || 'User'}
                            className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-amber-100 text-amber-900 font-black flex items-center justify-center shrink-0">
                            {(u.name || u.email || 'U').charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-slate-900 truncate max-w-[160px]">
                              {u.name || 'Unnamed User'}
                            </span>
                            {u.isVerified && (
                              <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                                Verified ✓
                              </span>
                            )}
                            {u.role !== 'customer' && (
                              <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-slate-200 text-slate-700">
                                {u.role}
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-slate-400 font-medium">
                            {u.googleId ? 'Google Account' : 'Email Sign Up'}
                          </span>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 text-slate-800 font-semibold">
                          <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate max-w-[200px]">{u.email || 'N/A'}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-slate-600 font-mono">
                          <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{u.phone || 'Not provided'}</span>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex items-start gap-1.5 text-slate-600 max-w-[200px]">
                        <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                        <span className="line-clamp-2">{getPrimaryLocation(u)}</span>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="space-y-1">
                        <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 text-slate-900 font-mono font-black text-[11px]">
                          <KeyRound className="w-3 h-3 text-amber-600" />
                          <span>PIN: {u.deliveryOtp || '----'}</span>
                        </div>
                        <div className="text-[11px] font-bold text-emerald-700">
                          Wallet: ₹{Math.round(Number(u.walletBalance || 0))}
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{u.orderCount || 0} orders</div>
                      <div className="text-[11px] text-slate-500">₹{u.totalSpent || 0} spent</div>
                    </td>

                    <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap">
                      {formatDate(u.createdAt)}
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedUser(u)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-[#FFB703] text-slate-800 hover:text-slate-950 font-bold text-xs transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteUser(u)}
                          disabled={deletingUserId === u._id}
                          title="Delete User Permanently"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200/80 font-bold text-xs transition-colors disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* User Detail Modal */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200">
            <div className="sticky top-0 bg-white border-b border-slate-100 px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-900 font-black flex items-center justify-center">
                  {(selectedUser.name || selectedUser.email || 'U').charAt(0).toUpperCase()}
                </div>
                <div>
                  <h3 className="font-heading font-black text-base text-slate-900">
                    {selectedUser.name || 'Unnamed User'}
                  </h3>
                  <p className="text-xs text-slate-500">{selectedUser.email}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteUser(selectedUser)}
                  disabled={deletingUserId === selectedUser._id}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 text-xs font-bold transition-colors disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete User</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedUser(null)}
                  className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
                  <span className="text-[10px] font-black uppercase text-slate-400">Email Address</span>
                  <p className="font-bold text-slate-900 break-all">{selectedUser.email || 'N/A'}</p>
                  <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full ${selectedUser.isVerified ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>
                    {selectedUser.isVerified ? 'Email Verified ✓' : 'Not Email Verified'}
                  </span>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
                  <span className="text-[10px] font-black uppercase text-slate-400">Mobile Number</span>
                  <p className="font-bold font-mono text-sm text-slate-900">{selectedUser.phone || 'Not provided'}</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
                  <span className="text-[10px] font-black uppercase text-slate-400">Fixed 4-Digit Delivery PIN</span>
                  <p className="font-black font-mono text-base text-amber-700">{selectedUser.deliveryOtp || 'Not generated yet'}</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
                  <span className="text-[10px] font-black uppercase text-slate-400">Wallet &amp; Orders</span>
                  <p className="font-black text-slate-900">
                    Wallet: ₹{Math.round(Number(selectedUser.walletBalance || 0))} • {selectedUser.orderCount || 0} orders (₹{selectedUser.totalSpent || 0})
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                <div className="flex items-center gap-1.5 font-black text-slate-800">
                  <Calendar className="w-4 h-4 text-amber-500" />
                  <span>Joined: {formatDate(selectedUser.createdAt)}</span>
                </div>
                <div className="flex items-start gap-1.5 text-slate-600">
                  <MapPin className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <span>Current / Pinned Location: {getPrimaryLocation(selectedUser)}</span>
                </div>
              </div>

              {Array.isArray(selectedUser.addresses) && selectedUser.addresses.length > 0 && (
                <div className="space-y-2">
                  <h4 className="font-black text-slate-800 flex items-center gap-1.5">
                    <ShoppingBag className="w-4 h-4 text-amber-500" />
                    <span>Saved Addresses ({selectedUser.addresses.length})</span>
                  </h4>
                  <div className="space-y-2">
                    {selectedUser.addresses.map((addr, idx) => (
                      <div key={addr._id || idx} className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                        <span className="font-black text-slate-900">{addr.label || 'Address'}</span>
                        {addr.isDefault && (
                          <span className="ml-2 text-[10px] font-bold bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full">Default</span>
                        )}
                        <p className="text-slate-600 mt-1">
                          {[addr.apartment, addr.street, addr.landmark, addr.city, addr.state, addr.pincode].filter(Boolean).join(', ')}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {Array.isArray(selectedUser.pets) && selectedUser.pets.length > 0 && (
                <div className="space-y-2">
                  <h4 className="font-black text-slate-800 flex items-center gap-1.5">
                    <HeartHandshake className="w-4 h-4 text-rose-500" />
                    <span>Pet Profiles ({selectedUser.pets.length})</span>
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {selectedUser.pets.map((p, idx) => (
                      <div key={p._id || idx} className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 font-bold">
                        {p.name} • {p.species}{p.breed ? ` (${p.breed})` : ''}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Permanent Delete Confirmation Modal */}
      {confirmDeleteUser && (
        <div className="fixed inset-0 z-[60] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-rose-200 overflow-hidden">
            <div className="p-6 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="font-heading font-black text-base text-slate-900">
                    Delete User Permanently?
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Are you sure you want to permanently delete{' '}
                    <span className="font-black text-slate-900">
                      {confirmDeleteUser.name || 'this user'}
                    </span>{' '}
                    ({confirmDeleteUser.email || 'no email'})?
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-rose-50/80 border border-rose-200 text-[11px] text-rose-900 font-semibold space-y-1">
                <p>This action cannot be undone and will permanently erase:</p>
                <p>• Login credentials, delivery PIN, addresses &amp; pet profiles</p>
                <p>• Orders, bookings, wallet transactions, refunds &amp; notifications</p>
                <p>• Future login attempts with this email will report Account not found.</p>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteUser(null)}
                  disabled={Boolean(deletingUserId)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDeleteUser}
                  disabled={Boolean(deletingUserId)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black shadow-xs disabled:opacity-60"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{deletingUserId ? 'Deleting...' : 'Delete Permanently'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
