import React, { useState, useEffect, useCallback, useRef } from 'react';
import { ArrowRight, X, Navigation, ChevronLeft, Check, Loader2, Zap, Clock, Mic, MapPin } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle, DialogClose } from '@/components/ui/dialog';
import { InteractiveCard } from '@/components/ui/InteractiveCard';
import { useToast } from '@/hooks/use-toast';
import { LiveDispatchService } from '@/lib/dispatchService';
import { getAccurateLocationAndAddress, StructuredAddress } from '@/services/gpsLocationService';
import { SUPPORTED_DISTRICTS, isDistrictSupported, extractZoneFromAddress, validateServiceArea } from '@/lib/locationUtils';
import { useCustomerAuth } from '@/context/CustomerAuthContext';
import { AuthModal } from '@/components/auth/AuthModal';
import { MapPinPickerModal } from '@/components/MapPinPickerModal';
import { useVoiceInput } from '@/hooks/useVoiceInput';

export { SUPPORTED_DISTRICTS, isDistrictSupported, extractZoneFromAddress, validateServiceArea };

export interface SelectionModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  selectedType?: 'hemen' | 'gecerken' | null;
  onSelectOption?: (option: 'al' | 'birak') => void;
  partner_id?: string | null;
  selectedPartner?: { id: string } | null;
}

type Step = 'selection' | 'form' | 'success';
type ServiceType = 'al' | 'birak';



export function SelectionModal({
  isOpen,
  onOpenChange,
  selectedType,
  onSelectOption,
  partner_id,
  selectedPartner,
}: SelectionModalProps) {
  const { toast } = useToast();
  const [step, setStep] = useState<Step>('selection');
  const [serviceType, setServiceType] = useState<ServiceType>('al');
  const [useDeliveryCode, setUseDeliveryCode] = useState(true);
  const [createdDeliveryCode, setCreatedDeliveryCode] = useState<string | null>(null);

  const { user, profile } = useCustomerAuth();
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [pendingDispatchSubmit, setPendingDispatchSubmit] = useState(false);

  const activeDeliveryType = selectedType || 'hemen';

  // Form states
  const [taskDescription, setTaskDescription] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [pickupLocation, setPickupLocation] = useState('');
  const [dropoffLocation, setDropoffLocation] = useState('');
  const [userLocation, setUserLocation] = useState('');
  const [addressDetail, setAddressDetail] = useState('');
  const [customerOffer, setCustomerOffer] = useState<string>('250');
  const [isAgreed, setIsAgreed] = useState(false);
  const [isTermsOpen, setIsTermsOpen] = useState(false);

  const [isLocatingGPS, setIsLocatingGPS] = useState(false);
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string>('');
  const [structuredGpsAddress, setStructuredGpsAddress] = useState<StructuredAddress | null>(null);
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);

  // Voice Input Hook
  const voiceBaseTextRef = useRef<string>('');
  const { isListening, isSupported: isVoiceSupported, errorMessage: voiceErrorMessage, toggleListening } = useVoiceInput((sessionText) => {
    const base = voiceBaseTextRef.current;
    const textToSet = base ? `${base} ${sessionText}` : sessionText;
    console.log("SET TASK", textToSet);
    setTaskDescription(textToSet);
  });

  const handleVoiceToggle = () => {
    if (!isListening) {
      voiceBaseTextRef.current = taskDescription.trim();
    }
    toggleListening();
  };

  // Map Pin Picker State
  const [isMapPinModalOpen, setIsMapPinModalOpen] = useState(false);
  const [activeLocationTarget, setActiveLocationTarget] = useState<'user' | 'pickup' | 'dropoff'>('user');

  const handleMapPinConfirm = (address: StructuredAddress) => {
    setStructuredGpsAddress(address);
    if (activeLocationTarget === 'pickup') {
      setPickupLocation(address.formatted_address);
    } else if (activeLocationTarget === 'dropoff') {
      setDropoffLocation(address.formatted_address);
    } else {
      setUserLocation(address.formatted_address);
    }
  };

  const activePickupAddr = serviceType === 'al' ? pickupLocation : userLocation;
  const activeDropoffAddr = serviceType === 'al' ? userLocation : dropoffLocation;
  const activeAreaCheck = validateServiceArea(
    activePickupAddr.trim() ? activePickupAddr : undefined,
    activeDropoffAddr.trim() ? activeDropoffAddr : undefined
  );

  // Lock body scroll when modal is open across Chrome, Edge, Android Chrome, Safari iOS
  useEffect(() => {
    if (!isOpen) return;

    // Record initial scroll position
    const scrollY = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0;
    const bodyStyle = document.body.style;
    const htmlStyle = document.documentElement.style;

    const prevBodyPosition = bodyStyle.position;
    const prevBodyTop = bodyStyle.top;
    const prevBodyWidth = bodyStyle.width;
    const prevBodyOverflow = bodyStyle.overflow;
    const prevHtmlOverflow = htmlStyle.overflow;
    const prevBodyOverscroll = bodyStyle.overscrollBehavior;
    const prevHtmlOverscroll = htmlStyle.overscrollBehavior;

    // Apply position: fixed lock to body & documentElement overflow lock
    bodyStyle.position = 'fixed';
    bodyStyle.top = `-${scrollY}px`;
    bodyStyle.width = '100%';
    bodyStyle.overflow = 'hidden';
    htmlStyle.overflow = 'hidden';
    bodyStyle.overscrollBehavior = 'none';
    htmlStyle.overscrollBehavior = 'none';

    // Trap wheel and trackpad scroll events so they never propagate to window
    const handleWheel = (e: WheelEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      const scrollable = target.closest('.overflow-y-auto, .overflow-auto') as HTMLElement | null;
      if (!scrollable) {
        if (e.cancelable) e.preventDefault();
        return;
      }

      const { scrollTop, scrollHeight, clientHeight } = scrollable;
      const delta = e.deltaY;

      // Prevent boundary spillover (scroll chaining)
      if (delta < 0 && scrollTop <= 0) {
        if (e.cancelable) e.preventDefault();
        scrollable.scrollTop = 0;
      } else if (delta > 0 && scrollTop + clientHeight >= scrollHeight - 0.5) {
        if (e.cancelable) e.preventDefault();
        scrollable.scrollTop = scrollHeight - clientHeight;
      }
    };

    // Trap touchmove events for iOS Safari & Android Chrome
    const handleTouchMove = (e: TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      const scrollable = target.closest('.overflow-y-auto, .overflow-auto') as HTMLElement | null;
      if (!scrollable) {
        if (e.cancelable) e.preventDefault();
        return;
      }

      if (scrollable.scrollHeight <= scrollable.clientHeight) {
        if (e.cancelable) e.preventDefault();
      }
    };

    window.addEventListener('wheel', handleWheel, { passive: false });
    window.addEventListener('touchmove', handleTouchMove, { passive: false });

    return () => {
      bodyStyle.position = prevBodyPosition;
      bodyStyle.top = prevBodyTop;
      bodyStyle.width = prevBodyWidth;
      bodyStyle.overflow = prevBodyOverflow;
      htmlStyle.overflow = prevHtmlOverflow;
      bodyStyle.overscrollBehavior = prevBodyOverscroll;
      htmlStyle.overscrollBehavior = prevHtmlOverscroll;

      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('touchmove', handleTouchMove);

      // Restore exact scroll position
      window.scrollTo(0, scrollY);
    };
  }, [isOpen]);

  const prevIsOpenRef = React.useRef(false);

  // Reset form states ONLY when modal is newly opened (transitioning from closed to open)
  useEffect(() => {
    if (isOpen && !prevIsOpenRef.current) {
      if (!pendingDispatchSubmit) {
        setStep('selection');
        setServiceType('al');
        setTaskDescription('');
        setCustomerPhone('');
        setPickupLocation('');
        setDropoffLocation('');
        setUserLocation('');
        setAddressDetail('');
        setIsAgreed(false);
        setIsTermsOpen(false);
      }
    }
    prevIsOpenRef.current = isOpen;
  }, [isOpen, pendingDispatchSubmit]);

  const handleChooseService = (type: ServiceType) => {
    if (onSelectOption) {
      onSelectOption(type);
    }
    setServiceType(type);
    setStep('form');
  };

  const handleBackToSelection = () => {
    setStep('selection');
  };

  const handleGPSDetect = async () => {
    setIsLocatingGPS(true);
    setGpsStatusMsg('Konum doğrulanıyor...');

    try {
      const addressData = await getAccurateLocationAndAddress((status) => {
        setGpsStatusMsg(status.text);
      });

      setStructuredGpsAddress(addressData);
      setUserLocation(addressData.formatted_address);
      toast({
        title: 'Konum Doğrulandı',
        description: `Adresiniz yüksek hassasiyetle belirlendi (${addressData.accuracy.toFixed(0)}m).`,
        variant: 'plain',
      });
    } catch (err: any) {
      console.error('GPS Detection failed:', err);
      toast({
        title: 'Konum Alınamadı',
        description: err?.message || 'Konumunuz alınırken bir hata oluştu.',
        variant: 'destructive',
      });
      if (!userLocation) {
        setUserLocation('Mevcut Konum');
      }
    } finally {
      setIsLocatingGPS(false);
      setGpsStatusMsg('');
    }
  };

  const executeOrderSubmission = async () => {
    setIsSubmittingOrder(true);

    const pickupAddr = serviceType === 'al' ? pickupLocation : userLocation;
    const dropoffAddr = serviceType === 'al' ? userLocation : dropoffLocation;

    const pZone = extractZoneFromAddress(pickupAddr);
    const dZone = extractZoneFromAddress(dropoffAddr);

    const areaCheck = validateServiceArea(pickupAddr, dropoffAddr);
    if (!areaCheck.valid) {
      toast({
        title: 'Hizmet Bölgesi Dışı',
        description: areaCheck.error || 'Seçtiğiniz konum hizmet bölgemiz dışında.',
        variant: 'destructive',
      });
      setIsSubmittingOrder(false);
      return;
    }

    const offerNum = Number(customerOffer);
    if (isNaN(offerNum) || offerNum < 100) {
      toast({
        title: 'Geçersiz Teklif',
        description: 'Minimum teklif tutarı 100 TL olmalıdır.',
        variant: 'destructive',
      });
      setIsSubmittingOrder(false);
      return;
    }

    try {
      const generatedDeliveryCode = useDeliveryCode
        ? Math.floor(100000 + Math.random() * 900000).toString()
        : null;

      const result = await LiveDispatchService.createOrderAndDispatch({
        delivery_type: activeDeliveryType,
        service_type: serviceType === 'al' ? 'al' : 'birak',
        task_description: taskDescription.trim(),
        customer_phone: customerPhone.trim(),
        pickup_address: pickupAddr || 'Adapazarı',
        delivery_address: dropoffAddr || 'Serdivan',
        pickup_lat: structuredGpsAddress?.latitude,
        pickup_lng: structuredGpsAddress?.longitude,
        delivery_lat: structuredGpsAddress?.latitude,
        delivery_lng: structuredGpsAddress?.longitude,
        street: structuredGpsAddress?.street,
        district: structuredGpsAddress?.district,
        city: structuredGpsAddress?.city,
        province: structuredGpsAddress?.province,
        postal_code: structuredGpsAddress?.postal_code,
        place_id: structuredGpsAddress?.place_id,
        latitude: structuredGpsAddress?.latitude,
        longitude: structuredGpsAddress?.longitude,
        accuracy: structuredGpsAddress?.accuracy,
        address_detail: addressDetail.trim(),
        customer_name: profile?.full_name || user?.user_metadata?.full_name || 'Müşteri',
        total_price: offerNum,
        customer_price: offerNum,
        courier_net: offerNum,
        estimated_minutes: activeDeliveryType === 'gecerken' ? 45 : 20,
        pickup_zone: pZone,
        delivery_zone: dZone,
        partner_id: partner_id || selectedPartner?.id || null,
        requires_delivery_code: useDeliveryCode,
        delivery_code: generatedDeliveryCode,
        delivery_code_verified: !useDeliveryCode,
      });

      if (result.success) {
        if (useDeliveryCode && generatedDeliveryCode) {
          setCreatedDeliveryCode(generatedDeliveryCode);
          setStep('success');
        } else {
          toast({
            title: 'Talebiniz İletildi',
            description: `${activeDeliveryType === 'gecerken' ? 'Geçerken UĞRA' : 'Hemen UĞRA'} talebiniz kaydedildi ve asistanlara bildirildi.`,
            variant: 'plain',
          });
          onOpenChange(false);
          setStep('selection');
        }
      } else {
        toast({
          title: 'Hata',
          description: result.error || 'Talebiniz iletilirken bir sorun oluştu.',
          variant: 'destructive',
        });
      }
    } catch (err: any) {
      toast({
        title: 'İşlem Başarısız',
        description: err?.message || 'Bir hata oluştu.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const isPhoneValid = (phone: string): boolean => {
      const digits = phone.replace(/\D/g, '');
      return digits.length === 11 && digits.startsWith('05');
    };

    if (!isPhoneValid(customerPhone)) {
      toast({
        title: 'Geçersiz Telefon Numarası',
        description: 'Müşteri telefonu 05 ile başlamalı ve 11 haneli olmalıdır (Örn: 05XXXXXXXXX).',
        variant: 'destructive',
      });
      return;
    }

    const isDev = import.meta.env.DEV || process.env.NODE_ENV === 'development';

    if (!user && !isDev) {
      setPendingDispatchSubmit(true);
      onOpenChange(false);
      setIsAuthModalOpen(true);
      return;
    }

    await executeOrderSubmission();
  };

  const handleAuthClose = () => {
    setIsAuthModalOpen(false);
    if (pendingDispatchSubmit) {
      onOpenChange(true);
      setPendingDispatchSubmit(false);
    }
  };

  const handleAuthSuccess = () => {
    setIsAuthModalOpen(false);
  };

  useEffect(() => {
    if (user && pendingDispatchSubmit) {
      setIsAuthModalOpen(false);
      onOpenChange(true);
      setPendingDispatchSubmit(false);
      executeOrderSubmission();
    }
  }, [user, pendingDispatchSubmit]);

  const isFormValid = () => {
    if (isSubmittingOrder) return false;
    if (!isAgreed) return false;
    if (!taskDescription.trim()) return false;
    const cleanPhone = customerPhone.replace(/\D/g, '');
    if (cleanPhone.length !== 11 || !cleanPhone.startsWith('05')) return false;

    const offerNum = Number(customerOffer);
    if (isNaN(offerNum) || offerNum < 100) return false;

    const pickupAddr = serviceType === 'al' ? pickupLocation : userLocation;
    const dropoffAddr = serviceType === 'al' ? userLocation : dropoffLocation;
    const currentAreaCheck = validateServiceArea(
      pickupAddr.trim() ? pickupAddr : undefined,
      dropoffAddr.trim() ? dropoffAddr : undefined
    );
    if (!currentAreaCheck.valid) return false;

    if (serviceType === 'al') {
      return Boolean(pickupLocation.trim() && userLocation.trim());
    } else if (serviceType === 'birak') {
      return Boolean(userLocation.trim() && dropoffLocation.trim());
    }
    return false;
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={onOpenChange}>
        <DialogContent 
          hideClose
          className="w-[92vw] sm:w-full max-w-xl bg-transparent border-0 p-0 shadow-none overflow-visible max-h-[90dvh] flex flex-col my-auto"
        >
          <DialogTitle className="sr-only">
            {step === 'selection' ? 'Seçenek Seçin' : serviceType === 'al' ? 'Hazır Olanı Al' : 'Hazır Olanı Bırak'}
          </DialogTitle>

          {step === 'selection' ? (
            /* 1. SEÇİM EKRANI (Doğrudan kartlar ve kapat butonu) */
            <div className="relative w-full">
              {/* Kapat Butonu */}
              <DialogClose className="absolute -top-10 right-0 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 border border-white/10 text-zinc-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer outline-none z-50">
                <X className="w-4 h-4" />
                <span className="sr-only">Kapat</span>
              </DialogClose>

              <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-4 text-left">
                {/* Kart 1: Hazır Olanı Al */}
                <InteractiveCard
                  animateOnScroll={false}
                  onClick={() => handleChooseService('al')}
                  hoverBorderColor="rgba(255, 255, 255, 0.2)"
                  hoverShadow="0 20px 40px -10px rgba(255, 255, 255, 0.1), inset 0 1px 0 0 rgba(255,255,255,0.1)"
                  className="glass-panel rounded-2xl p-6 relative overflow-hidden group cursor-pointer border border-white/5 transition-all duration-300 flex flex-col justify-between min-h-[180px]"
                >
                  <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 blur-[40px] rounded-full group-hover:bg-white/10 pointer-events-none" />

                  <div>
                    <h4 className="text-lg font-bold mb-2 flex items-center gap-1.5 text-foreground">
                      Hazır Olanı Al
                    </h4>
                  </div>
                  <div className="inline-flex items-center gap-1.5 text-xs text-zinc-200 font-bold mt-4 group-hover:translate-x-1.5 transition-transform duration-300">
                    Seç ve İlet <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </InteractiveCard>

                {/* Kart 2: Hazır Olanı Bırak */}
                <InteractiveCard
                  animateOnScroll={false}
                  onClick={() => handleChooseService('birak')}
                  hoverBorderColor="rgba(255, 255, 255, 0.2)"
                  hoverShadow="0 20px 40px -10px rgba(255, 255, 255, 0.1), inset 0 1px 0 0 rgba(255,255,255,0.1)"
                  className="glass-panel rounded-2xl p-6 relative overflow-hidden group cursor-pointer border border-white/5 transition-all duration-300 flex flex-col justify-between min-h-[180px]"
                >
                  <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 blur-[40px] rounded-full group-hover:bg-white/10 pointer-events-none" />

                  <div>
                    <h4 className="text-lg font-bold mb-2 flex items-center gap-1.5 text-foreground">
                      Hazır Olanı Bırak
                    </h4>
                  </div>
                  <div className="inline-flex items-center gap-1.5 text-xs text-zinc-200 font-bold mt-4 group-hover:translate-x-1.5 transition-transform duration-300">
                    Seç ve İlet <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </InteractiveCard>
              </div>
            </div>
          ) : step === 'form' ? (
            /* 2. FORM EKRANI (Seçim yok, sadece form alanları) */
            <div className="glass-panel rounded-2xl p-5 relative overflow-hidden border border-white/10 text-white transition-all duration-300 flex flex-col max-h-[90dvh] w-full">
              {/* Top ambient glow */}
              <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 blur-[40px] rounded-full pointer-events-none" />

              {/* Header (fixed at top) */}
              <div className="flex items-center justify-between mb-3 pb-3 border-b border-white/10 shrink-0 relative z-10 gap-2">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleBackToSelection}
                    className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 border border-white/10 text-zinc-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer outline-none shrink-0"
                    title="Seçime Dön"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <div>
                    <span className="text-xs font-bold text-white tracking-wide block">
                      {activeDeliveryType === 'gecerken' ? 'Geçerken UĞRA' : 'Hemen UĞRA'} — {serviceType === 'al' ? 'Hazır Olanı Al' : 'Hazır Olanı Bırak'}
                    </span>
                    <span className="text-[11px] text-zinc-400 block mt-0.5">
                      Talep Detaylarınızı Doldurunuz
                    </span>
                  </div>
                </div>

                <DialogClose className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 border border-white/10 text-zinc-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer outline-none shrink-0">
                  <X className="w-3.5 h-3.5" />
                  <span className="sr-only">Kapat</span>
                </DialogClose>
              </div>

              {/* Scrollable Form Body */}
              <div 
                className="overflow-y-auto flex-1 pr-1 custom-scrollbar space-y-3.5 text-left overscroll-contain touch-pan-y"
                style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom, 0px))' }}
              >
                <form onSubmit={handleSubmit} className="space-y-3.5 text-left">
                  {/* Field 1: Bize ne yapmamızı istediğini anlat. */}
                  <div>
                    <label className="block text-xs font-semibold text-zinc-200 mb-1.5">
                      Bize ne yapmamızı istediğini anlat.
                    </label>
                    <div className="relative">
                      <textarea
                        rows={3}
                        value={taskDescription}
                        onChange={(e) => setTaskDescription(e.target.value)}
                        placeholder="Ne yapılmasını istediğinizi yazın veya sesli olarak anlatın..."
                        className="w-full bg-white/[0.04] hover:bg-white/[0.07] focus:bg-white/[0.07] border border-white/10 hover:border-white/20 focus:border-white/30 rounded-xl p-3.5 pr-10 text-xs text-white resize-none outline-none transition-all duration-200"
                      />
                      {isVoiceSupported && (
                        <button
                          type="button"
                          onClick={handleVoiceToggle}
                          className={`absolute right-2.5 top-2.5 p-1.5 rounded-lg border transition-all cursor-pointer ${
                            isListening
                              ? 'bg-white/25 border-white text-white'
                              : 'bg-white/5 border-white/10 text-zinc-400 hover:text-white hover:bg-white/10'
                          }`}
                          title={isListening ? 'Kayıt Durdur' : 'Sesle Anlat'}
                        >
                          <Mic className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    {voiceErrorMessage && (
                      <p className="mt-1 text-[11px] text-zinc-400 text-left">
                        {voiceErrorMessage}
                      </p>
                    )}
                  </div>

                  {/* Field 1.5: Müşteri Telefonu */}
                  <div>
                    <label className="block text-xs font-semibold text-zinc-200 mb-1.5">
                      Müşteri Telefonu <span className="text-rose-400">*</span>
                    </label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel"
                      placeholder="05XXXXXXXXX"
                      maxLength={11}
                      value={customerPhone}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, '').slice(0, 11);
                        setCustomerPhone(digits);
                      }}
                      required
                      className="w-full bg-white/[0.04] hover:bg-white/[0.07] focus:bg-white/[0.07] border border-white/10 hover:border-white/20 focus:border-white/30 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none transition-all duration-200"
                    />
                    {customerPhone.length > 0 && (customerPhone.length !== 11 || !customerPhone.startsWith('05')) && (
                      <p className="mt-1 text-[11px] text-rose-400 font-medium">
                        Telefon numarası 05 ile başlamalı ve 11 haneli olmalıdır (Örn: 05XXXXXXXXX)
                      </p>
                    )}
                  </div>

                  {/* HAZIR OLANI AL */}
                  {serviceType === 'al' && (
                    <>
                      {/* Field 2: Alınacak Adres */}
                      <div>
                        <label className="block text-xs font-semibold text-zinc-200 mb-1.5">
                          Alınacak Adres
                        </label>
                        <div className="relative flex items-center">
                          <input
                            type="text"
                            value={pickupLocation}
                            onChange={(e) => setPickupLocation(e.target.value)}
                            placeholder="Alınacak adres veya mekan..."
                            className="w-full bg-white/[0.04] hover:bg-white/[0.07] focus:bg-white/[0.07] border border-white/10 hover:border-white/20 focus:border-white/30 rounded-xl px-3.5 py-2.5 pr-28 text-xs text-white outline-none transition-all duration-200"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setActiveLocationTarget('pickup');
                              setIsMapPinModalOpen(true);
                            }}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-300 hover:text-white bg-white/5 hover:bg-white/10 px-2.5 py-1 rounded-lg transition-colors cursor-pointer border border-white/10"
                          >
                            <MapPin className="w-3 h-3 text-zinc-300" />
                            <span>Harita Pini</span>
                          </button>
                        </div>
                        <p className="mt-1 text-[11px] text-zinc-400">
                          Adres veya konum linki girebilirsiniz.
                        </p>
                      </div>

                      {/* Field 3: Konumum */}
                      <div>
                        <label className="block text-xs font-semibold text-zinc-200 mb-1.5">
                          Konumum
                        </label>
                        <div className="relative flex items-center">
                          <input
                            type="text"
                            value={userLocation}
                            onChange={(e) => setUserLocation(e.target.value)}
                            className="w-full bg-white/[0.04] hover:bg-white/[0.07] focus:bg-white/[0.07] border border-white/10 hover:border-white/20 focus:border-white/30 rounded-xl px-3.5 py-2.5 pr-52 text-xs text-white outline-none transition-all duration-200"
                          />
                          <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                            <button
                              type="button"
                              onClick={handleGPSDetect}
                              disabled={isLocatingGPS}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-white bg-white/5 hover:bg-white/10 px-2 py-1 rounded-lg transition-colors cursor-pointer"
                            >
                              <Navigation className={`w-3 h-3 ${isLocatingGPS ? 'animate-spin' : ''}`} />
                              <span>{isLocatingGPS ? 'Alınıyor...' : 'Mevcut Konum'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveLocationTarget('user');
                                setIsMapPinModalOpen(true);
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-300 hover:text-white bg-white/5 hover:bg-white/10 px-2 py-1 rounded-lg transition-colors cursor-pointer border border-white/10"
                            >
                              <MapPin className="w-3 h-3 text-zinc-300" />
                              <span>Harita Pini</span>
                            </button>
                          </div>
                        </div>
                        {gpsStatusMsg && (
                          <p className="mt-1 text-[11px] text-amber-400 font-medium animate-pulse flex items-center gap-1">
                            <Loader2 className="w-3 h-3 animate-spin inline" />
                            {gpsStatusMsg}
                          </p>
                        )}
                      </div>
                    </>
                  )}

                  {/* HAZIR OLANI BIRAK */}
                  {serviceType === 'birak' && (
                    <>
                      {/* Field 2: Konumum */}
                      <div>
                        <label className="block text-xs font-semibold text-zinc-200 mb-1.5">
                          Konumum
                        </label>
                        <div className="relative flex items-center">
                          <input
                            type="text"
                            value={userLocation}
                            onChange={(e) => setUserLocation(e.target.value)}
                            className="w-full bg-white/[0.04] hover:bg-white/[0.07] focus:bg-white/[0.07] border border-white/10 hover:border-white/20 focus:border-white/30 rounded-xl px-3.5 py-2.5 pr-52 text-xs text-white outline-none transition-all duration-200"
                          />
                          <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                            <button
                              type="button"
                              onClick={handleGPSDetect}
                              disabled={isLocatingGPS}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-white bg-white/5 hover:bg-white/10 px-2 py-1 rounded-lg transition-colors cursor-pointer"
                            >
                              <Navigation className={`w-3 h-3 ${isLocatingGPS ? 'animate-spin' : ''}`} />
                              <span>{isLocatingGPS ? 'Alınıyor...' : 'Mevcut Konum'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveLocationTarget('user');
                                setIsMapPinModalOpen(true);
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-300 hover:text-white bg-white/5 hover:bg-white/10 px-2 py-1 rounded-lg transition-colors cursor-pointer border border-white/10"
                            >
                              <MapPin className="w-3 h-3 text-zinc-300" />
                              <span>Harita Pini</span>
                            </button>
                          </div>
                        </div>
                        {gpsStatusMsg && (
                          <p className="mt-1 text-[11px] text-amber-400 font-medium animate-pulse flex items-center gap-1">
                            <Loader2 className="w-3 h-3 animate-spin inline" />
                            {gpsStatusMsg}
                          </p>
                        )}
                      </div>

                      {/* Field 3: Bırakılacak Adres */}
                      <div>
                        <label className="block text-xs font-semibold text-zinc-200 mb-1.5">
                          Bırakılacak Adres
                        </label>
                        <div className="relative flex items-center">
                          <input
                            type="text"
                            value={dropoffLocation}
                            onChange={(e) => setDropoffLocation(e.target.value)}
                            placeholder="Bırakılacak adres..."
                            className="w-full bg-white/[0.04] hover:bg-white/[0.07] focus:bg-white/[0.07] border border-white/10 hover:border-white/20 focus:border-white/30 rounded-xl px-3.5 py-2.5 pr-28 text-xs text-white outline-none transition-all duration-200"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setActiveLocationTarget('dropoff');
                              setIsMapPinModalOpen(true);
                            }}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-300 hover:text-white bg-white/5 hover:bg-white/10 px-2.5 py-1 rounded-lg transition-colors cursor-pointer border border-white/10"
                          >
                            <MapPin className="w-3 h-3 text-zinc-300" />
                            <span>Harita Pini</span>
                          </button>
                        </div>
                        <p className="mt-1 text-[11px] text-zinc-400">
                          Adres veya konum linki girebilirsiniz.
                        </p>
                      </div>
                    </>
                  )}

                  {/* Field 4: Adres Detayı */}
                  <div>
                    <label className="block text-xs font-semibold text-zinc-200 mb-1.5">
                      Adres Detayı
                    </label>
                    <input
                      type="text"
                      value={addressDetail}
                      onChange={(e) => setAddressDetail(e.target.value)}
                      placeholder="Kat, daire, blok, bina, kapı numarası veya teslimat notu..."
                      className="w-full bg-white/[0.04] hover:bg-white/[0.07] focus:bg-white/[0.07] border border-white/10 hover:border-white/20 focus:border-white/30 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 outline-none transition-all duration-200"
                    />
                  </div>

                  {/* Field 5: Teslim Doğrulama */}
                  <div>
                    <label className="block text-xs font-semibold text-zinc-200 mb-1.5">
                      Teslim Doğrulama
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setUseDeliveryCode(true)}
                        className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold text-left transition-all cursor-pointer flex items-center justify-between ${
                          useDeliveryCode
                            ? 'bg-white/10 border-white text-white'
                            : 'bg-white/[0.04] border-white/10 text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                        }`}
                      >
                        <span>Teslim Kodu Kullan</span>
                        <div className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                          useDeliveryCode ? 'border-white bg-white' : 'border-zinc-500'
                        }`}>
                          {useDeliveryCode && <div className="w-1.5 h-1.5 rounded-full bg-black" />}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setUseDeliveryCode(false)}
                        className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold text-left transition-all cursor-pointer flex items-center justify-between ${
                          !useDeliveryCode
                            ? 'bg-white/10 border-white text-white'
                            : 'bg-white/[0.04] border-white/10 text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                        }`}
                      >
                        <span>Teslim Kodu İstemiyorum</span>
                        <div className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                          !useDeliveryCode ? 'border-white bg-white' : 'border-zinc-500'
                        }`}>
                          {!useDeliveryCode && <div className="w-1.5 h-1.5 rounded-full bg-black" />}
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* Field 6: Teklifim */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-zinc-200">
                        Teklifim
                      </label>
                      <span className="text-[11px] text-zinc-400 font-normal">
                        Minimum 100 TL
                      </span>
                    </div>
                    <div className="relative">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={customerOffer}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, '');
                          setCustomerOffer(val);
                        }}
                        placeholder="250"
                        className="w-full bg-white/[0.04] hover:bg-white/[0.07] focus:bg-white/[0.07] border border-white/10 hover:border-white/20 focus:border-white/30 rounded-xl px-3.5 py-2.5 text-sm font-bold font-mono text-white outline-none transition-all duration-200 pr-12"
                      />
                      <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-emerald-400 font-mono">
                        TL
                      </span>
                    </div>
                    {customerOffer !== '' && Number(customerOffer) < 100 && (
                      <p className="mt-1 text-[11px] font-semibold text-rose-400">
                        Minimum teklif tutarı 100 TL'dir. 100 TL altı teklif girilemez.
                      </p>
                    )}
                  </div>

                  {/* Hizmet Bölgesi Dışı Uyarısı */}
                  {!activeAreaCheck.valid && (activePickupAddr.trim() || activeDropoffAddr.trim()) && (
                    <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-300 text-xs flex items-center gap-2 my-1">
                      <span className="font-semibold shrink-0">Hizmet Bölgesi Dışı:</span>
                      <span>{activeAreaCheck.error || 'Seçtiğiniz konum hizmet bölgemiz dışında.'}</span>
                    </div>
                  )}

                  {/* Hizmet Onayını Kabul Ediyorum Checkbox */}
                  <div className="flex items-start gap-2.5 pt-1 pb-0.5">
                    <button
                      type="button"
                      onClick={() => setIsAgreed(!isAgreed)}
                      className="relative flex items-center justify-center shrink-0 cursor-pointer focus:outline-none group mt-0.5"
                      aria-label="Teklifimi ve Hizmet Onayını Kabul Ediyorum"
                    >
                      <div
                        className={`w-4 h-4 rounded-full border transition-all duration-200 flex items-center justify-center ${
                          isAgreed
                            ? 'bg-white border-white text-black'
                            : 'bg-white/[0.04] border-white/20 group-hover:border-white/40'
                        }`}
                      >
                        {isAgreed && <Check className="w-2.5 h-2.5 stroke-[3] text-black" />}
                      </div>
                    </button>
                    <span className="text-xs text-zinc-300 select-none leading-relaxed">
                      Teklifimi ve{' '}
                      <button
                        type="button"
                        onClick={() => setIsTermsOpen(true)}
                        className="font-semibold text-white underline underline-offset-2 hover:text-primary transition-colors cursor-pointer inline"
                      >
                        Hizmet Onayı
                      </button>
                      'nı kabul ediyorum.
                    </span>
                  </div>

                  {/* Submit Button */}
                  <button
                    type="submit"
                    disabled={!isFormValid() || isSubmittingOrder}
                    className="w-full mt-2 bg-white hover:bg-zinc-200 text-black font-bold py-2.5 rounded-xl transition-all cursor-pointer text-xs flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed shadow-lg uppercase tracking-wider"
                  >
                    {isSubmittingOrder ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Talebiniz Gönderiliyor...</span>
                      </>
                    ) : (
                      <span>Talebi Oluştur</span>
                    )}
                  </button>
                </form>
              </div>
            </div>
          ) : step === 'success' ? (
            /* 3. BAŞARI / TESLİM KODU EKRANI */
            <div className="glass-panel rounded-2xl p-6 relative overflow-hidden border border-white/10 text-white transition-all duration-300 flex flex-col w-full text-center space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-white/10">
                <span className="text-xs font-bold text-white tracking-wide">
                  Teslimat Bilgisi
                </span>
                <DialogClose 
                  onClick={() => {
                    setStep('selection');
                    setCreatedDeliveryCode(null);
                  }}
                  className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 border border-white/10 text-zinc-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer outline-none shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                  <span className="sr-only">Kapat</span>
                </DialogClose>
              </div>

              <div className="space-y-1">
                <h3 className="text-base font-bold text-white">Teslim Doğrulama Kodunuz</h3>
              </div>

              <div className="bg-white/10 border border-white/20 rounded-xl py-4 px-6 text-3xl font-extrabold tracking-widest text-white font-mono my-2 select-all">
                {createdDeliveryCode}
              </div>

              <div className="space-y-1 text-xs text-zinc-300 leading-relaxed">
                <p>Bu kodu teslim sırasında asistana söyleyin.</p>
                <p>Kod paylaşılmadan teslim tamamlanamaz.</p>
              </div>

              <button
                type="button"
                onClick={() => {
                  onOpenChange(false);
                  setStep('selection');
                  setCreatedDeliveryCode(null);
                }}
                className="w-full mt-2 bg-white hover:bg-zinc-200 text-black font-bold py-2.5 rounded-xl transition-all text-xs cursor-pointer shadow-lg"
              >
                Anladım
              </button>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Hizmet Onayı / Şartları Modalı */}
      <Dialog open={isTermsOpen} onOpenChange={setIsTermsOpen}>
        <DialogContent className="w-[92vw] sm:w-full max-w-lg glass-panel border border-white/10 p-6 text-white rounded-2xl max-h-[80vh] flex flex-col overflow-hidden">
          <DialogTitle className="text-base font-bold text-white border-b border-white/10 pb-3 flex items-center justify-between">
            <span>Hizmet Onayı ve Koşulları</span>
          </DialogTitle>
          <div className="overflow-y-auto space-y-4 text-xs text-zinc-300 pr-1 my-3 leading-relaxed">
            <div>
              <h4 className="font-bold text-white mb-1">1. Hizmet Tanımı</h4>
              <p>UĞRA, kullanıcıların günlük ihtiyaçlarını hızlı ve güvenilir şekilde karşılamalarına yardımcı olan kişisel zaman asistanı hizmetidir.</p>
            </div>
            <div>
              <h4 className="font-bold text-white mb-1">2. Sipariş Süreci</h4>
              <p>Sipariş oluşturulduktan sonra en uygun UĞRA Asistanı görevlendirilir ve belirtilen detaylara uygun şekilde teslimat gerçekleştirilir.</p>
            </div>
            <div>
              <h4 className="font-bold text-white mb-1">3. Teslimat & Adres Bilgileri</h4>
              <p>Teslimat sırasında kullanıcının doğru adres veya konum bilgisi sunması gerekmektedir. Eksik veya yanlış adres bildirimlerinden doğabilecek gecikmelerden UĞRA sorumlu değildir.</p>
            </div>
            <div>
              <h4 className="font-bold text-white mb-1">4. Yasaklı Ürünler</h4>
              <p>Yasa dışı maddeler, patlayıcı/yanıcı ürünler, silah, canlı hayvan ve taşınması yasal olarak engellenen ürünlerin temini veya taşınması kabul edilmez.</p>
            </div>
            <div>
              <h4 className="font-bold text-white mb-1">5. Gizlilik ve Güvenlik</h4>
              <p>Kullanıcı bilgileri yürürlükteki kişisel verilerin korunması mevzuatına uygun şekilde işlenir ve sadece hizmetin ifası için kullanılır.</p>
            </div>
          </div>
          <div className="pt-2 border-t border-white/10 text-right">
            <button
              type="button"
              onClick={() => setIsTermsOpen(false)}
              className="bg-white hover:bg-zinc-200 text-black font-bold px-4 py-2 rounded-xl text-xs transition-colors cursor-pointer"
            >
              Anladım
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Google Auth Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={handleAuthClose}
        onSuccess={handleAuthSuccess}
      />

      {/* Map Pin Picker Modal */}
      <MapPinPickerModal
        isOpen={isMapPinModalOpen}
        onClose={() => setIsMapPinModalOpen(false)}
        onConfirm={handleMapPinConfirm}
        initialLat={structuredGpsAddress?.latitude}
        initialLng={structuredGpsAddress?.longitude}
      />
    </>
  );
}
