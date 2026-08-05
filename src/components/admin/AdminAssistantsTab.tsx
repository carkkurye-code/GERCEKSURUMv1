import React, { useState } from 'react';
import { 
  Bike, Search, Eye, Edit, Trash2, Key, MapPin, Check, X, ShieldAlert, 
  Phone, Mail, Star, Plus, Award, Activity, Navigation, FileCheck, AlertCircle, DollarSign, Clock
} from 'lucide-react';
import { Assistant, Order, db } from '@/lib/supabase';
import { ConfirmModal } from './ConfirmModal';

interface AdminAssistantsTabProps {
  assistants: Assistant[];
  orders: Order[];
  onRefresh: () => void;
  setAssistants: React.Dispatch<React.SetStateAction<Assistant[]>>;
}

export const AdminAssistantsTab: React.FC<AdminAssistantsTabProps> = ({
  assistants,
  orders,
  onRefresh,
  setAssistants
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedVehicle, setSelectedVehicle] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');

  const [viewingAssistant, setViewingAssistant] = useState<Assistant | null>(null);
  const [editingAssistant, setEditingAssistant] = useState<Assistant | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  // New Assistant State
  const [newAssistant, setNewAssistant] = useState<Partial<Assistant>>({
    full_name: '',
    phone: '',
    email: '',
    vehicle_type: 'motosiklet',
    status: 'aktif'
  });

  // Confirm Modal
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    action: () => Promise<void>;
    isDanger?: boolean;
  }>({ isOpen: false, title: '', description: '', action: async () => {} });

  const filteredAssistants = assistants.filter(a => {
    const matchesSearch = a.full_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          a.phone.includes(searchTerm) ||
                          (a.email || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesVehicle = !selectedVehicle || a.vehicle_type === selectedVehicle;
    const matchesStatus = !selectedStatus || a.status === selectedStatus;
    return matchesSearch && matchesVehicle && matchesStatus;
  });

  // Actions
  const handleToggleActive = async (asst: Assistant) => {
    const isCurrentlyActive = asst.status === 'aktif';
    const newStatus = isCurrentlyActive ? ('pasif' as const) : ('aktif' as const);
    setAssistants(prev => prev.map(a => a.id === asst.id ? { ...a, status: newStatus } : a));
    await db.updateAssistant(asst.id, { status: newStatus });
  };

  const handleSuspend = async (asst: Assistant) => {
    const isSuspended = asst.status === 'suspended';
    const newStatus = isSuspended ? ('aktif' as const) : ('suspended' as const);

    setConfirmModal({
      isOpen: true,
      title: isSuspended ? 'Asistanı Aktif Et' : 'Asistanı Askıya Al',
      description: `${asst.full_name} isimli kuryeyi ${isSuspended ? 'tekrar aktif yapmak' : 'askıya almak'} istediğinize emin misiniz?`,
      isDanger: !isSuspended,
      action: async () => {
        setAssistants(prev => prev.map(a => a.id === asst.id ? { ...a, status: newStatus } : a));
        await db.updateAssistant(asst.id, { status: newStatus });
      }
    });
  };

  const handleDelete = async (asst: Assistant) => {
    setConfirmModal({
      isOpen: true,
      title: 'Kurye Hesabını Sil',
      description: `${asst.full_name} kurye hesabını tamamen silmek istediğinize emin misiniz?`,
      isDanger: true,
      action: async () => {
        setAssistants(prev => prev.filter(a => a.id !== asst.id));
        await db.deleteAssistant(asst.id);
      }
    });
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAssistant.full_name || !newAssistant.phone) return;
    try {
      const created = await db.createAssistant(newAssistant);
      setAssistants(prev => [created, ...prev]);
      setIsCreateOpen(false);
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#111113] p-6 rounded-2xl border border-white/5">
        <div>
          <h1 className="text-2xl font-black text-foreground">Saha Asistanı (Kurye) Yönetimi</h1>
          <p className="text-sm text-muted-foreground mt-1">Saha kuryelerini, canlı konumlarını, araç tiplerini ve kazançlarını takip edin.</p>
        </div>
        <button
          onClick={() => setIsCreateOpen(true)}
          className="px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-bold hover:bg-primary/90 transition-all flex items-center gap-2 cursor-pointer shadow-lg shadow-primary/20 text-xs"
        >
          <Plus className="w-4 h-4" /> Yeni Asistan Ekle
        </button>
      </div>

      {/* FILTERS */}
      <div className="bg-[#111113] border border-white/5 p-4 rounded-2xl grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Kurye adı, telefon veya plaka ara..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-[#18181B] border border-white/10 rounded-xl pl-9 pr-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary"
          />
        </div>

        <select
          value={selectedVehicle}
          onChange={(e) => setSelectedVehicle(e.target.value)}
          className="bg-[#18181B] border border-white/10 rounded-xl px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary"
        >
          <option value="">Tüm Araç Tipleri</option>
          <option value="motosiklet">Motosiklet</option>
          <option value="bisiklet">Bisiklet</option>
          <option value="arac">Otomobil / Araç</option>
        </select>

        <select
          value={selectedStatus}
          onChange={(e) => setSelectedStatus(e.target.value)}
          className="bg-[#18181B] border border-white/10 rounded-xl px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary"
        >
          <option value="">Tüm Durumlar</option>
          <option value="aktif">Aktif / Görevde</option>
          <option value="pasif">Pasif</option>
          <option value="suspended">Askıya Alınmış</option>
        </select>
      </div>

      {/* ASSISTANTS GRID */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredAssistants.length === 0 ? (
          <div className="col-span-full text-center py-12 bg-[#111113] border border-dashed border-white/5 rounded-2xl text-muted-foreground text-sm">
            Kriterlere uygun asistan bulunamadı.
          </div>
        ) : (
          filteredAssistants.map(asst => (
            <div key={asst.id} className="bg-[#111113] border border-white/5 hover:border-white/10 rounded-2xl p-5 space-y-4 transition-all shadow-xl">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-400 font-bold text-lg flex items-center justify-center shrink-0">
                    <Bike className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-foreground text-sm flex items-center gap-1.5">
                      {asst.full_name}
                    </h3>
                    <p className="text-xs text-muted-foreground font-mono">{asst.phone}</p>
                    <p className="text-[11px] text-blue-400 capitalize font-medium">{asst.vehicle_type}</p>
                  </div>
                </div>

                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                  asst.status === 'görevde' ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20' :
                  asst.status === 'aktif' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' :
                  asst.status === 'suspended' ? 'bg-purple-500/10 text-purple-400 border border-purple-500/20' :
                  'bg-red-500/10 text-red-400 border border-red-500/20'
                }`}>
                  {asst.status}
                </span>
              </div>

              {/* Location Card */}
              <div className="p-3 bg-white/[0.02] border border-white/5 rounded-xl text-xs space-y-1">
                <div className="text-muted-foreground flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                  <span className="truncate">{asst.latitude && asst.longitude ? `Konum: ${asst.latitude.toFixed(4)}, ${asst.longitude.toFixed(4)}` : 'Konum Belirtilmedi'}</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-between gap-1 pt-1 border-t border-white/5 text-xs">
                <button
                  onClick={() => setViewingAssistant(asst)}
                  className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-foreground font-semibold cursor-pointer flex items-center gap-1"
                >
                  <Eye className="w-3.5 h-3.5 text-primary" /> Profil & Konum
                </button>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleToggleActive(asst)}
                    className={`p-1.5 rounded-lg border cursor-pointer ${
                      asst.status === 'aktif' ? 'bg-white/10 border-white/20 text-white' : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                    }`}
                    title={asst.status === 'aktif' ? 'Pasif Yap' : 'Aktif Yap'}
                  >
                    {asst.status === 'aktif' ? <X className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    onClick={() => handleSuspend(asst)}
                    className="p-1.5 rounded-lg bg-purple-500/10 border border-purple-500/20 text-purple-400 cursor-pointer"
                    title="Askıya Al"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete(asst)}
                    className="p-1.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 cursor-pointer"
                    title="Sil"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* VIEW ASSISTANT PROFILE MODAL */}
      {viewingAssistant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#111113] border border-white/10 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-5 relative text-xs">
            <button
              onClick={() => setViewingAssistant(null)}
              className="absolute top-4 right-4 p-2 text-muted-foreground hover:text-foreground rounded-lg bg-white/5 hover:bg-white/10 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3 border-b border-white/5 pb-4">
              <div className="w-12 h-12 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-400 font-bold flex items-center justify-center">
                <Bike className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-foreground">{viewingAssistant.full_name}</h2>
                <p className="text-muted-foreground">{viewingAssistant.phone} {viewingAssistant.email ? `• ${viewingAssistant.email}` : ''}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 bg-white/[0.02] border border-white/5 rounded-xl space-y-1.5">
                <div className="font-bold text-foreground">Asistan Bilgileri</div>
                <div><span className="text-muted-foreground">Araç Tipi:</span> <span className="capitalize">{viewingAssistant.vehicle_type}</span></div>
                <div><span className="text-muted-foreground">Durum:</span> <span className="capitalize">{viewingAssistant.status}</span></div>
              </div>

              <div className="p-3 bg-white/[0.02] border border-white/5 rounded-xl space-y-1.5">
                <div className="font-bold text-foreground">Sistem Detayları</div>
                <div><span className="text-muted-foreground">Kayıt Tarihi:</span> {new Date(viewingAssistant.created_at).toLocaleDateString('tr-TR')}</div>
              </div>
            </div>

            {/* Simulated Live Location Map Card */}
            <div className="p-4 bg-blue-500/5 border border-blue-500/20 rounded-xl space-y-2">
              <div className="font-bold text-blue-400 flex items-center gap-2">
                <Navigation className="w-4 h-4 animate-bounce" /> Canlı Saha Konum Takibi
              </div>
              <div className="w-full h-32 bg-[#18181B] rounded-lg border border-white/10 flex items-center justify-center text-muted-foreground font-mono">
                [GPS MAP - LAT: {viewingAssistant.latitude || 41.0082}, LNG: {viewingAssistant.longitude || 28.9784}]
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-white/5">
              <button
                onClick={() => setViewingAssistant(null)}
                className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-foreground font-semibold cursor-pointer"
              >
                Kapat
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CREATE NEW ASSISTANT MODAL */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#111113] border border-white/10 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 relative text-xs">
            <button
              onClick={() => setIsCreateOpen(false)}
              className="absolute top-4 right-4 p-2 text-muted-foreground hover:text-foreground rounded-lg bg-white/5 hover:bg-white/10 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
              <Plus className="w-5 h-5 text-primary" /> Yeni Saha Asistanı Kaydet
            </h2>

            <form onSubmit={handleCreateSubmit} className="space-y-3">
              <div>
                <label className="block text-muted-foreground mb-1 font-semibold">Ad Soyad</label>
                <input
                  type="text"
                  required
                  value={newAssistant.full_name}
                  onChange={(e) => setNewAssistant({ ...newAssistant, full_name: e.target.value })}
                  className="w-full bg-[#18181B] border border-white/10 rounded-xl p-2.5 text-foreground focus:border-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-muted-foreground mb-1 font-semibold">Telefon</label>
                  <input
                    type="text"
                    required
                    value={newAssistant.phone}
                    onChange={(e) => setNewAssistant({ ...newAssistant, phone: e.target.value })}
                    className="w-full bg-[#18181B] border border-white/10 rounded-xl p-2.5 text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-muted-foreground mb-1 font-semibold">E-posta</label>
                  <input
                    type="email"
                    value={newAssistant.email || ''}
                    onChange={(e) => setNewAssistant({ ...newAssistant, email: e.target.value })}
                    className="w-full bg-[#18181B] border border-white/10 rounded-xl p-2.5 text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-muted-foreground mb-1 font-semibold">Araç Tipi</label>
                <select
                  value={newAssistant.vehicle_type}
                  onChange={(e) => setNewAssistant({ ...newAssistant, vehicle_type: e.target.value as any })}
                  className="w-full bg-[#18181B] border border-white/10 rounded-xl p-2.5 text-foreground focus:border-primary focus:outline-none"
                >
                  <option value="motosiklet">Motosiklet</option>
                  <option value="bisiklet">Bisiklet</option>
                  <option value="arac">Otomobil / Araç</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-white/5">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 rounded-xl border border-white/10 text-muted-foreground font-semibold cursor-pointer"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-primary text-primary-foreground font-bold hover:bg-primary/90 cursor-pointer"
                >
                  Kaydet & Aktif Yap
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={confirmModal.isOpen}
        onClose={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
        onConfirm={confirmModal.action}
        title={confirmModal.title}
        description={confirmModal.description}
        isDanger={confirmModal.isDanger}
      />
    </div>
  );
};
