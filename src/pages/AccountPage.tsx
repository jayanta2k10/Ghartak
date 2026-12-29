import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LayoutDashboard, MapPin, Trash2, Truck, User } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiFetch } from '../lib/api';
import type { Address } from '../types';

export function AccountPage() {
  const { user, profile, openAuthModal, toast } = useStore();
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    setDisplayName(profile?.displayName || user.displayName || '');
    setPhone(profile?.phone || '');
    apiFetch<{ addresses: Address[] }>('/api/addresses', {}, true)
      .then((res) => setAddresses(res.addresses))
      .catch(() => undefined);
  }, [user, profile?.displayName, profile?.phone]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/account/profile', { method: 'PATCH', body: JSON.stringify({ displayName, phone }) }, true);
      toast('Profile updated!');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to update profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAddress = async (id: string) => {
    try {
      await apiFetch(`/api/addresses/${id}`, { method: 'DELETE' }, true);
      setAddresses((prev) => prev.filter((a) => a.id !== id));
      toast('Address removed', 'info');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not delete.', 'error');
    }
  };

  if (!user) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-20 text-center">
        <User className="mx-auto h-12 w-12 text-[#159447] mb-3" />
        <h1 className="font-display text-2xl font-extrabold text-[#202020]">Sign in to manage your account</h1>
        <button onClick={openAuthModal} className="mt-5 rounded-xl bg-[#159447] px-6 py-3 text-sm font-bold text-white">
          Sign in with Google
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#202020]">Account Settings</h1>
          <p className="text-sm text-[#5C635F]">{profile?.email} · Role: <span className="font-bold uppercase text-[#087333]">{profile?.role}</span></p>
        </div>
        <div className="flex flex-wrap gap-2">
          {profile?.role === 'admin' && (
            <Link to="/admin" className="inline-flex items-center gap-1.5 rounded-xl bg-[#159447] px-4 py-2 text-xs font-extrabold text-white">
              <LayoutDashboard className="h-4 w-4" /> Open Admin Console
            </Link>
          )}
          {(profile?.role === 'delivery' || profile?.role === 'admin') && (
            <Link to="/delivery" className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFD600] px-4 py-2 text-xs font-extrabold text-[#202020]">
              <Truck className="h-4 w-4" /> Open Delivery Partner App
            </Link>
          )}
        </div>
      </div>

      <form onSubmit={handleSave} className="rounded-3xl border border-[#E4E9E6] bg-white p-6 space-y-4">
        <h2 className="font-display text-lg font-extrabold text-[#202020]">Personal Information</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="text-xs font-bold text-[#5C635F]">Full Name</label>
            <input required value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="mt-1 w-full rounded-xl border border-[#E4E9E6] px-3.5 py-2.5 text-sm outline-none focus:border-[#159447]" />
          </div>
          <div>
            <label className="text-xs font-bold text-[#5C635F]">Mobile Number</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98640 XXXXX" className="mt-1 w-full rounded-xl border border-[#E4E9E6] px-3.5 py-2.5 text-sm outline-none focus:border-[#159447]" />
          </div>
        </div>
        <button disabled={saving} type="submit" className="rounded-xl bg-[#159447] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-[#087333]">
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </form>

      <section className="rounded-3xl border border-[#E4E9E6] bg-white p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-lg font-extrabold text-[#202020] flex items-center gap-2">
            <MapPin className="h-5 w-5 text-[#159447]" /> Saved Addresses ({addresses.length}/4)
          </h2>
          <Link to="/checkout" className="text-xs font-extrabold text-[#159447] hover:underline">Manage at Checkout</Link>
        </div>
        {addresses.length === 0 ? (
          <p className="text-xs text-[#5C635F]">No addresses saved yet. Add one during checkout.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {addresses.map((a) => (
              <div key={a.id} className="rounded-2xl border border-[#E4E9E6] p-4 flex justify-between gap-3">
                <div className="text-xs">
                  <span className="rounded bg-[#FFD600] px-2 py-0.5 text-[10px] font-extrabold">{a.label}</span>
                  <div className="font-bold text-[#202020] mt-1">{a.recipientName}</div>
                  <div className="text-[#5C635F]">{a.addressLine}, {a.area} - {a.pincode}</div>
                </div>
                <button onClick={() => handleDeleteAddress(a.id)} className="text-[#9CA3AF] hover:text-[#DC2626] self-start">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
