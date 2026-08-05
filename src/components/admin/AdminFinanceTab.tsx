import React, { useState, useEffect } from 'react';
import { 
  Landmark, DollarSign, TrendingUp, ArrowUpRight, CheckCircle2, Clock, 
  Building, Bike, FileText, Download, Calendar, ArrowDownRight, Wallet as WalletIcon, RefreshCw, Coins
} from 'lucide-react';
import { Order, Partner, Assistant } from '@/lib/supabase';
import { WalletService } from '@/services/walletService';
import { WalletTransaction, Wallet } from '@/types/wallet';

interface AdminFinanceTabProps {
  orders: Order[];
  partners: Partner[];
  assistants: Assistant[];
  onRefresh: () => void;
}

export const AdminFinanceTab: React.FC<AdminFinanceTabProps> = ({
  orders,
  partners,
  assistants,
  onRefresh
}) => {
  const [selectedPeriod, setSelectedPeriod] = useState<'daily' | 'weekly' | 'monthly'>('monthly');
  const [ledgerTx, setLedgerTx] = useState<WalletTransaction[]>([]);
  const [adminWallet, setAdminWallet] = useState<Wallet | null>(null);
  const [partnerWallets, setPartnerWallets] = useState<Record<string, Wallet>>({});
  const [loading, setLoading] = useState(false);

  const loadFinancialData = async () => {
    setLoading(true);
    try {
      // 1. Fetch Admin Main Wallet
      const walletRes = await WalletService.getWallet('admin-1');
      if (walletRes.success && walletRes.data) {
        setAdminWallet(walletRes.data);
      }

      // 2. Fetch Ledger Transactions
      const txRes = await WalletService.getTransactions('admin-1', 100);
      if (txRes.success && txRes.data) {
        setLedgerTx(txRes.data);
      }

      // 3. Fetch Wallets for Top Partners
      const walletMap: Record<string, Wallet> = {};
      await Promise.all(
        partners.slice(0, 10).map(async (p) => {
          const pWalletRes = await WalletService.getWallet(p.id);
          if (pWalletRes.success && pWalletRes.data) {
            walletMap[p.id] = pWalletRes.data;
          }
        })
      );
      setPartnerWallets(walletMap);
    } catch (err) {
      console.error('Error loading financial data from WalletService:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFinancialData();
  }, [partners, orders]);

  // Read Commission Configuration via WalletService
  const commissionConfig = WalletService.getCommissionConfig();
  const platformCommissionRate = 0; // UĞRA does not take order commission

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const weekStart = todayStart - 7 * 86400000;
  const monthStart = todayStart - 30 * 86400000;

  const activePeriodStart = selectedPeriod === 'daily' ? todayStart : selectedPeriod === 'weekly' ? weekStart : monthStart;

  const validOrders = orders.filter(o => (o.status as string) !== 'iptal' && (o.status as string) !== 'cancelled' && new Date(o.created_at || '').getTime() >= activePeriodStart);

  // Math calculated via WalletService breakdown logic
  const totalVolume = validOrders.reduce((acc, o) => acc + (Number(o.total_price) || 0), 0);
  const platformCommission = 0;
  const partnerPayoutsTotal = 0;
  const assistantEarningsTotal = totalVolume; // 100% goes to assistants

  // Partner Wise Earnings
  const partnerFinanceMap: Record<string, { name: string; totalVolume: number; commission: number; netPayout: number; orderCount: number; availableBalance?: number }> = {};
  
  validOrders.forEach(o => {
    const pid = o.partner_id || 'unknown';
    const p = partners.find(item => item.id === pid);
    const pName = p?.business_name || 'Partner Mağaza';
    if (!partnerFinanceMap[pid]) {
      const pWallet = partnerWallets[pid];
      partnerFinanceMap[pid] = { 
        name: pName, 
        totalVolume: 0, 
        commission: 0, 
        netPayout: 0, 
        orderCount: 0,
        availableBalance: pWallet?.available_balance
      };
    }
    const val = Number(o.total_price) || 0;
    const pComm = 0;
    const pNet = val;

    partnerFinanceMap[pid].totalVolume += val;
    partnerFinanceMap[pid].commission += pComm;
    partnerFinanceMap[pid].netPayout += pNet;
    partnerFinanceMap[pid].orderCount += 1;
  });

  const partnerFinanceList = Object.values(partnerFinanceMap).sort((a, b) => b.totalVolume - a.totalVolume);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#111113] p-6 rounded-2xl border border-white/5">
        <div>
          <h1 className="text-2xl font-black text-foreground">Finans & Hakediş Yönetimi (WalletService)</h1>
          <p className="text-sm text-muted-foreground mt-1">WalletService çift taraflı muhasebe defteri, bakiye senkronizasyonu ve komisyon havuzu.</p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              loadFinancialData();
              onRefresh();
            }}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-xs font-bold text-foreground flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-foreground ${loading ? 'animate-spin' : ''}`} />
            Yenile
          </button>

          <div className="flex items-center gap-1 bg-white/5 p-1 rounded-xl border border-white/5">
            <button
              onClick={() => setSelectedPeriod('daily')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all border-0 cursor-pointer ${
                selectedPeriod === 'daily' ? 'bg-white text-black font-bold' : 'text-muted-foreground hover:text-white'
              }`}
            >
              Günlük
            </button>
            <button
              onClick={() => setSelectedPeriod('weekly')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all border-0 cursor-pointer ${
                selectedPeriod === 'weekly' ? 'bg-white text-black font-bold' : 'text-muted-foreground hover:text-white'
              }`}
            >
              Haftalık
            </button>
            <button
              onClick={() => setSelectedPeriod('monthly')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all border-0 cursor-pointer ${
                selectedPeriod === 'monthly' ? 'bg-white text-black font-bold' : 'text-muted-foreground hover:text-white'
              }`}
            >
              Aylık
            </button>
          </div>
        </div>
      </div>

      {/* METRIC CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#111113] border border-white/5 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-semibold">
            <span>Toplam İşlem Hacmi (Ciro)</span>
            <DollarSign className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-foreground font-mono">
            {totalVolume.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺
          </div>
          <span className="text-[11px] text-emerald-400 font-bold flex items-center gap-1">
            <ArrowUpRight className="w-3.5 h-3.5" /> {validOrders.length} Tamamlanan Sipariş
          </span>
        </div>

        <div className="bg-[#111113] border border-white/5 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-semibold">
            <span>Sipariş Komisyonu (%0)</span>
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-emerald-400 font-mono">
            0,00 ₺
          </div>
          <span className="text-[11px] text-muted-foreground">Komisyonsuz Abonelik Modeli</span>
        </div>

        <div className="bg-[#111113] border border-white/5 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-semibold">
            <span>Müşteri Teklif Hacmi</span>
            <Coins className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-2xl font-black text-foreground font-mono">
            {totalVolume.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺
          </div>
          <span className="text-[11px] text-blue-400 font-bold">Toplam Müşteri Teklifleri</span>
        </div>

        <div className="bg-[#111113] border border-white/5 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-semibold">
            <span>Asistan Hakediş Havuzu (%100)</span>
            <Bike className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-2xl font-black text-foreground font-mono">
            {assistantEarningsTotal.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺
          </div>
          <span className="text-[11px] text-purple-400 font-bold">Aktif {assistants.length} Asistana %100 Aktarım</span>
        </div>
      </div>

      {/* PARTNER PAYOUT TABLE WITH WALLET BALANCES */}
      <div className="bg-[#111113] border border-white/5 rounded-2xl overflow-hidden shadow-xl">
        <div className="p-5 border-b border-white/5 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-base text-foreground">Mağaza Hakediş & Cüzdan Raporu</h3>
            <p className="text-xs text-muted-foreground">Seçili periyoddaki bayi başı ciro, net ödeme dökümü ve WalletService cüzdan bakiyeleri.</p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-foreground">
            <thead className="bg-white/[0.02] border-b border-white/5 text-muted-foreground uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-5 py-3.5">Partner Mağaza</th>
                <th className="px-5 py-3.5">Sipariş Sayısı</th>
                <th className="px-5 py-3.5">Toplam Ciro</th>
                <th className="px-5 py-3.5">Komisyon (%{Math.round(platformCommissionRate * 100)})</th>
                <th className="px-5 py-3.5">Net Hakediş</th>
                <th className="px-5 py-3.5 text-right">Cüzdan Bakiyesi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {partnerFinanceList.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-muted-foreground">
                    Seçili periyodda finansal işlem kaydı bulunmuyor.
                  </td>
                </tr>
              ) : (
                partnerFinanceList.map((row, idx) => (
                  <tr key={idx} className="hover:bg-white/[0.01]">
                    <td className="px-5 py-3.5 font-bold">{row.name}</td>
                    <td className="px-5 py-3.5 font-mono text-muted-foreground">{row.orderCount} Sipariş</td>
                    <td className="px-5 py-3.5 font-mono font-bold text-foreground">
                      {row.totalVolume.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺
                    </td>
                    <td className="px-5 py-3.5 font-mono text-red-400">
                      -{row.commission.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺
                    </td>
                    <td className="px-5 py-3.5 font-mono font-black text-emerald-400">
                      {row.netPayout.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺
                    </td>
                    <td className="px-5 py-3.5 font-mono font-bold text-right text-foreground">
                      {row.availableBalance !== undefined 
                        ? `${row.availableBalance.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺`
                        : `${row.netPayout.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺`}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* RECENT WALLET TRANSACTIONS LEDGER */}
      {ledgerTx.length > 0 && (
        <div className="bg-[#111113] border border-white/5 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between pb-3 border-b border-white/5">
            <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
              <WalletIcon className="w-4 h-4 text-foreground" /> Son Muhasebe Cüzdan Hareketleri (Ledger)
            </h3>
            <span className="text-xs text-muted-foreground font-mono">{ledgerTx.length} Kayıt</span>
          </div>

          <div className="space-y-2 max-h-60 overflow-y-auto">
            {ledgerTx.map((tx) => (
              <div key={tx.id} className="p-3 bg-white/[0.02] rounded-xl border border-white/5 flex items-center justify-between text-xs">
                <div>
                  <div className="font-bold text-foreground">{tx.description || tx.type}</div>
                  <div className="text-[10px] text-muted-foreground font-mono">
                    {new Date(tx.created_at).toLocaleString('tr-TR')}
                  </div>
                </div>
                <div className="font-mono font-bold text-emerald-400">
                  +{tx.amount.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
