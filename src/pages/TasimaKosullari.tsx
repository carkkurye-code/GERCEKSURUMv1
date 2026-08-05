import React from 'react';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useLocation } from 'wouter';

export function TasimaKosullari() {
  const [, setLocation] = useLocation();

  const handleBack = () => {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      setLocation('/');
    }
  };

  const sections = [
    {
      id: "1",
      title: "1. Hizmet Tanımı",
      paragraphs: [
        "UĞRA, kullanıcıların günlük ihtiyaçlarını hızlı ve güvenilir şekilde karşılamalarına yardımcı olan kişisel zaman asistanı hizmetidir.",
        "UĞRA; mağazalardan ürün temini, evrak teslimi, paket gönderimi ve uygulama içerisinde sunulan diğer hizmetlerde müşteri ile asistan arasında güvenli bir hizmet süreci oluşturur."
      ]
    },
    {
      id: "2",
      title: "2. Sipariş Süreci",
      paragraphs: [
        "Sipariş oluşturulduktan sonra en uygun UĞRA Asistanı görevlendirilir.",
        "Asistan, sipariş detaylarına uygun olarak işlemi gerçekleştirir ve ürünü belirtilen teslimat adresine ulaştırır.",
        "Sipariş süreci boyunca gerektiğinde müşteriyle telefon veya WhatsApp üzerinden iletişime geçilebilir."
      ]
    },
    {
      id: "3",
      title: "3. Teslimat",
      paragraphs: [
        "Teslimat sırasında müşterinin belirtilen adreste bulunması ve iletişim bilgilerinin doğru olması gerekmektedir.",
        "Yanlış adres, eksik iletişim bilgisi veya müşteriye ulaşılamaması nedeniyle oluşabilecek gecikmelerden UĞRA sorumlu değildir."
      ]
    },
    {
      id: "4",
      title: "4. Yasaklı Ürünler",
      intro: "Aşağıdaki ürünlerin taşınması veya temin edilmesi kabul edilmez:",
      items: [
        "Kanunlara aykırı ürünler",
        "Silah ve mühimmat",
        "Uyuşturucu veya yasa dışı maddeler",
        "Patlayıcı ve yanıcı tehlikeli maddeler",
        "Canlı hayvanlar",
        "Taşınması yasal olarak yasaklanan diğer ürünler"
      ],
      outro: "UĞRA gerekli gördüğü durumlarda herhangi bir siparişi gerekçe göstermeksizin reddetme hakkını saklı tutar."
    },
    {
      id: "5",
      title: "5. Ücretlendirme",
      intro: "Sipariş ücreti;",
      items: [
        "Seçilen hizmet",
        "Teslimat bölgesi",
        "Sipariş içeriği",
        "Mesafe",
        "Operasyon koşulları"
      ],
      itemSuffix: "gibi kriterlere göre belirlenebilir.",
      outro: "Ücret bilgisi sipariş oluşturulmadan önce kullanıcıya gösterilir."
    },
    {
      id: "6",
      title: "6. İptal Politikası",
      paragraphs: [
        "Sipariş, asistan görevlendirılmeden önce iptal edilebilir.",
        "Asistan görevlendirildikten veya ürün satın alındıktan sonra oluşabilecek masraflar sipariş durumuna göre kullanıcıya yansıtılabilir."
      ]
    },
    {
      id: "7",
      title: "7. Müşteri Sorumlulukları",
      intro: "Müşteri;",
      items: [
        "Doğru adres bilgisi vermek",
        "Doğru telefon numarası paylaşmak",
        "Teslimat sırasında ulaşılabilir olmak",
        "Sipariş bilgilerinin doğruluğunu sağlamak"
      ],
      itemSuffix: "ile yükümlüdür.",
      outro: "Yanıltıcı bilgi verilmesi durumunda UĞRA hizmet vermeyi reddedebilir."
    },
    {
      id: "8",
      title: "8. Güvenlik ve Kötüye Kullanım",
      paragraphs: [
        "Sistemi kötüye kullandığı tespit edilen kullanıcıların sipariş oluşturma hakkı geçici veya kalıcı olarak sınırlandırılabilir.",
        "Fake siparişler, kasıtlı yanlış adres bildirimleri veya hizmeti kötüye kullanmaya yönelik davranışlar gerekli görülmesi halinde engellenebilir."
      ]
    },
    {
      id: "9",
      title: "9. Sorumluluk",
      paragraphs: [
        "UĞRA, hizmet sürecinin güvenli şekilde tamamlanması için gerekli özeni gösterir.",
        "Bununla birlikte doğal afet, trafik, hava koşulları, teknik arızalar veya kontrol dışındaki mücbir sebepler nedeniyle oluşabilecek gecikmelerden sorumlu tutulamaz."
      ]
    },
    {
      id: "10",
      title: "10. Gizlilik",
      paragraphs: [
        "Kullanıcı bilgileri yürürlükteki kişisel verilerin korunmasına ilişkin mevzuata uygun şekilde işlenir.",
        "Bilgiler yalnızca hizmetin yerine getirilebilmesi amacıyla kullanılmaktadır."
      ]
    },
    {
      id: "11",
      title: "11. Değişiklik Hakkı",
      paragraphs: [
        "UĞRA, hizmet kalitesini artırmak ve yasal gerekliliklere uyum sağlamak amacıyla bu Hizmet Koşulları üzerinde değişiklik yapma hakkını saklı tutar.",
        "Güncel metin her zaman uygulama üzerinden yayınlanır."
      ]
    },
    {
      id: "12",
      title: "12. İletişim",
      paragraphs: [
        "Hizmet Koşulları ile ilgili sorularınız veya destek talepleriniz için uygulama içerisindeki iletişim kanallarını kullanabilirsiniz."
      ]
    }
  ];

  return (
    <div className="min-h-screen w-full bg-transparent selection:bg-white/10 selection:text-white font-sans relative overflow-hidden">
      {/* Background glow decorations */}
      <div className="absolute top-40 left-10 w-96 h-96 bg-white/5 blur-[100px] rounded-full pointer-events-none" />
      <div className="absolute bottom-40 right-10 w-96 h-96 bg-white/5 blur-[100px] rounded-full pointer-events-none" />

      <Header />

      <main className="container mx-auto px-6 md:px-12 pt-32 pb-20 relative z-10 max-w-4xl">
        {/* Main Title with Top-Right Close Button */}
        <motion.div 
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="mb-12 flex items-start justify-between gap-4"
        >
          <div>
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-white mb-4">
              Hizmet Koşulları
            </h1>
            <p className="text-[#BDBDBD] leading-relaxed max-w-2xl text-base md:text-lg font-light">
              UĞRA kişisel zaman asistanı hizmet kullanım şartları ve kuralları.
            </p>
          </div>

          <button
            type="button"
            onClick={handleBack}
            aria-label="Kapat"
            title="Kapat"
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-muted-foreground hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0 mt-1"
          >
            <X className="w-5 h-5 sm:w-6 sm:h-6" />
          </button>
        </motion.div>

        {/* Section List */}
        <div className="space-y-6">
          {sections.map((section, idx) => {
            return (
              <motion.section 
                key={section.id}
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: idx * 0.04 }}
                className="glass-panel rounded-3xl p-6 md:p-8 border border-white/5 bg-white/[0.01]"
              >
                <div className="mb-4">
                  <h2 className="text-xl font-bold text-white tracking-tight">
                    {section.title}
                  </h2>
                </div>

                {section.paragraphs && (
                  <div className="space-y-3">
                    {section.paragraphs.map((p, pIdx) => (
                      <p key={pIdx} className="text-[#BDBDBD] text-sm md:text-base leading-relaxed">
                        {p}
                      </p>
                    ))}
                  </div>
                )}

                {section.intro && (
                  <p className="text-[#BDBDBD] text-sm md:text-base leading-relaxed mb-3">
                    {section.intro}
                  </p>
                )}

                {section.items && (
                  <ul className="grid grid-cols-1 md:grid-cols-2 gap-2.5 mb-3">
                    {section.items.map((item, itemIdx) => (
                      <li key={itemIdx} className="flex items-center gap-2.5 text-sm text-[#BDBDBD] bg-white/[0.01] border border-white/5 rounded-xl p-3">
                        <span className="w-1.5 h-1.5 rounded-full bg-white/40 shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {section.itemSuffix && (
                  <p className="text-[#BDBDBD] text-sm md:text-base leading-relaxed mb-3">
                    {section.itemSuffix}
                  </p>
                )}

                {section.outro && (
                  <p className="text-[#BDBDBD] text-sm md:text-base leading-relaxed mt-3 pt-3 border-t border-white/5 font-medium text-white/90">
                    {section.outro}
                  </p>
                )}
              </motion.section>
            );
          })}
        </div>
      </main>

      <Footer />
    </div>
  );
}
