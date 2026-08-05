import React, { useState } from 'react';
import { 
  ShieldCheck, Plus, UserCheck, Key, Lock, Mail, Edit, Trash2, Check, X, ShieldAlert
} from 'lucide-react';
import { AdminRoleUser, db } from '@/lib/supabase';
import { ConfirmModal } from './ConfirmModal';

interface AdminRolesTabProps {
  adminUsers: AdminRoleUser[];
  onRefresh: () => void;
  setAdminUsers: React.Dispatch<React.SetStateAction<AdminRoleUser[]>>;
}

export const AdminRolesTab: React.FC<AdminRolesTabProps> = ({
  adminUsers,
  onRefresh,
  setAdminUsers
}) => {
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<'super_admin' | 'admin' | 'operasyon' | 'destek' | 'finans' | 'pazarlama'>('operasyon');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    action: () => Promise<void>;
    isDanger?: boolean;
  }>({ isOpen: false, title: '', description: '', action: async () => {} });

  const roleLabels: Record<string, string> = {
    super_admin: 'Süper Yönetici (Full Root)',
    admin: 'Yönetici (Genel Yetki)',
    operasyon: 'Operasyon Sorumlusu',
    destek: 'Destek & Çağrı Merkezi',
    finans: 'Finans & Muhasebe',
    pazarlama: 'Pazarlama & Banner'
  };

  const handleToggleActive = async (u: AdminRoleUser) => {
    const updated = adminUsers.map(item => item.id === u.id ? { ...item, active: !item.active } : item);
    setAdminUsers(updated);
    await db.saveAdminUsers(updated);
  };

  const handleDeleteUser = async (u: AdminRoleUser) => {
    setErrorMsg(null);
    if (u.role === 'super_admin') {
      setErrorMsg('Süper Yönetici hesabı silinemez.');
      return;
    }
    setConfirmModal({
      isOpen: true,
      title: 'Yönetici Hesabını Sil',
      description: `${u.name} kullanıcısının admin yetkilerini silmek istediğinize emin misiniz?`,
      isDanger: true,
      action: async () => {
        const updated = adminUsers.filter(item => item.id !== u.id);
        setAdminUsers(updated);
        await db.saveAdminUsers(updated);
      }
    });
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim()) return;

    const newUser: AdminRoleUser = {
      id: 'adm_' + Date.now(),
      name: newName.trim(),
      email: newEmail.trim(),
      role: newRole,
      active: true,
      created_at: new Date().toISOString(),
      last_login: new Date().toISOString()
    };

    const updated = [...adminUsers, newUser];
    setAdminUsers(updated);
    await db.saveAdminUsers(updated);

    setNewName('');
    setNewEmail('');
    setIsAddOpen(false);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {errorMsg && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 font-semibold flex items-center justify-between">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)} className="text-xs text-red-400 underline">Kapat</button>
        </div>
      )}
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#111113] p-6 rounded-2xl border border-white/5">
        <div>
          <h1 className="text-2xl font-black text-foreground">Rol & İzin Yönetimi</h1>
          <p className="text-sm text-muted-foreground mt-1">Admin paneline erişebilen personel rollerini ve erişim seviyelerini yönetin.</p>
        </div>
        <button
          onClick={() => setIsAddOpen(true)}
          className="bg-white hover:bg-[#E8E8E8] text-black px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border-0"
        >
          <Plus className="w-4 h-4 text-black" /> Yeni Yönetici Yetkilendir
        </button>
      </div>

      {/* Users Table */}
      <div className="bg-[#111113] border border-white/5 rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-foreground">
            <thead className="bg-white/[0.02] border-b border-white/5 text-muted-foreground uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-5 py-3.5">Yönetici Adı</th>
                <th className="px-5 py-3.5">E-posta</th>
                <th className="px-5 py-3.5">Rol Derecesi</th>
                <th className="px-5 py-3.5">Son Giriş</th>
                <th className="px-5 py-3.5">Durum</th>
                <th className="px-5 py-3.5 text-right">İşlemler</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {adminUsers.map(u => (
                <tr key={u.id} className="hover:bg-white/[0.01]">
                  <td className="px-5 py-3.5 font-bold flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-primary" />
                    {u.name}
                  </td>
                  <td className="px-5 py-3.5 font-mono text-muted-foreground">{u.email}</td>
                  <td className="px-5 py-3.5">
                    <span className="px-2.5 py-1 rounded-lg text-[10px] font-extrabold bg-primary/10 text-primary border border-primary/20">
                      {roleLabels[u.role] || u.role}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 font-mono text-muted-foreground">
                    {u.last_login ? new Date(u.last_login).toLocaleString('tr-TR') : 'Henüz girilmedi'}
                  </td>
                  <td className="px-5 py-3.5">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${u.active ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'}`}>
                      {u.active ? 'Aktif' : 'Pasif'}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right space-x-2">
                    <button
                      onClick={() => handleToggleActive(u)}
                      className="px-2.5 py-1 bg-white/5 hover:bg-white/10 rounded-lg text-muted-foreground hover:text-white font-bold border-0 cursor-pointer"
                    >
                      {u.active ? 'Pasife Al' : 'Aktif Et'}
                    </button>
                    {u.role !== 'super_admin' && (
                      <button
                        onClick={() => handleDeleteUser(u)}
                        className="p-1.5 bg-red-500/10 text-red-400 hover:bg-red-500/20 rounded-lg border-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ADD USER MODAL */}
      {isAddOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#111113] border border-white/5 rounded-2xl w-full max-w-md p-6 space-y-5 shadow-2xl">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-lg text-white">Yeni Yönetici / Personel Ekle</h3>
              <button onClick={() => setIsAddOpen(false)} className="text-muted-foreground hover:text-white border-0 bg-transparent cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="space-y-4 text-xs font-medium">
              <div className="space-y-1">
                <label className="text-muted-foreground">Ad Soyad</label>
                <input
                  type="text"
                  required
                  placeholder="Ahmet Yılmaz"
                  value={newName}
                  onChange={e => setNewName(e.target.value)}
                  className="w-full bg-[#1A1A1E] border border-white/5 rounded-xl p-3 text-white focus:outline-none focus:border-primary"
                />
              </div>

              <div className="space-y-1">
                <label className="text-muted-foreground">E-posta Adresi</label>
                <input
                  type="email"
                  required
                  placeholder="ahmet@ugra.app"
                  value={newEmail}
                  onChange={e => setNewEmail(e.target.value)}
                  className="w-full bg-[#1A1A1E] border border-white/5 rounded-xl p-3 text-white focus:outline-none focus:border-primary font-mono"
                />
              </div>

              <div className="space-y-1">
                <label className="text-muted-foreground">Rol Seviyesi</label>
                <select
                  value={newRole}
                  onChange={e => setNewRole(e.target.value as any)}
                  className="w-full bg-[#1A1A1E] border border-white/5 rounded-xl p-3 text-white focus:outline-none focus:border-primary"
                >
                  <option value="operasyon">Operasyon Sorumlusu</option>
                  <option value="destek">Destek & Çağrı Merkezi</option>
                  <option value="finans">Finans & Muhasebe</option>
                  <option value="pazarlama">Pazarlama & Banner</option>
                  <option value="admin">Yönetici (Genel Yetki)</option>
                </select>
              </div>

              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-transparent border border-[#2E2E34] text-white font-bold hover:bg-[#2E2E34]/50 cursor-pointer"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-white hover:bg-[#E8E8E8] text-black font-bold cursor-pointer border-0"
                >
                  Yetkilendir
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={confirmModal.isOpen}
        title={confirmModal.title}
        description={confirmModal.description}
        isDanger={confirmModal.isDanger}
        onConfirm={async () => {
          await confirmModal.action();
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
        }}
        onClose={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};
