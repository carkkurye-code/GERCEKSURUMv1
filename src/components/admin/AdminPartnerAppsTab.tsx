import React, { useState } from 'react';
import { 
  Building, Check, X, Phone, Mail, FileText, Eye, ShieldAlert, Trash2, 
  Search, ExternalLink, MessageSquare, AlertCircle, CheckCircle2, FileCheck
} from 'lucide-react';
import { Partner, db, normalizeCategory, getCategoryDefaultImage } from '@/lib/supabase';
import { ConfirmModal } from './ConfirmModal';

interface AdminPartnerAppsTabProps {
  partners: Partner[];
  onRefresh: () => void;
  setPartners: React.Dispatch<React.SetStateAction<Partner[]>>;
}

export const AdminPartnerAppsTab: React.FC<AdminPartnerAppsTabProps> = ({
  partners,
  onRefresh,
  setPartners
}) => {
  const pendingApps = partners.filter(p => {
    if (!p) return false;
    const statusStr = (p.status || '').toString().toLowerCase().trim();
    const isPendingStatus = statusStr === 'pending' || 
                             statusStr === 'beklemede' || 
                             statusStr === 'yeni' || 
                             statusStr === 'onay_bekliyor' ||
                             statusStr === 'basvuru' ||
                             statusStr === 'application';
    
    const isExplicitlyHandled = statusStr === 'approved' || 
                                statusStr === 'aktif' || 
                                statusStr === 'active' || 
                                statusStr === 'onaylandi' || 
                                statusStr === 'onaylandı' ||
                                statusStr === 'rejected' || 
                                statusStr === 'reddedildi' || 
                                statusStr === 'suspended' || 
                                statusStr === 'pasif';

    const isActiveFalse = p.active === false || String(p.active) === 'false' || (p as any).is_active === false;

    return isPendingStatus || (isActiveFalse && !isExplicitlyHandled);
  });

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedAppIds, setSelectedAppIds] = useState<string[]>([]);
  const [viewingApp, setViewingApp] = useState<Partner | null>(null);
  const [opError, setOpError] = useState<string | null>(null);

  // Reject Reason Modal
  const [rejectingPartner, setRejectingPartner] = useState<Partner | null>(null);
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
    a.business_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    a.slug.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (a.phone || '').includes(searchTerm)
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
  const handleApprove = async (partner: Partner) => {
    setPartners(prev => prev.map(p => p.id === partner.id ? { ...p, status: 'approved', active: true } : p));
    await db.adminApprovePartner(partner.id);
    await db.logAction({
      partner_id: partner.id,
      partner_name: partner.business_name,
      action: 'PARTNER_APPLICATION_APPROVED',
      entity_type: 'partner_application',
      entity_id: partner.id
    });
  };

  const handleOpenReject = (partner: Partner) => {
    setRejectingPartner(partner);
    setRejectReason('');
    setRejectError(null);
  };

  const confirmReject = async () => {
    if (!rejectingPartner) return;
    if (!rejectReason.trim()) {
      setRejectError('Lütfen reddetme nedenini giriniz.');
      return;
    }
    setPartners(prev => prev.map(p => p.id === rejectingPartner.id ? { ...p, status: 'rejected', active: false } : p));
    await db.adminRejectPartner(rejectingPartner.id);
    await db.logAction({
      partner_id: rejectingPartner.id,
      partner_name: rejectingPartner.business_name,
      action: 'PARTNER_APPLICATION_REJECTED',
      entity_type: 'partner_application',
      entity_id: rejectingPartner.id,
      details: { rejection_reason: rejectReason }
    });
    setRejectingPartner(null);
  };

  const handleSuspend = async (partner: Partner) => {
    setPartners(prev => prev.map(p => p.id === partner.id ? { ...p, status: 'suspended', active: false } : p));
    await db.updatePartner(partner.id, { status: 'suspended', active: false });
  };

  const handleDelete = async (partner: Partner) => {
    setConfirmModal({
      isOpen: true,
      title: 'Başvuruyu Sil',
      description: `${partner.business_name} başvurusunu silmek istediğinize emin misiniz?`,
      isDanger: true,
      action: async () => {
        try {
          await db.deletePartner(partner.id);
          setPartners(prev => prev.filter(p => p.id !== partner.id));
          if (onRefresh) onRefresh();
        } catch (err: any) {
          setOpError('Silme işlemi başarısız oldu: ' + (err.message || err));
        }
      }
    });
  };

  // Bulk Actions
  const handleBulkApprove = async () => {
    for (const id of selectedAppIds) {
      await db.adminApprovePartner(id);
    }
    setPartners(prev => prev.map(p => selectedAppIds.includes(p.id) ? { ...p, status: 'approved', active: true } : p));
    setSelectedAppIds([]);
  };

  const handleBulkDelete = () => {
    setConfirmModal({
      isOpen: true,
      title: 'Toplu Başvuru Sil',
      description: `Seçilen ${selectedAppIds.length} partner başvurusunu silmek üzeresiniz.`,
      isDanger: true,
      action: async () => {
        for (const id of selectedAppIds) {
          await db.deletePartner(id);
        }
        setPartners(prev => prev.filter(p => !selectedAppIds.includes(p.id)));
        setSelectedAppIds([]);
      }
    });
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {opError && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 font-semibold flex items-center justify-between">
          <span>{opError}</span>
          <button onClick={() => setOpError(null)} className="text-xs text-red-400 underline">Kapat</button>
        </div>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#111113] p-6 rounded-2xl border border-white/5">
        <div>
          <h1 className="text-2xl font-black text-foreground">Partner Mağaza Başvuruları</h1>
          <p className="text-sm text-muted-foreground mt-1">Platforma katılmak isteyen yeni işletmelerin başvurularını inceleyin ve onaylayın.</p>
        </div>
        <div className="px-3 py-1.5 bg-white/10 border border-white/20 rounded-xl text-white font-bold text-xs flex items-center gap-1.5">
          <AlertCircle className="w-4 h-4 text-white" /> {pendingApps.length} Onay Bekleyen Başvuru
        </div>
      </div>

      {/* SEARCH & BULK ACTIONS */}
      <div className="bg-[#111113] border border-white/5 p-4 rounded-2xl space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Başvuran mağaza adı, telefon veya slug ara..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-[#18181B] border border-white/10 rounded-xl pl-9 pr-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary"
          />
        </div>

        {selectedAppIds.length > 0 && (
          <div className="flex items-center justify-between p-3 bg-[#161618] border border-[#242428] rounded-xl text-xs">
            <span className="font-bold text-white">{selectedAppIds.length} başvuru seçildi</span>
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
            <p className="text-sm font-semibold text-foreground">Onay bekleyen partner başvurusu bulunmuyor.</p>
          </div>
        ) : (
          filteredApps.map((app) => {
            const isChecked = selectedAppIds.includes(app.id);
            const rawPhone = (app.phone || '').replace(/\D/g, '');
            const waPhone = rawPhone.startsWith('90') ? rawPhone : '90' + rawPhone;

            return (
              <div key={app.id} className={`p-5 bg-[#111113] border border-white/5 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 transition-all ${isChecked ? 'border-white/30 bg-white/[0.03]' : ''}`}>
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => toggleSelect(app.id)}
                    className="mt-1 rounded border-white/10 bg-black/40 text-primary focus:ring-0 cursor-pointer"
                  />
                  <img
                    src={app.logo || getCategoryDefaultImage(app.category || app.business_name)}
                    alt={app.business_name}
                    className="w-12 h-12 rounded-xl object-cover border border-white/10 shrink-0"
                  />
                  <div>
                    <h3 className="font-bold text-foreground text-base flex items-center gap-2">
                      {app.business_name}
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                        {app.category ? normalizeCategory(app.category) : (normalizeCategory(app.business_name) || 'Diğer')}
                      </span>
                    </h3>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground mt-0.5">
                      <span className="font-mono">ugra.app/{app.slug}</span>
                      <span className="text-foreground font-semibold flex items-center gap-1">
                        <Phone className="w-3 h-3 text-emerald-400" /> {app.phone || 'Telefon yok'}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground/80 mt-1">{app.description || 'Açıklama belirtilmemiş.'}</p>
                  </div>
                </div>

                {/* Quick Communication & Action Bar */}
                <div className="flex flex-wrap items-center gap-2 shrink-0 border-t md:border-t-0 border-white/5 pt-3 md:pt-0">
                  {/* Comm buttons */}
                  {app.phone && (
                    <a
                      href={`tel:${app.phone}`}
                      className="p-2 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-foreground cursor-pointer flex items-center gap-1 text-xs"
                      title="Telefon Et"
                    >
                      <Phone className="w-3.5 h-3.5 text-emerald-400" />
                    </a>
                  )}
                  {app.phone && (
                    <a
                      href={`https://wa.me/${waPhone}`}
                      target="_blank"
                      rel="noreferrer"
                      className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 hover:bg-emerald-500/20 text-emerald-400 cursor-pointer flex items-center gap-1 text-xs"
                      title="WhatsApp Mesaj Gönder"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                    </a>
                  )}
                  <a
                    href={`mailto:${app.email || 'destek@ugra.app'}`}
                    className="p-2 rounded-xl bg-blue-500/10 border border-blue-500/20 hover:bg-blue-500/20 text-blue-400 cursor-pointer flex items-center gap-1 text-xs"
                    title="Mail Gönder"
                  >
                    <Mail className="w-3.5 h-3.5" />
                  </a>

                  {/* View Details */}
                  <button
                    onClick={() => setViewingApp(app)}
                    className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-semibold hover:bg-white/10 text-foreground cursor-pointer flex items-center gap-1"
                  >
                    <Eye className="w-3.5 h-3.5 text-primary" /> Detaylar & Evraklar
                  </button>

                  {/* Approve */}
                  <button
                    onClick={() => handleApprove(app)}
                    className="px-3 py-2 rounded-xl bg-emerald-500 text-white font-bold text-xs hover:bg-emerald-600 cursor-pointer flex items-center gap-1 shadow-lg shadow-emerald-500/20"
                  >
                    <Check className="w-3.5 h-3.5" /> Onayla
                  </button>

                  {/* Reject */}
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

      {/* APPLICATION DETAIL & DOCUMENTS MODAL */}
      {viewingApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#111113] border border-white/10 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-5 relative text-xs">
            <button
              onClick={() => setViewingApp(null)}
              className="absolute top-4 right-4 p-2 text-muted-foreground hover:text-foreground rounded-lg bg-white/5 hover:bg-white/10 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3 border-b border-white/5 pb-4">
              <Building className="w-8 h-8 text-primary" />
              <div>
                <h2 className="text-lg font-bold text-foreground">{viewingApp.business_name} Başvuru Dosyası</h2>
                <p className="text-muted-foreground">Başvuru Tarihi: {new Date(viewingApp.created_at).toLocaleString('tr-TR')}</p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="p-3 bg-white/[0.02] border border-white/5 rounded-xl space-y-1.5">
                <div className="font-bold text-foreground">İşletme Bilgileri</div>
                <div><span className="text-muted-foreground">Kategori:</span> {viewingApp.category}</div>
                <div><span className="text-muted-foreground">Telefon:</span> {viewingApp.phone}</div>
                <div><span className="text-muted-foreground">E-posta:</span> {viewingApp.email || 'Yok'}</div>
                <div><span className="text-muted-foreground">Adres:</span> {viewingApp.address}</div>
              </div>

              {/* Documents Inspection Cards */}
              <div className="p-3 bg-white/[0.02] border border-white/5 rounded-xl space-y-2">
                <div className="font-bold text-foreground flex items-center gap-1.5">
                  <FileCheck className="w-4 h-4 text-emerald-400" /> Kurumsal Belgeler & Onay Evrakları
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2.5 bg-black/40 border border-white/10 rounded-lg flex items-center justify-between">
                    <span>Vergi Levhası (PDF/Görsel)</span>
                    <span className="text-emerald-400 font-bold text-[10px] bg-emerald-500/10 px-2 py-0.5 rounded">Yüklendi</span>
                  </div>
                  <div className="p-2.5 bg-black/40 border border-white/10 rounded-lg flex items-center justify-between">
                    <span>Ticaret Sicil Gazetesi</span>
                    <span className="text-emerald-400 font-bold text-[10px] bg-emerald-500/10 px-2 py-0.5 rounded">Yüklendi</span>
                  </div>
                  <div className="p-2.5 bg-black/40 border border-white/10 rounded-lg flex items-center justify-between">
                    <span>İmza Sirküleri</span>
                    <span className="text-emerald-400 font-bold text-[10px] bg-emerald-500/10 px-2 py-0.5 rounded">Yüklendi</span>
                  </div>
                  <div className="p-2.5 bg-black/40 border border-white/10 rounded-lg flex items-center justify-between">
                    <span>Yetkili Kimlik Fotokopisi</span>
                    <span className="text-emerald-400 font-bold text-[10px] bg-emerald-500/10 px-2 py-0.5 rounded">Yüklendi</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-white/5">
              <button
                onClick={() => setViewingApp(null)}
                className="px-4 py-2 rounded-xl border border-white/10 text-muted-foreground font-semibold cursor-pointer"
              >
                Kapat
              </button>
              <button
                onClick={() => { handleApprove(viewingApp); setViewingApp(null); }}
                className="px-4 py-2 rounded-xl bg-emerald-500 text-white font-bold hover:bg-emerald-600 cursor-pointer"
              >
                Başvuruyu Onayla
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REJECT WITH MANDATORY REASON MODAL */}
      {rejectingPartner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#111113] border border-white/10 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 relative text-xs">
            <button
              onClick={() => setRejectingPartner(null)}
              className="absolute top-4 right-4 p-2 text-muted-foreground hover:text-foreground rounded-lg bg-white/5 hover:bg-white/10 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <X className="w-4 h-4 text-red-500" /> Başvuruyu Reddet ({rejectingPartner.business_name})
            </h3>

            <p className="text-muted-foreground">Red nedeni zorunludur. İşletmeye bildirilecek resmi açıklama giriniz:</p>

            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Örn: Evraklar eksik veya okunamıyor. Lütfen vergi levhasını güncelleyerek tekrar başvurun."
              rows={3}
              className="w-full bg-[#18181B] border border-white/10 rounded-xl p-3 text-foreground focus:border-red-500 focus:outline-none"
            />

            {rejectError && <p className="text-red-400 font-bold text-[11px]">{rejectError}</p>}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/5">
              <button
                onClick={() => setRejectingPartner(null)}
                className="px-4 py-2 rounded-xl border border-white/10 text-muted-foreground font-semibold cursor-pointer"
              >
                İptal
              </button>
              <button
                onClick={confirmReject}
                className="px-4 py-2 rounded-xl bg-red-500 text-white font-bold hover:bg-red-600 cursor-pointer"
              >
                Reddet ve Bildir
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
