import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'wouter';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import { useModalBackButton } from '@/hooks/useModalBackButton';

const faqs = [
  {
    question: "UĞRA nedir?",
    answer: "UĞRA, günlük koşturmacalarınızı ve şehir içi işlerinizi üstlenen profesyonel bir kişisel asistanlık servisidir. Sorumluluklarınızı devralır, en değerli kaynağınız olan zamanı size geri kazandırır."
  },
  {
    question: "Nasıl çalışır?",
    answer: "Platform üzerinden talebinizi oluşturursunuz. Konumunuza en uygun asistanımız görevi üstlenir ve işinizi güvenle tamamlar."
  },
  {
    question: "Hemen UĞRA ile Geçerken UĞRA farkı nedir?",
    answer: "Hemen UĞRA saniyelerin ve dakikaların kritik olduğu durumlar içindir; size özel atanan asistanımız doğrudan adresinize gelerek görevinizi kesintisiz yerine getirir. Geçerken UĞRA ise aciliyeti olmayan, gün içinde halledilmesi yeterli işleriniz içindir; zaten o rotada seyahat eden bir asistanımız görevi üstlenir."
  },
  {
    question: "Hangi hizmetleri sunuyor?",
    answer: "Evrak ve belge teslimatından paket alımına, anahtar ulaştırmadan unutulan eşya getirmeye, çiçek ve hediye gönderiminden kişisel şehir içi işlerinize kadar her türlü zaman gerektiren operasyonu kapsar."
  },
  {
    question: "Ücretlendirme nasıl yapılıyor?",
    answer: "Sürpriz ücret yok! Mesafeye, hizmete ve işin niteliğine göre önceden belirlenmiş şeffaf ve sabit fiyatlar uygulanır."
  },
  {
    question: "Ödeme nasıl yapılıyor?",
    answer: "Ödeme, hizmet sırasında nakit veya havale/EFT ile yapılmaktadır."
  },
  {
    question: "Hangi ürünler taşınamaz?",
    answer: "Uyuşturucu, silah, patlayıcı, yanıcı, yasa dışı veya taşınması mevzuata aykırı hiçbir ürünü taşımaz. Şüpheli durumlarda gönderi kabul edilmez ve yetkili mercilere yasal bildirim yapılır."
  },
  {
    question: "Nasıl UĞRA Asistanı olabilirim?",
    answer: "Menüdeki 'Asistan Ol' bölümünden veya başvuru formundan bilgilerinizi iletebilir, kısa bir değerlendirme ve onay sürecinin ardından ekibimize katılabilirsiniz."
  }
];

interface FooterProps {
  isCategoryPage?: boolean;
}

export function Footer({ isCategoryPage = false }: FooterProps) {
  const [isFaqOpen, setIsFaqOpen] = useState(false);

  useBodyScrollLock(isFaqOpen);
  useModalBackButton(isFaqOpen, () => setIsFaqOpen(false), 'faq-modal');

  return (
    <>
      <footer className="py-8 md:py-12 border-t border-white/5 relative z-10">
        <div className="container mx-auto px-6 md:px-12 flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex flex-col items-center md:items-start text-sm text-white">
            <span className="font-medium text-white">© 2026 UĞRA<span className="text-[#FF7A00]">.</span></span>
          </div>
          
          {!isCategoryPage && (
            <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6">
              <Link 
                href="/tasima-kosullari" 
                className="text-sm font-medium text-white/90 hover:text-white transition-colors cursor-pointer"
              >
                Hizmet Koşulları
              </Link>
              <button
                type="button"
                onClick={() => setIsFaqOpen(true)}
                className="text-sm font-medium text-white/90 hover:text-white transition-colors cursor-pointer bg-transparent border-0 p-0"
              >
                Sık Sorulan Sorular
              </button>
              <a 
                href="https://instagram.com/ugra.app" 
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-medium text-white/90 hover:text-white transition-colors"
              >
                Instagram
              </a>
            </div>
          )}
        </div>
      </footer>

      {/* FAQ Modal */}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {isFaqOpen && (
            <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setIsFaqOpen(false)}
                className="fixed inset-0 bg-black/80 backdrop-blur-md"
              />

              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                transition={{ type: "spring", duration: 0.5 }}
                className="relative w-full max-w-2xl max-h-[85vh] bg-[#111113] border border-white/10 rounded-3xl p-6 sm:p-8 shadow-2xl overflow-y-auto z-10"
              >
                <button
                  type="button"
                  onClick={() => setIsFaqOpen(false)}
                  className="absolute top-5 right-5 text-muted-foreground hover:text-white p-2 rounded-full hover:bg-white/5 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>

                <div className="mb-6">
                  <h3 className="text-2xl font-bold text-white tracking-tight">
                    Sık Sorulan Sorular
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1">
                    UĞRA hizmetleri hakkında merak edilen tüm sorular ve yanıtları.
                  </p>
                </div>

                <Accordion type="single" collapsible className="w-full gap-3 flex flex-col">
                  {faqs.map((faq, i) => (
                    <AccordionItem 
                      key={i} 
                      value={`item-${i}`} 
                      className="border border-white/10 bg-white/[0.02] rounded-2xl px-5 data-[state=open]:border-white/20 transition-all duration-300"
                    >
                      <AccordionTrigger className="hover:no-underline text-left text-base sm:text-lg py-4 text-[#D1D5DB] data-[state=open]:text-white transition-colors">
                        {faq.question}
                      </AccordionTrigger>
                      <AccordionContent className="text-muted-foreground text-sm leading-relaxed pb-4">
                        {faq.answer}
                      </AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </>
  );
}
