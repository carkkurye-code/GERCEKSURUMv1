import React, { useState } from 'react';
import { 
  Users, Search, Eye, Key, ShieldAlert, Trash2, Ban, MapPin, ShoppingBag, Heart, Ticket, Bell, X, Phone, Mail, Check
} from 'lucide-react';
import { Order, db } from '@/lib/supabase';
import { ConfirmModal } from './ConfirmModal';

interface AdminCustomersTabProps {
  customers: any[];
  orders: Order[];
  onRefresh: () => void;
  setCustomers: React.Dispatch<React.SetStateAction<any[]>>;
}

export const AdminCustomersTab: React.FC<AdminCustomersTabProps> = ({
  customers,
  orders,
  onRefresh,
  setCustomers
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');

  const [viewingCustomer, setViewingCustomer] = useState<any | null>(null);
  const [custSubTab, setCustSubTab] = useState<'orders' | 'addresses' | 'coupons' | 'notifications'>('orders');

  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    action: () => Promise<void>;
    isDanger?: boolean;
    requireDoubleConfirmation?: boolean;
    prompt?: string;
  }>({ isOpen: false, title: '', description: '', action: async () => {} });

  const filteredCustomers = customers.filter(c => {
    const matchesSearch = (c.full_name || c.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                          (c.phone || '').includes(searchTerm) ||
                          (c.email || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = !selectedStatus || c.status === selectedStatus;
    return matchesSearch && matchesStatus;
  });

  // Actions
  const handleBanCustomer = (customer: any) => {
    const isBanned = customer.status === 'banned';
    setConfirmModal({
      isOpen: true,
      title: isBanned ? 'Yasağı Kaldır' : 'Müşteriyi Platformdan Yasakla',
      description: `${customer.full_name || customer.name} kullanıcısını ${isBanned ? 'yasağını kaldırmak' : 'kalıcı olarak yasaklamak'} istediğinize emin misiniz?`,
      isDanger: !isBanned,
      requireDoubleConfirmation: !isBanned,
      prompt: 'KULLANICIYI YASAKLA',
      action: async () => {
        const newStatus = isBanned ? 'aktif' : 'banned';
        setCustomers(prev => prev.map(c => c.id === customer.id ? { ...c, status: newStatus } : c));
        await db.updateCustomerStatus(customer.id, newStatus);
      }
    });
  };

  const handleSuspendCustomer = (customer: any) => {
    const isSuspended = customer.status === 'suspended';
    setConfirmModal({
      isOpen: true,
      title: isSuspended ? 'Hesabı Tekrar Aç' : 'Müşteriyi Geçici Askıya Al',
      description: `${customer.full_name || customer.name} kullanıcısının hesabını ${isSuspended ? 'tekrar aktif yapmak' : 'geçici olarak askıya almak'} üzeresiniz.`,
      isDanger: !isSuspended,
      action: async () => {
        const newStatus = isSuspended ? 'aktif' : 'suspended';
        setCustomers(prev => prev.map(c => c.id === customer.id ? { ...c, status: newStatus } : c));
        await db.updateCustomerStatus(customer.id, newStatus);
      }
    });
  };

  const handleDeleteCustomer = (customer: any) => {
    setConfirmModal({
      isOpen: true,
      title: 'Müşteri Hesabını Sil',
      description: `${customer.full_name || customer.name} hesabını silmek istediğinize emin misiniz?`,
      isDanger: true,
      action: async () => {
        setCustomers(prev => prev.filter(c => c.id !== customer.id));
        await db.deleteCustomer(customer.id);
      }
    });
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#111113] p-6 rounded-2xl border border-white/5">
        <div>
          <h1 className="text-2xl font-black text-foreground">Müşteri Yönetim Merkezi</h1>
          <p className="text-sm text-muted-foreground mt-1">Platformdaki tüm son kullanıcı hesaplarını, sipariş geçmişlerini ve durumlarını yönetin.</p>
        </div>
        <div className="px-3 py-1.5 bg-purple-500/10 border border-purple-500/20 rounded-xl text-purple-400 font-bold text-xs flex items-center gap-1.5">
          <Users className="w-4 h-4" /> Toplam {customers.length} Müşteri
        </div>
      </div>

      {/* FILTER */}
      <div className="bg-[#111113] border border-white/5 p-4 rounded-2xl grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Müşteri adı, e-posta veya telefon ara..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-[#18181B] border border-white/10 rounded-xl pl-9 pr-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary"
          />
        </div>

        <select
          value={selectedStatus}
          onChange={(e) => setSelectedStatus(e.target.value)}
          className="bg-[#18181B] border border-white/10 rounded-xl px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary"
        >
          <option value="">Tüm Müşteri Durumları</option>
          <option value="aktif">Aktif Müşteriler</option>
          <option value="suspended">Askıdaki Müşteriler</option>
          <option value="banned">Yasaklı Müşteriler</option>
        </select>
      </div>

      {/* TABLE */}
      <div className="bg-[#111113] border border-white/5 rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-white/5 bg-white/[0.02] text-xs font-bold text-muted-foreground uppercase tracking-wider">
                <th className="p-4">Müşteri</th>
                <th className="p-4">İletişim</th>
                <th className="p-4 text-center">Toplam Sipariş</th>
                <th className="p-4 text-center">Durum</th>
                <th className="p-4 text-center">İşlemler</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-12 text-sm text-muted-foreground">
                    Müşteri kaydı bulunamadı.
                  </td>
                </tr>
              ) : (
                filteredCustomers.map((cust, idx) => {
                  const custOrders = orders.filter(o => o.customer_phone === cust.phone || o.customer_name === (cust.full_name || cust.name));
                  const customerKey = cust.id || cust.phone || `cust-${idx}`;

                  return (
                    <tr key={customerKey} className="hover:bg-white/[0.02] transition-colors">
                      <td className="p-4 font-bold text-foreground">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-purple-500/10 text-purple-400 font-bold text-xs flex items-center justify-center shrink-0">
                            {(cust.full_name || cust.name || 'M')[0]}
                          </div>
                          <div>
                            <div>{cust.full_name || cust.name || 'Müşteri'}</div>
                            <div className="text-[10px] text-muted-foreground font-mono">ID: #{String(cust.id || '').substring(0, 8)}</div>
                          </div>
                        </div>
                      </td>
                      <td className="p-4 text-xs space-y-0.5">
                        <div className="text-foreground">{cust.phone || 'Telefon yok'}</div>
                        <div className="text-muted-foreground">{cust.email || 'E-posta yok'}</div>
                      </td>
                      <td className="p-4 text-center font-bold text-primary">
                        {custOrders.length} Sipariş
                      </td>
                      <td className="p-4 text-center">
                        {cust.status === 'banned' ? (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase bg-red-500/10 text-red-400 border border-red-500/20">
                            YASAKLI
                          </span>
                        ) : cust.status === 'suspended' ? (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase bg-white/10 text-white border border-white/20">
                            ASKIDA
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                            AKTİF
                          </span>
                        )}
                      </td>
                      <td className="p-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => { setViewingCustomer(cust); setCustSubTab('orders'); }}
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-muted-foreground hover:text-foreground cursor-pointer"
                            title="Profil & Geçmiş"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleSuspendCustomer(cust)}
                            className="p-1.5 rounded-lg bg-white/10 border border-white/20 text-white hover:bg-white/20 cursor-pointer"
                            title={cust.status === 'suspended' ? 'Hesabı Aç' : 'Askıya Al'}
                          >
                            <ShieldAlert className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleBanCustomer(cust)}
                            className="p-1.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 cursor-pointer"
                            title={cust.status === 'banned' ? 'Yasağı Kaldır' : 'Platformdan Yasakla'}
                          >
                            <Ban className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteCustomer(cust)}
                            className="p-1.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 cursor-pointer"
                            title="Sil"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* CUSTOMER DETAIL MODAL */}
      {viewingCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#111113] border border-white/10 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-5 relative text-xs">
            <button onClick={() => setViewingCustomer(null)} className="absolute top-4 right-4 p-2 text-muted-foreground hover:text-foreground rounded-lg bg-white/5 hover:bg-white/10">
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3 border-b border-white/5 pb-4">
              <div className="w-12 h-12 rounded-full bg-purple-500/10 border border-purple-500/20 text-purple-400 font-bold text-lg flex items-center justify-center">
                {(viewingCustomer.full_name || viewingCustomer.name || 'M')[0]}
              </div>
              <div>
                <h2 className="text-lg font-bold text-foreground">{viewingCustomer.full_name || viewingCustomer.name}</h2>
                <p className="text-muted-foreground">{viewingCustomer.email} • {viewingCustomer.phone}</p>
              </div>
            </div>

            {/* Sub Tabs */}
            <div className="flex items-center gap-2 border-b border-white/5 pb-2">
              <button
                onClick={() => setCustSubTab('orders')}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${custSubTab === 'orders' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}
              >
                Sipariş Geçmişi
              </button>
              <button
                onClick={() => setCustSubTab('addresses')}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${custSubTab === 'addresses' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}
              >
                Kayıtlı Adresler
              </button>
              <button
                onClick={() => setCustSubTab('coupons')}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${custSubTab === 'coupons' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}
              >
                Kullanılan Kuponlar
              </button>
            </div>

            {custSubTab === 'orders' && (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {orders.filter(o => o.customer_phone === viewingCustomer.phone || o.customer_name === (viewingCustomer.full_name || viewingCustomer.name)).map((o, idx) => (
                  <div key={o.id || `ord-${idx}`} className="p-3 bg-white/[0.02] border border-white/5 rounded-xl flex items-center justify-between">
                    <div>
                      <div className="font-bold text-foreground">Sipariş #{String(o.id || '').substring(0, 8)} - {o.total_price} ₺</div>
                      <div className="text-muted-foreground">{new Date(o.created_at).toLocaleString('tr-TR')}</div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full font-bold bg-primary/10 text-primary uppercase text-[10px]">
                      {o.status}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {custSubTab === 'addresses' && (
              <div className="p-4 bg-white/[0.02] border border-white/5 rounded-xl space-y-2">
                <div className="font-bold text-foreground">Ev Adresi</div>
                <div className="text-muted-foreground">{viewingCustomer.address || 'Maslak Mah. Büyükdere Cad. Sarıyer / İstanbul'}</div>
              </div>
            )}

            {custSubTab === 'coupons' && (
              <div className="p-4 bg-white/[0.02] border border-white/5 rounded-xl space-y-2">
                <div className="font-bold text-foreground">Tanımlı Hoş Geldin Kuponu</div>
                <div className="text-emerald-400 font-bold font-mono">HOŞGELDİN50 - 50 TL İndirim (Kullanıldı)</div>
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-white/5">
              <button onClick={() => setViewingCustomer(null)} className="px-4 py-2 bg-white/5 border border-white/10 rounded-xl text-foreground font-semibold">
                Kapat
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
        requireDoubleConfirmation={confirmModal.requireDoubleConfirmation}
        doubleConfirmationPrompt={confirmModal.prompt}
      />
    </div>
  );
};
