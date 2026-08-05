import React, { useState } from 'react';
import { 
  Bell, Send, Users, Building, Bike, MapPin, Layers, CheckCircle2, AlertCircle, Sparkles
} from 'lucide-react';
import { Partner, Assistant, OFFICIAL_PARTNER_CATEGORIES, db } from '@/lib/supabase';

interface AdminNotificationsTabProps {
  partners: Partner[];
  assistants: Assistant[];
}

export const AdminNotificationsTab: React.FC<AdminNotificationsTabProps> = ({
  partners,
  assistants
}) => {
  const [targetType, setTargetType] = useState<'all' | 'partners' | 'assistants' | 'city' | 'category'>('all');
  const [selectedCity, setSelectedCity] = useState('İstanbul');
  const [selectedCategory, setSelectedCategory] = useState(OFFICIAL_PARTNER_CATEGORIES[0] || 'Kahve');

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');

  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;

    await db.logAction({
      action: 'PUSH_NOTIFICATION_SENT',
      entity_type: 'notification',
      details: {
        target: targetType,
        city: targetType === 'city' ? selectedCity : undefined,
        category: targetType === 'category' ? selectedCategory : undefined,
        title,
        message
      }
    });

    setSuccessMsg(`Push bildirim başarıyla ${
      targetType === 'all' ? 'Tüm Kullanıcılara' :
      targetType === 'partners' ? 'Tüm Partner Mağazalara' :
      targetType === 'assistants' ? 'Tüm Kuryelere' :
      targetType === 'city' ? `${selectedCity} Şehrindeki Kullanıcılara` :
      `${selectedCategory} Kategorisindeki Mağazalara`
    } gönderildi!`);

    setTitle('');
    setMessage('');

    setTimeout(() => {
      setSuccessMsg(null);
    }, 4000);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#111113] p-6 rounded-2xl border border-white/5">
        <div>
          <h1 className="text-2xl font-black text-foreground">Push & Mobil Bildirim Merkezi</h1>
          <p className="text-sm text-muted-foreground mt-1">Platform genelindeki müşterilere, bayi mağazalarına veya kuryelere anlık bildirim gönderin.</p>
        </div>
        <div className="px-3 py-1.5 bg-primary/10 border border-primary/20 rounded-xl text-primary font-bold text-xs flex items-center gap-1.5">
          <Bell className="w-4 h-4" /> Anlık Duyuru Servisi
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Form Card */}
        <div className="lg:col-span-2 bg-[#111113] border border-white/5 rounded-2xl p-6 space-y-5">
          <h2 className="font-bold text-base text-foreground border-b border-white/5 pb-3">Bildirim Detayları</h2>

          {successMsg && (
            <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 p-4 rounded-xl text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <form onSubmit={handleSendNotification} className="space-y-4 text-xs font-medium">
            {/* Target Selection */}
            <div className="space-y-2">
              <label className="text-muted-foreground uppercase tracking-wider font-semibold text-[10px]">Hedef Kitle</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setTargetType('all')}
                  className={`p-3 rounded-xl border text-left flex flex-col gap-1 cursor-pointer transition-all ${
                    targetType === 'all' ? 'bg-primary/10 border-primary text-primary font-bold' : 'bg-[#1A1A1E] border-white/5 text-muted-foreground hover:text-white'
                  }`}
                >
                  <Users className="w-4 h-4" />
                  <span>Tüm Platform</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTargetType('partners')}
                  className={`p-3 rounded-xl border text-left flex flex-col gap-1 cursor-pointer transition-all ${
                    targetType === 'partners' ? 'bg-primary/10 border-primary text-primary font-bold' : 'bg-[#1A1A1E] border-white/5 text-muted-foreground hover:text-white'
                  }`}
                >
                  <Building className="w-4 h-4" />
                  <span>Sadece Partnerler</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTargetType('assistants')}
                  className={`p-3 rounded-xl border text-left flex flex-col gap-1 cursor-pointer transition-all ${
                    targetType === 'assistants' ? 'bg-primary/10 border-primary text-primary font-bold' : 'bg-[#1A1A1E] border-white/5 text-muted-foreground hover:text-white'
                  }`}
                >
                  <Bike className="w-4 h-4" />
                  <span>Sadece Kuryeler</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTargetType('city')}
                  className={`p-3 rounded-xl border text-left flex flex-col gap-1 cursor-pointer transition-all ${
                    targetType === 'city' ? 'bg-primary/10 border-primary text-primary font-bold' : 'bg-[#1A1A1E] border-white/5 text-muted-foreground hover:text-white'
                  }`}
                >
                  <MapPin className="w-4 h-4" />
                  <span>Belirli Şehir</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTargetType('category')}
                  className={`p-3 rounded-xl border text-left flex flex-col gap-1 cursor-pointer transition-all ${
                    targetType === 'category' ? 'bg-primary/10 border-primary text-primary font-bold' : 'bg-[#1A1A1E] border-white/5 text-muted-foreground hover:text-white'
                  }`}
                >
                  <Layers className="w-4 h-4" />
                  <span>Belirli Kategori</span>
                </button>
              </div>
            </div>

            {/* City Dropdown if target city */}
            {targetType === 'city' && (
              <div className="space-y-1">
                <label className="text-muted-foreground">Şehir Seçin</label>
                <select
                  value={selectedCity}
                  onChange={e => setSelectedCity(e.target.value)}
                  className="w-full bg-[#1A1A1E] border border-white/5 rounded-xl p-3 text-white focus:outline-none focus:border-primary"
                >
                  <option value="İstanbul">İstanbul</option>
                  <option value="Ankara">Ankara</option>
                  <option value="İzmir">İzmir</option>
                  <option value="Bursa">Bursa</option>
                  <option value="Antalya">Antalya</option>
                </select>
              </div>
            )}

            {/* Category Dropdown if target category */}
            {targetType === 'category' && (
              <div className="space-y-1">
                <label className="text-muted-foreground">Kategori Seçin</label>
                <select
                  value={selectedCategory}
                  onChange={e => setSelectedCategory(e.target.value)}
                  className="w-full bg-[#1A1A1E] border border-white/5 rounded-xl p-3 text-white focus:outline-none focus:border-primary"
                >
                  {OFFICIAL_PARTNER_CATEGORIES.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            )}

            {/* Title */}
            <div className="space-y-1">
              <label className="text-muted-foreground">Bildirim Başlığı</label>
              <input
                type="text"
                required
                placeholder="Örn: Hafta Sonu Fırsatı Geldi! 🚀"
                value={title}
                onChange={e => setTitle(e.target.value)}
                className="w-full bg-[#1A1A1E] border border-white/5 rounded-xl p-3 text-white focus:outline-none focus:border-primary"
              />
            </div>

            {/* Message */}
            <div className="space-y-1">
              <label className="text-muted-foreground">Bildirim İçeriği</label>
              <textarea
                rows={4}
                required
                placeholder="Tüm siparişlerinizde geçerli %20 indirim kuponunuz tanımlandı. Hemen sipariş verin!"
                value={message}
                onChange={e => setMessage(e.target.value)}
                className="w-full bg-[#1A1A1E] border border-white/5 rounded-xl p-3 text-white focus:outline-none focus:border-primary resize-none"
              />
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                className="bg-white hover:bg-[#E8E8E8] text-black font-extrabold px-6 py-3 rounded-xl flex items-center gap-2 border-0 cursor-pointer transition-all"
              >
                <Send className="w-4 h-4 text-black" /> Bildirimi Şimdi Gönder
              </button>
            </div>
          </form>
        </div>

        {/* Live Preview Card */}
        <div className="bg-[#111113] border border-white/5 rounded-2xl p-6 space-y-4">
          <h3 className="font-bold text-sm text-muted-foreground uppercase tracking-wider">Mobil Önizleme</h3>
          <div className="bg-[#1A1A1E] border border-white/10 rounded-2xl p-4 space-y-2 shadow-2xl">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <div className="flex items-center gap-1.5 font-bold text-white">
                <div className="w-5 h-5 rounded-lg bg-white text-black flex items-center justify-center font-black text-[9px]">U</div>
                UĞRA
              </div>
              <span>şimdi</span>
            </div>
            <div className="font-extrabold text-sm text-white leading-snug">
              {title || 'Bildirim Başlığı Buraya Gelir'}
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {message || 'Bildirim açıklaması ve detayları burada görüntülenecektir.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
