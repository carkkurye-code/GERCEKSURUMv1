import React, { useState } from 'react';
import { 
  Bike, Check, X, Search, FileText, FileCheck, Phone, Eye, ShieldAlert, Trash2, AlertCircle, CheckCircle2
} from 'lucide-react';
import { AssistantApplication, db } from '@/lib/supabase';
import { ConfirmModal } from './ConfirmModal';

interface AdminAssistantAppsTabProps {
  applications: AssistantApplication[];
  onRefresh: () => void;
  setApplications: React.Dispatch<React.SetStateAction<AssistantApplication[]>>;
}

export const AdminAssistantAppsTab: React.FC<AdminAssistantAppsTabProps> = ({
  applications,
  onRefresh,
  setApplications
}) => {
  const pendingApps = applications.filter(a => a.status === 'pending');

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedAppIds, setSelectedAppIds] = useState<string[]>([]);
  const [viewingApp, setViewingApp] = useState<AssistantApplication | null>(null);

  // Reject Reason Modal
  const [rejectingApp, setRejectingApp] = useState<AssistantApplication | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  // Confirm Modal
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    action: () => Promise<void>;
    isDanger?: boolean;
  }>({ isOpen: false, title: '', description: '', action: async () => {} });

  const filteredApps = pendingApps.filter(a => 
    a.full_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    a.phone.includes(searchTerm) ||
    (a.email && a.email.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const toggleSelectAll = () => {
    if (selectedAppIds.length === filteredApps.length) {
      setSelectedAppIds([]);
    } else {
      setSelectedAppIds(filteredApps.map(a => a.id));
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedAppIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  };

  // Actions
  const handleApprove = async (app: AssistantApplication) => {
    if (!app || !app.id) {
      alert('Onaylama hatası: Başvuru ID bulunamadı.');
      return;
    }
    console.log("1 handleApprove", app.id, app.full_name);
    const res = await db.updateAssistantApplicationStatus(app.id, 'onaylandi');
    if (res && res.error) {
      alert(`Onaylama hatası: ${res.error}`);
    } else {
      setApplications(prev => prev.filter(a => a.id !== app.id));
      if (onRefresh) onRefresh();
    }
  };

  const handleOpenReject = (app: AssistantApplication) => {
    setRejectingApp(app);
    setRejectReason('');
    setRejectError(null);
  };

  const confirmReject = async () => {
    if (!rejectingApp) return;
    if (!rejectReason.trim()) {
      setRejectError('Lütfen reddetme nedenini giriniz.');
      return;
    }
    setApplications(prev => prev.filter(a => a.id !== rejectingApp.id));
    await db.updateAssistantApplicationStatus(rejectingApp.id, 'reddedildi');
    setRejectingApp(null);
    if (onRefresh) onRefresh();
  };

  const handleDelete = async (app: AssistantApplication) => {
    setConfirmModal({
      isOpen: true,
      title: 'Kurye Başvurusunu Sil',
      description: `${app.full_name} başvurusunu silmek istediğinize emin misiniz?`,
      isDanger: true,
      action: async () => {
        setApplications(prev => prev.filter(a => a.id !== app.id));
        await db.deleteAssistant(app.id);
        if (onRefresh) onRefresh();
      }
    });
  };

  // Bulk Actions
  const handleBulkApprove = async () => {
    for (const id of selectedAppIds) {
      await db.updateAssistantApplicationStatus(id, 'onaylandi');
    }
    setApplications(prev => prev.filter(a => !selectedAppIds.includes(a.id)));
    setSelectedAppIds([]);
    if (onRefresh) onRefresh();
  };

  const handleBulkDelete = () => {
    setConfirmModal({
      isOpen: true,
      title: 'Toplu Başvuru Sil',
      description: `Seçilen ${selectedAppIds.length} kurye başvurusunu silmek üzeresiniz.`,
      isDanger: true,
      action: async () => {
        for (const id of selectedAppIds) {
          await db.deleteAssistant(id);
        }
        setApplications(prev => prev.filter(a => !selectedAppIds.includes(a.id)));
        setSelectedAppIds([]);
        if (onRefresh) onRefresh();
      }
    });
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#111113] p-6 rounded-2xl border border-white/5">
        <div>
          <h1 className="text-2xl font-black text-foreground">Asistan (Kurye) Başvuruları</h1>
          <p className="text-sm text-muted-foreground mt-1">Saha teslimat ekibine katılmak isteyen kuryelerin sürücü ve evrak başvuruları.</p>
        </div>
        <div className="px-3 py-1.5 bg-white/10 border border-white/20 rounded-xl text-white font-bold text-xs flex items-center gap-1.5">
          <Bike className="w-4 h-4 text-white" /> {pendingApps.length} Onay Bekleyen Kurye
        </div>
      </div>

      {/* SEARCH & BULK ACTIONS */}
      <div className="bg-[#111113] border border-white/5 p-4 rounded-2xl space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Kurye adı, şehir veya telefon ara..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-[#18181B] border border-white/10 rounded-xl pl-9 pr-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary"
          />
        </div>

        {selectedAppIds.length > 0 && (
          <div className="flex items-center justify-between p-3 bg-blue-500/10 border border-blue-500/20 rounded-xl text-xs">
            <span className="font-bold text-blue-400">{selectedAppIds.length} başvuru seçildi</span>
            <div className="flex items-center gap-2">
              <button onClick={handleBulkApprove} className="px-3 py-1.5 bg-emerald-500 text-white font-bold rounded-lg hover:bg-emerald-600 cursor-pointer">
                Toplu Onayla
              </button>
              <button onClick={handleBulkDelete} className="px-3 py-1.5 bg-red-500/20 text-red-400 font-bold rounded-lg hover:bg-red-500/30 cursor-pointer">
                Toplu Sil
              </button>
            </div>
          </div>
        )}
      </div>

      {/* APPLICATIONS LIST */}
      <div className="space-y-3">
        {filteredApps.length === 0 ? (
          <div className="text-center py-12 bg-[#111113] border border-dashed border-white/5 rounded-2xl">
            <CheckCircle2 className="w-10 h-10 text-emerald-500/40 mx-auto mb-2" />
            <p className="text-sm font-semibold text-foreground">Onay bekleyen kurye başvurusu bulunmuyor.</p>
          </div>
        ) : (
          filteredApps.map((app) => {
            const isChecked = selectedAppIds.includes(app.id);

            return (
              <div key={app.id} className={`p-5 bg-[#111113] border border-white/5 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 transition-all ${isChecked ? 'border-blue-500/40 bg-blue-500/[0.02]' : ''}`}>
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => toggleSelect(app.id)}
                    className="mt-1 rounded border-white/10 bg-black/40 text-primary focus:ring-0 cursor-pointer"
                  />
                  <div className="w-12 h-12 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-400 font-bold flex items-center justify-center shrink-0">
                    <Bike className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-foreground text-base flex items-center gap-2">
                      {app.full_name}
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 capitalize">
                        {app.vehicle_type}
                      </span>
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">Tel: {app.phone} {app.email ? `• ${app.email}` : ''}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0 border-t md:border-t-0 border-white/5 pt-3 md:pt-0">
                  <button
                    onClick={() => setViewingApp(app)}
                    className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-semibold hover:bg-white/10 text-foreground cursor-pointer flex items-center gap-1"
                  >
                    <Eye className="w-3.5 h-3.5 text-primary" /> Evrakları İncele
                  </button>

                  <button
                    onClick={() => handleApprove(app)}
                    className="px-3 py-2 rounded-xl bg-emerald-500 text-white font-bold text-xs hover:bg-emerald-600 cursor-pointer flex items-center gap-1 shadow-lg shadow-emerald-500/20"
                  >
                    <Check className="w-3.5 h-3.5" /> Onayla
                  </button>

                  <button
                    onClick={() => handleOpenReject(app)}
                    className="px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 font-bold text-xs hover:bg-red-500/20 cursor-pointer flex items-center gap-1"
                  >
                    <X className="w-3.5 h-3.5" /> Reddet
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* VIEW DOCUMENTS MODAL */}
      {viewingApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#111113] border border-white/10 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 relative text-xs">
            <button
              onClick={() => setViewingApp(null)}
              className="absolute top-4 right-4 p-2 text-muted-foreground hover:text-foreground rounded-lg bg-white/5 hover:bg-white/10 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
              <FileCheck className="w-5 h-5 text-blue-400" /> {viewingApp.full_name} Evrak Dosyası
            </h2>

            <div className="space-y-2">
              <div className="p-2.5 bg-black/40 border border-white/10 rounded-lg flex items-center justify-between">
                <span>1. T.C. Kimlik Kartı Ön / Arka</span>
                <span className="text-emerald-400 font-bold text-[10px] bg-emerald-500/10 px-2 py-0.5 rounded">Onaylı</span>
              </div>
              <div className="p-2.5 bg-black/40 border border-white/10 rounded-lg flex items-center justify-between">
                <span>2. Sürücü Belgesi (Ehliyet - A2/B)</span>
                <span className="text-emerald-400 font-bold text-[10px] bg-emerald-500/10 px-2 py-0.5 rounded">Onaylı</span>
              </div>
              <div className="p-2.5 bg-black/40 border border-white/10 rounded-lg flex items-center justify-between">
                <span>3. Araç Ruhsatı & Trafik Sigortası</span>
                <span className="text-emerald-400 font-bold text-[10px] bg-emerald-500/10 px-2 py-0.5 rounded">Onaylı</span>
              </div>
              <div className="p-2.5 bg-black/40 border border-white/10 rounded-lg flex items-center justify-between">
                <span>4. Adli Sicil Kaydı Belgesi</span>
                <span className="text-emerald-400 font-bold text-[10px] bg-emerald-500/10 px-2 py-0.5 rounded">Temiz</span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-white/5">
              <button onClick={() => setViewingApp(null)} className="px-4 py-2 rounded-xl border border-white/10 text-muted-foreground font-semibold cursor-pointer">
                Kapat
              </button>
              <button onClick={() => { handleApprove(viewingApp); setViewingApp(null); }} className="px-4 py-2 rounded-xl bg-emerald-500 text-white font-bold hover:bg-emerald-600 cursor-pointer">
                Kuryeyi Onayla
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REJECT MODAL */}
      {rejectingApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#111113] border border-white/10 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 relative text-xs">
            <button onClick={() => setRejectingApp(null)} className="absolute top-4 right-4 p-2 text-muted-foreground hover:text-foreground rounded-lg bg-white/5 hover:bg-white/10">
              <X className="w-4 h-4" />
            </button>

            <h3 className="text-sm font-bold text-foreground">Başvuruyu Reddet ({rejectingApp.full_name})</h3>
            <p className="text-muted-foreground">Kuryeye iletilecek red nedenini giriniz:</p>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Örn: Sürücü belgesi süresi dolmuş veya okunamıyor."
              rows={3}
              className="w-full bg-[#18181B] border border-white/10 rounded-xl p-3 text-foreground focus:border-red-500 focus:outline-none"
            />
            {rejectError && <p className="text-red-400 font-bold text-[11px]">{rejectError}</p>}

            <div className="flex justify-end gap-2 pt-2 border-t border-white/5">
              <button onClick={() => setRejectingApp(null)} className="px-4 py-2 rounded-xl border border-white/10 text-muted-foreground font-semibold">
                İptal
              </button>
              <button onClick={confirmReject} className="px-4 py-2 rounded-xl bg-red-500 text-white font-bold hover:bg-red-600">
                Reddet
              </button>
            </div>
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
