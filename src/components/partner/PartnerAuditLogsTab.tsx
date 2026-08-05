import React from 'react';
import { AuditLog } from '@/lib/supabase';
import { 
  History, 
  Shield, 
  Clock, 
  User, 
  Package, 
  Trash2, 
  Tag, 
  Megaphone, 
  Store, 
  Power, 
  ShoppingCart, 
  Layers, 
  Copy, 
  Calendar 
} from 'lucide-react';

interface PartnerAuditLogsTabProps {
  logs: AuditLog[];
}

export const PartnerAuditLogsTab: React.FC<PartnerAuditLogsTabProps> = ({ logs }) => {
  const getActionTitle = (action: string): string => {
    switch (action) {
      case 'PREP_TIME_CHANGED':
        return 'Hazırlık süresi güncellendi';
      case 'PRODUCT_CREATED':
        return 'Yeni ürün oluşturuldu';
      case 'PRODUCT_UPDATED':
        return 'Ürün bilgileri güncellendi';
      case 'PRODUCT_DELETED':
        return 'Ürün silindi';
      case 'PRICE_CHANGED':
        return 'Ürün fiyatı değiştirildi';
      case 'PRODUCT_DUPLICATED':
        return 'Ürün kopyalandı';
      case 'BULK_PRICE_UPDATED':
        return 'Toplu fiyat güncellendi';
      case 'BULK_STOCK_UPDATED':
        return 'Toplu stok güncellendi';
      case 'CAMPAIGN_CREATED':
        return 'Yeni kampanya oluşturuldu';
      case 'CAMPAIGN_UPDATED':
        return 'Kampanya bilgileri güncellendi';
      case 'CAMPAIGN_STOPPED':
        return 'Kampanya durduruldu';
      case 'STORE_UPDATED':
      case 'BUSINESS_INFO_UPDATED':
        return 'Mağaza bilgileri güncellendi';
      case 'OPERATING_STATUS_CHANGED':
        return 'Çalışma durumu güncellendi';
      case 'ORDER_STATUS_CHANGED':
        return 'Sipariş durumu güncellendi';
      case 'ORDER_DELETED':
        return 'Sipariş silindi';
      case 'STORE_LOGO_UPDATED':
        return 'Mağaza logosu güncellendi';
      case 'STORE_WORKING_HOURS_UPDATED':
        return 'Çalışma saatleri güncellendi';
      default:
        return action.replace(/_/g, ' ').toLowerCase().replace(/^\w/, c => c.toUpperCase());
    }
  };

  const getActionIcon = (action: string) => {
    switch (action) {
      case 'PREP_TIME_CHANGED':
        return <Clock className="w-4 h-4 text-zinc-300" />;
      case 'OPERATING_STATUS_CHANGED':
        return <Power className="w-4 h-4 text-emerald-400" />;
      case 'PRODUCT_CREATED':
      case 'PRODUCT_UPDATED':
        return <Package className="w-4 h-4 text-blue-400" />;
      case 'PRODUCT_DUPLICATED':
        return <Copy className="w-4 h-4 text-cyan-400" />;
      case 'PRODUCT_DELETED':
        return <Trash2 className="w-4 h-4 text-rose-400" />;
      case 'PRICE_CHANGED':
      case 'BULK_PRICE_UPDATED':
        return <Tag className="w-4 h-4 text-emerald-400" />;
      case 'BULK_STOCK_UPDATED':
        return <Layers className="w-4 h-4 text-purple-400" />;
      case 'CAMPAIGN_CREATED':
      case 'CAMPAIGN_UPDATED':
      case 'CAMPAIGN_STOPPED':
        return <Megaphone className="w-4 h-4 text-zinc-300" />;
      case 'STORE_UPDATED':
      case 'BUSINESS_INFO_UPDATED':
      case 'STORE_LOGO_UPDATED':
      case 'STORE_WORKING_HOURS_UPDATED':
        return <Store className="w-4 h-4 text-indigo-400" />;
      case 'ORDER_STATUS_CHANGED':
      case 'ORDER_DELETED':
        return <ShoppingCart className="w-4 h-4 text-sky-400" />;
      default:
        return <History className="w-4 h-4 text-primary" />;
    }
  };

  const formatDate = (dateString: string) => {
    try {
      const d = new Date(dateString);
      if (isNaN(d.getTime())) return dateString;
      return d.toLocaleString('tr-TR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return dateString;
    }
  };

  const renderDetails = (log: AuditLog) => {
    const details = log.details || {};
    const action = log.action;

    if (action === 'PREP_TIME_CHANGED') {
      const oldVal = details.old_prep_time !== undefined 
        ? `${details.old_prep_time} dakika` 
        : (details.prep_time ? `${details.prep_time + 5} dakika` : null);
      const newVal = (details.new_prep_time !== undefined ? details.new_prep_time : details.prep_time) !== undefined 
        ? `${details.new_prep_time ?? details.prep_time} dakika` 
        : null;

      return (
        <div className="space-y-1 text-xs text-gray-300">
          {oldVal && (
            <div className="flex items-center gap-2">
              <span className="text-gray-400 font-medium w-28">Önceki değer:</span>
              <span className="font-mono text-gray-300">{oldVal}</span>
            </div>
          )}
          {newVal && (
            <div className="flex items-center gap-2">
              <span className="text-gray-400 font-medium w-28">Yeni değer:</span>
              <span className="font-mono text-emerald-400 font-semibold">{newVal}</span>
            </div>
          )}
        </div>
      );
    }

    if (action === 'OPERATING_STATUS_CHANGED') {
      const mapStatus = (s: string) => {
        if (s === 'open') return 'Açık';
        if (s === 'busy') return 'Yoğun';
        if (s === 'closed') return 'Kapalı';
        if (s === 'temp_closed') return 'Geçici Kapalı';
        return s;
      };
      const oldStatus = details.old_status ? mapStatus(details.old_status) : null;
      const newStatus = details.new_status ? mapStatus(details.new_status) : (details.status ? mapStatus(details.status) : null);

      return (
        <div className="space-y-1 text-xs text-gray-300">
          {oldStatus && (
            <div className="flex items-center gap-2">
              <span className="text-gray-400 font-medium w-28">Önceki durum:</span>
              <span className="text-gray-300">{oldStatus}</span>
            </div>
          )}
          {newStatus && (
            <div className="flex items-center gap-2">
              <span className="text-gray-400 font-medium w-28">Yeni durum:</span>
              <span className="text-emerald-400 font-semibold">{newStatus}</span>
            </div>
          )}
        </div>
      );
    }

    if (action === 'PRODUCT_CREATED') {
      return (
        <div className="space-y-1 text-xs text-gray-300">
          {details.title && (
            <div className="flex items-center gap-2">
              <span className="text-gray-400 font-medium w-28">Ürün Adı:</span>
              <span className="font-semibold text-white">{details.title}</span>
            </div>
          )}
          {details.price !== undefined && (
            <div className="flex items-center gap-2">
              <span className="text-gray-400 font-medium w-28">Fiyat:</span>
              <span className="font-mono text-emerald-400">{details.price} ₺</span>
            </div>
          )}
          {details.stock !== undefined && (
            <div className="flex items-center gap-2">
              <span className="text-gray-400 font-medium w-28">Stok:</span>
              <span className="font-mono text-gray-300">{details.stock} adet</span>
            </div>
          )}
        </div>
      );
    }

    if (action === 'PRODUCT_UPDATED') {
      return (
        <div className="space-y-1 text-xs text-gray-300">
          {details.title && (
            <div className="flex items-center gap-2">
              <span className="text-gray-400 font-medium w-28">Ürün Adı:</span>
              <span className="font-semibold text-white">{details.title}</span>
            </div>
          )}
          {details.price !== undefined && (
            <div className="flex items-center gap-2">
              <span className="text-gray-400 font-medium w-28">Güncel Fiyat:</span>
              <span className="font-mono text-emerald-400">{details.price} ₺</span>
            </div>
          )}
        </div>
      );
    }

    if (action === 'PRICE_CHANGED') {
      return (
        <div className="space-y-1 text-xs text-gray-300">
          {details.title && (
            <div className="flex items-center gap-2">
              <span className="text-gray-400 font-medium w-28">Ürün Adı:</span>
              <span className="font-semibold text-white">{details.title}</span>
            </div>
          )}
          {details.old_price !== undefined && (
            <div className="flex items-center gap-2">
              <span className="text-gray-400 font-medium w-28">Önceki fiyat:</span>
              <span className="font-mono text-gray-400 line-through">{details.old_price} ₺</span>
            </div>
          )}
          {details.new_price !== undefined && (
            <div className="flex items-center gap-2">
              <span className="text-gray-400 font-medium w-28">Yeni fiyat:</span>
              <span className="font-mono text-emerald-400 font-semibold">{details.new_price} ₺</span>
            </div>
          )}
        </div>
      );
    }

    if (action === 'PRODUCT_DELETED') {
      return (
        <div className="space-y-1 text-xs text-gray-300">
          {details.title && (
            <div className="flex items-center gap-2">
              <span className="text-gray-400 font-medium w-28">Silinen Ürün:</span>
              <span className="font-semibold text-rose-300">{details.title}</span>
            </div>
          )}
        </div>
      );
    }

    if (action === 'PRODUCT_DUPLICATED') {
      return (
        <div className="space-y-1 text-xs text-gray-300">
          {details.title && (
            <div className="flex items-center gap-2">
              <span className="text-gray-400 font-medium w-28">Oluşturulan Kopya:</span>
              <span className="font-semibold text-white">{details.title}</span>
            </div>
          )}
        </div>
      );
    }

    if (action === 'BULK_PRICE_UPDATED') {
      const typeMap: Record<string, string> = {
        percent_up: 'Yüzdelik Fiyat Artışı',
        percent_down: 'Yüzdelik İndirim',
        fixed_add: 'Sabit Tutar Ekleme',
        fixed_sub: 'Sabit Tutar Çıkarma'
      };
      return (
        <div className="space-y-1 text-xs text-gray-300">
          {details.type && (
            <div className="flex items-center gap-2">
              <span className="text-gray-400 font-medium w-28">İşlem Tipi:</span>
              <span>{typeMap[details.type] || details.type}</span>
            </div>
          )}
          {details.value !== undefined && (
            <div className="flex items-center gap-2">
              <span className="text-gray-400 font-medium w-28">Miktar / Oran:</span>
              <span className="font-mono text-emerald-400 font-semibold">{details.value}</span>
            </div>
          )}
        </div>
      );
    }

    if (action === 'BULK_STOCK_UPDATED') {
      return (
        <div className="space-y-1 text-xs text-gray-300">
          {details.new_stock !== undefined && (
            <div className="flex items-center gap-2">
              <span className="text-gray-400 font-medium w-28">Yeni Stok Değeri:</span>
              <span className="font-mono text-purple-300 font-semibold">{details.new_stock} adet</span>
            </div>
          )}
        </div>
      );
    }

    if (action === 'CAMPAIGN_CREATED') {
      return (
        <div className="space-y-1 text-xs text-gray-300">
          {details.title && (
            <div className="flex items-center gap-2">
              <span className="text-gray-400 font-medium w-28">Kampanya Adı:</span>
              <span className="font-semibold text-white">{details.title}</span>
            </div>
          )}
          {details.discount_rate !== undefined && (
            <div className="flex items-center gap-2">
              <span className="text-gray-400 font-medium w-28">İndirim Oranı:</span>
              <span className="font-mono text-white font-semibold">%{details.discount_rate}</span>
            </div>
          )}
        </div>
      );
    }

    if (action === 'CAMPAIGN_UPDATED' || action === 'CAMPAIGN_STOPPED') {
      return (
        <div className="space-y-1 text-xs text-gray-300">
          {details.title && (
            <div className="flex items-center gap-2">
              <span className="text-gray-400 font-medium w-28">Kampanya:</span>
              <span className="font-semibold text-white">{details.title}</span>
            </div>
          )}
        </div>
      );
    }

    if (action === 'ORDER_STATUS_CHANGED') {
      const orderStatusMap: Record<string, string> = {
        yeni: 'Yeni Sipariş',
        hazirlaniyor: 'Hazırlanıyor',
        yolda: 'Kuryede / Yolda',
        teslim_edildi: 'Teslim Edildi',
        iptal: 'İptal Edildi'
      };
      return (
        <div className="space-y-1 text-xs text-gray-300">
          {details.customer_name && (
            <div className="flex items-center gap-2">
              <span className="text-gray-400 font-medium w-28">Müşteri:</span>
              <span className="text-white">{details.customer_name}</span>
            </div>
          )}
          {details.old_status && (
            <div className="flex items-center gap-2">
              <span className="text-gray-400 font-medium w-28">Önceki Durum:</span>
              <span className="text-gray-400">{orderStatusMap[details.old_status] || details.old_status}</span>
            </div>
          )}
          {details.new_status && (
            <div className="flex items-center gap-2">
              <span className="text-gray-400 font-medium w-28">Yeni Durum:</span>
              <span className="text-sky-400 font-semibold">{orderStatusMap[details.new_status] || details.new_status}</span>
            </div>
          )}
        </div>
      );
    }

    if (action === 'ORDER_DELETED') {
      return (
        <div className="space-y-1 text-xs text-gray-300">
          {details.customer_name && (
            <div className="flex items-center gap-2">
              <span className="text-gray-400 font-medium w-28">Müşteri:</span>
              <span className="text-white">{details.customer_name}</span>
            </div>
          )}
          {details.total_price && (
            <div className="flex items-center gap-2">
              <span className="text-gray-400 font-medium w-28">Sipariş Tutarı:</span>
              <span className="font-mono text-gray-300">{details.total_price} ₺</span>
            </div>
          )}
        </div>
      );
    }

    if (action === 'STORE_UPDATED' || action === 'BUSINESS_INFO_UPDATED') {
      return (
        <div className="text-xs text-gray-300">
          Mağaza profil, adres ve iletişim bilgileri güncellendi.
        </div>
      );
    }

    if (action === 'STORE_LOGO_UPDATED') {
      return (
        <div className="text-xs text-gray-300">
          İşletme logosu güncellendi.
        </div>
      );
    }

    if (action === 'STORE_WORKING_HOURS_UPDATED') {
      return (
        <div className="text-xs text-gray-300">
          Haftalık çalışma saatleri güncellendi.
        </div>
      );
    }

    // Generic fallback for any other details (clean text format without JSON syntax)
    const entries = Object.entries(details).filter(([k]) => typeof details[k] !== 'object' && details[k] !== null);
    if (entries.length > 0) {
      return (
        <div className="space-y-1 text-xs text-gray-300">
          {entries.map(([key, val]) => {
            const cleanKey = key.replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase());
            return (
              <div key={key} className="flex items-center gap-2">
                <span className="text-gray-400 font-medium w-28">{cleanKey}:</span>
                <span className="text-white">{String(val)}</span>
              </div>
            );
          })}
        </div>
      );
    }

    return (
      <div className="text-xs text-gray-400">
        İşlem başarıyla tamamlandı.
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-white flex items-center gap-2">
          <History className="w-5 h-5 text-primary" /> İşlem Geçmişi & Denetim Günlüğü
        </h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          Mağazanızda yapılan tüm sistem değişikliklerinin ve yetkili işlemlerinin zaman çizelgesi.
        </p>
      </div>

      {logs.length === 0 ? (
        <div className="text-center py-16 bg-[#111113] border border-white/5 rounded-2xl">
          <Shield className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-muted-foreground text-sm font-medium">
            Henüz gerçekleşmiş bir işlem bulunmuyor.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {logs.map((log) => (
            <div
              key={log.id}
              className="bg-[#111113] border border-white/5 rounded-2xl p-5 space-y-4 hover:border-white/10 transition-colors"
            >
              {/* Header Info */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/5">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-center shrink-0">
                    {getActionIcon(log.action)}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      {getActionTitle(log.action)}
                    </h3>
                    <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground mt-0.5">
                      <User className="w-3 h-3 text-gray-400 shrink-0" />
                      <span>İşlemi yapan:</span>
                      <span className="text-gray-300 font-medium">
                        {log.partner_name ? `${log.partner_name} mağaza yetkilisi` : 'Mağaza yetkilisi'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground font-mono bg-white/[0.03] px-3 py-1.5 rounded-lg border border-white/5 self-start sm:self-center">
                  <Calendar className="w-3 h-3 text-primary shrink-0" />
                  <span>Tarih:</span>
                  <span className="text-gray-200">{formatDate(log.created_at)}</span>
                </div>
              </div>

              {/* Details Section */}
              <div className="bg-white/[0.02] border border-white/5 rounded-xl p-3.5 space-y-2">
                <div className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">
                  Değişiklik
                </div>
                {renderDetails(log)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
