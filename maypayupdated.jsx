import React, { useState, useEffect } from 'react';
import { Plus, Trash2, DollarSign, LogOut, Users, Check, Calendar } from 'lucide-react';

// Supabase Configuration
const SUPABASE_URL = 'https://vroujzfamabrfibbwfgq.supabase.com';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZyb3VqemZhbWFicmZpYmJ3ZmdxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzAwNTA2OTEsImV4cCI6MjA4NTYyNjY5MX0.tLK2-q0qqQgVxm7QByRiH4Udnv_WWCcgnyBwCdXa6cA';

// Simple Supabase client
class SupabaseClient {
  constructor(url, key) {
    this.url = url;
    this.key = key;
    this.token = localStorage.getItem('supabase_token');
  }

  async request(endpoint, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      'apikey': this.key,
      ...(this.token && { 'Authorization': `Bearer ${this.token}` })
    };

    const response = await fetch(`${this.url}${endpoint}`, {
      ...options,
      headers: { ...headers, ...options.headers }
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || 'Request failed');
    }

    return response.json();
  }

  async signUp(email, password) {
    const data = await this.request('/auth/v1/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    if (data.access_token) {
      this.token = data.access_token;
      localStorage.setItem('supabase_token', data.access_token);
      localStorage.setItem('supabase_user', JSON.stringify(data.user));
    }
    return data;
  }

  async signIn(email, password) {
    const data = await this.request('/auth/v1/token?grant_type=password', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    if (data.access_token) {
      this.token = data.access_token;
      localStorage.setItem('supabase_token', data.access_token);
      localStorage.setItem('supabase_user', JSON.stringify(data.user));
    }
    return data;
  }

  async signOut() {
    await this.request('/auth/v1/logout', { method: 'POST' });
    this.token = null;
    localStorage.removeItem('supabase_token');
    localStorage.removeItem('supabase_user');
  }

  getUser() {
    const user = localStorage.getItem('supabase_user');
    return user ? JSON.parse(user) : null;
  }

  async select(table, query = '*') {
    return this.request(`/rest/v1/${table}?select=${query}`);
  }

  async insert(table, data) {
    return this.request(`/rest/v1/${table}`, {
      method: 'POST',
      body: JSON.stringify(data),
      headers: { 'Prefer': 'return=representation' }
    });
  }

  async update(table, id, data) {
    return this.request(`/rest/v1/${table}?id=eq.${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
      headers: { 'Prefer': 'return=representation' }
    });
  }

  async delete(table, id) {
    return this.request(`/rest/v1/${table}?id=eq.${id}`, {
      method: 'DELETE'
    });
  }
}

const supabase = new SupabaseClient(SUPABASE_URL, SUPABASE_ANON_KEY);

export default function MayPay() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authMode, setAuthMode] = useState('signin');
  const [authData, setAuthData] = useState({ email: '', password: '' });
  const [payments, setPayments] = useState([]);
  const [groups, setGroups] = useState([]);
  const [selectedView, setSelectedView] = useState('personal');
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [showAddPayment, setShowAddPayment] = useState(false);
  const [showAddGroup, setShowAddGroup] = useState(false);
  const [newPayment, setNewPayment] = useState({
    name: '',
    amount: '',
    type: 'bill',
    due_date: '',
    person: ''
  });
  const [newGroup, setNewGroup] = useState({ name: '', member_emails: '' });
  const [error, setError] = useState('');

  useEffect(() => {
    const currentUser = supabase.getUser();
    if (currentUser) {
      setUser(currentUser);
      loadData(currentUser.id);
    }
    setLoading(false);
  }, []);

  const loadData = async (userId) => {
    try {
      const [paymentsData, groupsData] = await Promise.all([
        supabase.select('payments', '*', `user_id=eq.${userId}`),
        supabase.select('group_members', 'group_id,groups(*)', `user_id=eq.${userId}`)
      ]);
      setPayments(paymentsData || []);
      setGroups(groupsData?.map(g => g.groups) || []);
    } catch (err) {
      console.error('Error loading data:', err);
    }
  };

  const handleAuth = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (authMode === 'signup') {
        const data = await supabase.signUp(authData.email, authData.password);
        setUser(data.user);
        await loadData(data.user.id);
      } else {
        const data = await supabase.signIn(authData.email, authData.password);
        setUser(data.user);
        await loadData(data.user.id);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const handleLogout = async () => {
    await supabase.signOut();
    setUser(null);
    setPayments([]);
    setGroups([]);
  };

  const addPayment = async (e) => {
    e.preventDefault();
    if (!newPayment.name || !newPayment.amount) return;

    try {
      const payment = {
        user_id: user.id,
        group_id: selectedView === 'group' ? selectedGroup : null,
        name: newPayment.name,
        amount: parseFloat(newPayment.amount),
        type: newPayment.type,
        due_date: newPayment.due_date || null,
        person: newPayment.person || null,
        is_paid: false
      };

      const [created] = await supabase.insert('payments', payment);
      setPayments([...payments, created]);
      setNewPayment({ name: '', amount: '', type: 'bill', due_date: '', person: '' });
      setShowAddPayment(false);
    } catch (err) {
      setError(err.message);
    }
  };

  const togglePaid = async (id, currentStatus) => {
    try {
      const [updated] = await supabase.update('payments', id, { is_paid: !currentStatus });
      setPayments(payments.map(p => p.id === id ? updated : p));
    } catch (err) {
      setError(err.message);
    }
  };

  const deletePayment = async (id) => {
    try {
      await supabase.delete('payments', id);
      setPayments(payments.filter(p => p.id !== id));
    } catch (err) {
      setError(err.message);
    }
  };

  const createGroup = async (e) => {
    e.preventDefault();
    if (!newGroup.name) return;

    try {
      const [group] = await supabase.insert('groups', { name: newGroup.name, created_by: user.id });
      
      const memberEmails = newGroup.member_emails.split(',').map(e => e.trim()).filter(e => e);
      for (const email of memberEmails) {
        await supabase.insert('group_members', { group_id: group.id, user_email: email });
      }

      await supabase.insert('group_members', { group_id: group.id, user_id: user.id });
      
      setGroups([...groups, group]);
      setNewGroup({ name: '', member_emails: '' });
      setShowAddGroup(false);
    } catch (err) {
      setError(err.message);
    }
  };

  const displayPayments = selectedView === 'group' && selectedGroup
    ? payments.filter(p => p.group_id === selectedGroup)
    : payments.filter(p => !p.group_id);

  const totalUnpaid = displayPayments.filter(p => !p.is_paid).reduce((sum, p) => sum + p.amount, 0);

  // Auth Screen
  if (!user) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="text-center mb-12">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-black rounded-2xl mb-4">
              <DollarSign className="text-white" size={32} />
            </div>
            <h1 className="text-4xl font-light tracking-tight mb-2">MayPay</h1>
            <p className="text-gray-500 text-sm">Simple payment tracking</p>
          </div>

          <form onSubmit={handleAuth} className="space-y-4">
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                {error}
              </div>
            )}
            
            <div>
              <input
                type="email"
                value={authData.email}
                onChange={(e) => setAuthData({...authData, email: e.target.value})}
                placeholder="Email"
                className="w-full px-4 py-3 border border-gray-200 rounded-lg focus:outline-none focus:border-black transition-colors"
                required
              />
            </div>
            
            <div>
              <input
                type="password"
                value={authData.password}
                onChange={(e) => setAuthData({...authData, password: e.target.value})}
                placeholder="Password"
                className="w-full px-4 py-3 border border-gray-200 rounded-lg focus:outline-none focus:border-black transition-colors"
                required
              />
            </div>

            <button
              type="submit"
              className="w-full bg-black text-white py-3 rounded-lg font-medium hover:bg-gray-800 transition-colors"
            >
              {authMode === 'signup' ? 'Sign Up' : 'Sign In'}
            </button>

            <button
              type="button"
              onClick={() => setAuthMode(authMode === 'signup' ? 'signin' : 'signup')}
              className="w-full text-gray-600 text-sm hover:text-black transition-colors"
            >
              {authMode === 'signup' ? 'Already have an account? Sign in' : "Don't have an account? Sign up"}
            </button>
          </form>

          <div className="mt-12 p-6 bg-gray-50 rounded-lg">
            <p className="text-xs text-gray-600 mb-3 font-medium">Setup Instructions:</p>
            <ol className="text-xs text-gray-500 space-y-2">
              <li>1. Create a free Supabase account at supabase.com</li>
              <li>2. Create a new project</li>
              <li>3. Go to Settings → API and copy your URL and anon key</li>
              <li>4. Replace the constants at the top of this code</li>
              <li>5. Create tables: payments, groups, group_members</li>
            </ol>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-gray-400">Loading...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white">
      {/* Header */}
      <div className="border-b border-gray-100">
        <div className="max-w-4xl mx-auto px-6 py-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-black rounded-xl flex items-center justify-center">
                <DollarSign className="text-white" size={20} />
              </div>
              <div>
                <h1 className="text-xl font-light tracking-tight">MayPay</h1>
                <p className="text-xs text-gray-500">{user.email}</p>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="text-gray-600 hover:text-black transition-colors p-2"
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 py-8">
        {/* View Toggle */}
        <div className="flex gap-2 mb-8">
          <button
            onClick={() => {
              setSelectedView('personal');
              setSelectedGroup(null);
            }}
            className={`flex-1 py-2 text-sm font-medium rounded-lg transition-colors ${
              selectedView === 'personal'
                ? 'bg-black text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            Personal
          </button>
          <button
            onClick={() => setSelectedView('group')}
            className={`flex-1 py-2 text-sm font-medium rounded-lg transition-colors ${
              selectedView === 'group'
                ? 'bg-black text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            Groups
          </button>
        </div>

        {/* Groups Section */}
        {selectedView === 'group' && (
          <div className="mb-8">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-medium text-gray-900">Your Groups</h2>
              <button
                onClick={() => setShowAddGroup(!showAddGroup)}
                className="text-xs text-gray-600 hover:text-black transition-colors"
              >
                + New Group
              </button>
            </div>

            {showAddGroup && (
              <form onSubmit={createGroup} className="bg-gray-50 rounded-lg p-4 mb-4 space-y-3">
                <input
                  type="text"
                  value={newGroup.name}
                  onChange={(e) => setNewGroup({...newGroup, name: e.target.value})}
                  placeholder="Group name"
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-black"
                  required
                />
                <input
                  type="text"
                  value={newGroup.member_emails}
                  onChange={(e) => setNewGroup({...newGroup, member_emails: e.target.value})}
                  placeholder="Member emails (comma-separated)"
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-black"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="px-4 py-2 bg-black text-white text-xs rounded-lg hover:bg-gray-800 transition-colors"
                  >
                    Create
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddGroup(false)}
                    className="px-4 py-2 text-xs text-gray-600 hover:text-black transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2">
              {groups.map((group) => (
                <button
                  key={group.id}
                  onClick={() => setSelectedGroup(group.id)}
                  className={`w-full text-left px-4 py-3 rounded-lg transition-colors ${
                    selectedGroup === group.id
                      ? 'bg-black text-white'
                      : 'bg-gray-50 text-gray-900 hover:bg-gray-100'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Users size={16} />
                    <span className="text-sm font-medium">{group.name}</span>
                  </div>
                </button>
              ))}
            </div>

            {groups.length === 0 && !showAddGroup && (
              <p className="text-center text-gray-400 text-sm py-8">No groups yet</p>
            )}
          </div>
        )}

        {/* Stats */}
        {(selectedView === 'personal' || selectedGroup) && (
          <div className="grid grid-cols-3 gap-4 mb-8">
            <div className="border border-gray-100 rounded-lg p-4">
              <p className="text-xs text-gray-500 mb-1">Unpaid</p>
              <p className="text-2xl font-light">${totalUnpaid.toFixed(2)}</p>
            </div>
            <div className="border border-gray-100 rounded-lg p-4">
              <p className="text-xs text-gray-500 mb-1">Paid</p>
              <p className="text-2xl font-light">{displayPayments.filter(p => p.is_paid).length}</p>
            </div>
            <div className="border border-gray-100 rounded-lg p-4">
              <p className="text-xs text-gray-500 mb-1">Total</p>
              <p className="text-2xl font-light">{displayPayments.length}</p>
            </div>
          </div>
        )}

        {/* Add Payment Button */}
        {(selectedView === 'personal' || selectedGroup) && (
          <button
            onClick={() => setShowAddPayment(!showAddPayment)}
            className="w-full mb-6 py-3 border-2 border-dashed border-gray-200 rounded-lg text-gray-600 hover:border-black hover:text-black transition-colors text-sm font-medium"
          >
            + Add Payment
          </button>
        )}

        {/* Add Payment Form */}
        {showAddPayment && (
          <form onSubmit={addPayment} className="bg-gray-50 rounded-lg p-6 mb-6 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <input
                type="text"
                value={newPayment.name}
                onChange={(e) => setNewPayment({...newPayment, name: e.target.value})}
                placeholder="Payment name"
                className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-black"
                required
              />
              <input
                type="number"
                step="0.01"
                value={newPayment.amount}
                onChange={(e) => setNewPayment({...newPayment, amount: e.target.value})}
                placeholder="Amount"
                className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-black"
                required
              />
              <select
                value={newPayment.type}
                onChange={(e) => setNewPayment({...newPayment, type: e.target.value})}
                className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-black"
              >
                <option value="bill">Bill</option>
                <option value="iou">IOU</option>
              </select>
              <input
                type="date"
                value={newPayment.due_date}
                onChange={(e) => setNewPayment({...newPayment, due_date: e.target.value})}
                className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-black"
              />
              {newPayment.type === 'iou' && (
                <input
                  type="text"
                  value={newPayment.person}
                  onChange={(e) => setNewPayment({...newPayment, person: e.target.value})}
                  placeholder="Person"
                  className="col-span-2 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-black"
                />
              )}
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="px-4 py-2 bg-black text-white text-sm rounded-lg hover:bg-gray-800 transition-colors"
              >
                Add
              </button>
              <button
                type="button"
                onClick={() => setShowAddPayment(false)}
                className="px-4 py-2 text-sm text-gray-600 hover:text-black transition-colors"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Payments List */}
        {(selectedView === 'personal' || selectedGroup) && (
          <div className="space-y-2">
            {displayPayments.length === 0 ? (
              <p className="text-center text-gray-400 text-sm py-12">No payments yet</p>
            ) : (
              displayPayments.map((payment) => (
                <div
                  key={payment.id}
                  className={`border rounded-lg p-4 transition-all ${
                    payment.is_paid ? 'border-gray-100 bg-gray-50' : 'border-gray-200 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <h3 className={`font-medium ${payment.is_paid ? 'text-gray-400 line-through' : 'text-gray-900'}`}>
                          {payment.name}
                        </h3>
                        <span className={`text-xs px-2 py-1 rounded ${
                          payment.type === 'bill' ? 'bg-blue-100 text-blue-700' : 'bg-green-100 text-green-700'
                        }`}>
                          {payment.type}
                        </span>
                      </div>
                      <div className="flex items-center gap-4 text-sm">
                        <span className={`font-medium ${payment.is_paid ? 'text-gray-400' : 'text-gray-900'}`}>
                          ${payment.amount.toFixed(2)}
                        </span>
                        {payment.due_date && (
                          <span className="text-gray-500 text-xs flex items-center gap-1">
                            <Calendar size={12} />
                            {new Date(payment.due_date).toLocaleDateString()}
                          </span>
                        )}
                        {payment.person && (
                          <span className="text-gray-500 text-xs">{payment.person}</span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => togglePaid(payment.id, payment.is_paid)}
                        className={`p-2 rounded-lg transition-colors ${
                          payment.is_paid
                            ? 'text-gray-400 hover:text-gray-600'
                            : 'text-green-600 hover:bg-green-50'
                        }`}
                      >
                        <Check size={18} />
                      </button>
                      <button
                        onClick={() => deletePayment(payment.id)}
                        className="p-2 text-gray-400 hover:text-red-600 transition-colors"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
