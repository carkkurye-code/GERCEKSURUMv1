import { supabase, isSupabaseConfigured, getStored, setStored, LOCAL_STORAGE_KEYS, Order, Assistant, db, isUUID, toUUID, getExactTableColumns, filterPayloadByValidColumns } from './supabase';
import { eventBus } from './eventBus';
import { createDomainEvent } from './domainEvents';
import { NotificationService } from '@/services/notificationService';
import { isDistrictSupported, extractZoneFromAddress } from '@/lib/locationUtils';
import { CalculatePriceOutput } from './priceEngine';

export interface DispatchOfferData {
  id: string;
  order_id?: string;
  task_id?: string;
  assistant_id: string;
  status: 'pending' | 'accepted' | 'rejected' | 'expired' | 'cancelled' | 'completed';
  score?: number;
  offered_at: string;
  expires_at?: string;
  courier_net?: number;
  customer_price?: number;
  estimated_minutes?: number;
  distance_km?: number;
  service_type?: string;
  order?: Order;
}

export interface CreateOrderDispatchInput {
  delivery_type: 'hemen' | 'gecerken';
  service_type: 'al' | 'birak';
  task_description: string;
  pickup_address: string;
  delivery_address: string;
  pickup_lat?: number;
  pickup_lng?: number;
  delivery_lat?: number;
  delivery_lng?: number;
  notes?: string;
  user_id?: string;
  address_detail?: string;
  customer_name?: string;
  customer_phone?: string;
  total_price?: number;
  partner_id?: string | null;
  selectedPartner?: { id: string } | null;
  calcResult?: CalculatePriceOutput;
  courier_net?: number;
  base_price?: number;
  fuel_cost?: number;
  wear_cost?: number;
  operation_cost?: number;
  tax_cost?: number;
  vat_cost?: number;
  commission?: number;
  customer_price?: number;
  distance_km?: number;
  estimated_minutes?: number;
  pickup_zone?: string;
  delivery_zone?: string;
  requires_delivery_code?: boolean;
  delivery_code?: string | null;
  delivery_code_verified?: boolean;
  street?: string;
  district?: string;
  city?: string;
  province?: string;
  postal_code?: string;
  place_id?: string;
  latitude?: number;
  longitude?: number;
  accuracy?: number;
}

/**
 * Live Dispatch System Service for UĞRA Platform
 * Handles order creation, assistant candidate search, dispatch offers,
 * accept/reject actions, and status progressions.
 */
export class LiveDispatchService {

  /**
   * Unconditionally ensures a record exists in public.tasks for the given Order.
   * Performs deduplication by checking if task already exists for id.
   */
  public static async ensureTaskCreatedForOrder(order: Order): Promise<{ success: boolean; taskId: string; isNew: boolean }> {
    if (!isSupabaseConfigured || !supabase) {
      return { success: false, taskId: order.id, isNew: false };
    }

    const validOrderId = isUUID(order.id) ? order.id : toUUID(order.id);

    try {
      // 1. Discover actual public.tasks table columns directly from Supabase
      const columns = await getExactTableColumns('tasks');

      // 2. Check if task already exists for this order using discovered columns
      if (columns.length > 0) {
        let existingTask = null;
        if (columns.includes('id')) {
          const { data } = await supabase
            .from('tasks')
            .select('id')
            .eq('id', validOrderId)
            .maybeSingle();
          existingTask = data;
        }

        if (existingTask) {
          return { success: true, taskId: existingTask.id, isNew: false };
        }
      }

      // 3. Resolve customer_id referencing auth.users / profiles if valid UUID
      let customerId: string | null = null;
      if (order.customer_id && isUUID(order.customer_id)) {
        customerId = order.customer_id;
      } else if (order.user_id && isUUID(order.user_id)) {
        customerId = order.user_id;
      }

      if (!customerId) {
        try {
          const { data: authData } = await supabase.auth.getUser();
          if (authData?.user?.id && isUUID(authData.user.id)) {
            customerId = authData.user.id;
          }
        } catch (e) {}
      }

      if (!customerId) {
        try {
          const { data: profile } = await supabase.from('profiles').select('id').limit(1).maybeSingle();
          if (profile?.id && isUUID(profile.id)) {
            customerId = profile.id;
          }
        } catch (e) {}
      }

      const partnerUuid = order.partner_id && isUUID(order.partner_id) ? order.partner_id : null;

      console.log("STEP 4");
      // 4. Construct payload strictly matching public.tasks table schema
      const priceVal = Number(order.total_price || order.customer_price) || 0;
      const customerPriceVal = Number(order.customer_price || priceVal) || 0;
      const courierNetVal = Number(order.courier_net) || (customerPriceVal > 0 ? Number((customerPriceVal * 0.70).toFixed(2)) : 0);
      const distanceKmVal = Number(order.distance_km) || 0;
      const estimatedMinutesVal = Number(order.estimated_minutes) || 0;

      let taskDesc = order.task_description?.trim() || '';
      if (!taskDesc && order.notes) {
        taskDesc = order.notes.replace(/^\[.*?\]\s*/, '').trim();
      }
      if (!taskDesc) {
        taskDesc = 'Hizmet Talebi';
      }

      const rawPayload: Record<string, any> = {
        id: validOrderId,
        customer_id: customerId && isUUID(customerId) ? customerId : null,
        partner_id: partnerUuid,
        assistant_id: null,
        status: 'created',
        task_description: taskDesc,
        pickup_address: order.pickup_address || order.customer_address || 'Adres',
        delivery_address: order.delivery_address || order.customer_address || 'Adres',
        pickup_lat: (order as any).pickup_lat ?? order.latitude ?? null,
        pickup_lng: (order as any).pickup_lng ?? order.longitude ?? null,
        delivery_lat: (order as any).delivery_lat ?? order.latitude ?? null,
        delivery_lng: (order as any).delivery_lng ?? order.longitude ?? null,
        street: (order as any).street ?? null,
        district: (order as any).district ?? null,
        city: (order as any).city ?? null,
        province: (order as any).province ?? null,
        postal_code: (order as any).postal_code ?? null,
        place_id: (order as any).place_id ?? null,
        latitude: order.latitude ?? null,
        longitude: order.longitude ?? null,
        accuracy: (order as any).accuracy ?? null,
        total_price: priceVal,
        customer_price: customerPriceVal,
        courier_net: courierNetVal,
        distance_km: distanceKmVal,
        estimated_minutes: estimatedMinutesVal,
        service_type: order.service_type || 'hemen',
        base_price: order.base_price ?? 0,
        fuel_cost: order.fuel_cost ?? 0,
        wear_cost: order.wear_cost ?? 0,
        operation_cost: order.operation_cost ?? 0,
        tax_cost: order.tax_cost ?? 0,
        vat_cost: order.vat_cost ?? 0,
        commission: order.commission ?? 0,
        verification_code: Math.floor(100000 + Math.random() * 900000).toString(),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      // Exact allowed columns in public.tasks
      const allowedColumns = [
        'id', 'customer_id', 'partner_id', 'assistant_id', 'status',
        'task_description', 'pickup_address', 'delivery_address', 'pickup_lat', 'pickup_lng',
        'delivery_lat', 'delivery_lng', 'total_price', 'verification_code',
        'created_at', 'updated_at', 'service_type', 'distance_km', 'estimated_minutes',
        'courier_net', 'base_price', 'fuel_cost', 'wear_cost', 'operation_cost',
        'tax_cost', 'vat_cost', 'commission', 'customer_price',
        'street', 'district', 'city', 'province', 'postal_code', 'place_id', 'latitude', 'longitude', 'accuracy'
      ];

      const payload: Record<string, any> = {};
      for (const col of allowedColumns) {
        if (rawPayload[col] !== undefined && rawPayload[col] !== null) {
          payload[col] = rawPayload[col];
        }
      }

      // 6. Execute INSERT into public.tasks
      const result = await supabase
        .from('tasks')
        .insert([payload])
        .select('*');

      if (result.error) {
        console.error('[LiveDispatch] public.tasks INSERT FAILED:', result.error);
        return { success: false, taskId: validOrderId, isNew: false };
      }

      const insertedRow = result.data && result.data[0];
      const createdTaskId = insertedRow?.id || validOrderId;

      return { success: true, taskId: createdTaskId, isNew: true };
    } catch (err) {
      console.error('[LiveDispatch] Exception during public.tasks insert:', err);
      return { success: false, taskId: validOrderId, isNew: false };
    }
  }

  /**
   * 1. Create order in Supabase and trigger live assistant dispatch
   */
  public static async createOrderAndDispatch(input: CreateOrderDispatchInput): Promise<{ success: boolean; order?: Order; message?: string; error?: string }> {
    try {
      const pZone = input.pickup_zone || extractZoneFromAddress(input.pickup_address);
      const dZone = input.delivery_zone || extractZoneFromAddress(input.delivery_address);

      if (!isDistrictSupported(pZone) || !isDistrictSupported(dZone)) {
        return {
          success: false,
          error: 'Üzgünüz, şu an bu bölgede hizmet vermiyoruz.',
        };
      }

      const deliveryTypeLabel = input.delivery_type === 'hemen' ? 'Hemen UĞRA' : 'Geçerken UĞRA';
      const serviceTypeLabel = input.service_type === 'al' ? 'Hazır Olanı Al' : 'Hazır Olanı Bırak';

      const offerPrice = Math.max(100, Number(input.total_price || input.customer_price || 250));
      const estMins = input.delivery_type === 'gecerken' ? 45 : 20;

      const notesContent = `[${deliveryTypeLabel} - ${serviceTypeLabel}] ${input.task_description}${input.address_detail ? '\n• Adres Detayı: ' + input.address_detail : ''}`;

      const rawPartnerId = input.partner_id || input.selectedPartner?.id || null;
      const partnerUuid = rawPartnerId && isUUID(rawPartnerId) ? rawPartnerId : null;

      let createdOrder: Order | null = null;

      if (isSupabaseConfigured && supabase) {
        try {
          console.log("BEFORE createOrder (createOrderAndDispatch)");
          createdOrder = await db.createOrder({
            partner_id: partnerUuid ?? (null as any),
            customer_name: input.customer_name?.trim() || 'Müşteri',
            customer_phone: input.customer_phone?.trim() || '',
            customer_address: input.delivery_address || input.pickup_address || 'Adres',
            delivery_address: input.delivery_address || 'Adres',
            pickup_address: input.pickup_address || 'Adres',
            pickup_lat: input.pickup_lat ?? input.latitude,
            pickup_lng: input.pickup_lng ?? input.longitude,
            delivery_lat: input.delivery_lat ?? input.latitude,
            delivery_lng: input.delivery_lng ?? input.longitude,
            street: input.street,
            district: input.district,
            city: input.city,
            province: input.province,
            postal_code: input.postal_code,
            place_id: input.place_id,
            latitude: input.latitude,
            longitude: input.longitude,
            accuracy: input.accuracy,
            location_url: input.latitude != null && input.longitude != null ? `https://www.google.com/maps/search/?api=1&query=${input.latitude},${input.longitude}` : undefined,
            payment_type: 'kapida_nakit',
            total_price: offerPrice,
            customer_price: offerPrice,
            courier_net: offerPrice,
            distance_km: 0,
            estimated_minutes: estMins,
            service_type: input.delivery_type,
            task_description: input.task_description,
            pickup_zone: input.pickup_zone || 'Adapazarı',
            delivery_zone: input.delivery_zone || 'Serdivan',
            base_price: offerPrice,
            fuel_cost: 0,
            wear_cost: 0,
            operation_cost: 0,
            tax_cost: 0,
            vat_cost: 0,
            commission: 0,
            notes: notesContent,
            requires_delivery_code: input.requires_delivery_code ?? true,
            delivery_code: input.delivery_code ?? null,
            delivery_code_verified: input.delivery_code_verified ?? false,
            items: [
              { title: `${deliveryTypeLabel} - ${serviceTypeLabel}`, quantity: 1, price: offerPrice }
            ]
          });
          console.log("AFTER createOrder (createOrderAndDispatch)");
        } catch (dbErr) {
          console.warn('[LiveDispatch] Supabase insert warning, using local fallback:', dbErr);
        }
      }

      // Local fallback if Supabase not configured or insert failed
      if (!createdOrder) {
        const localOrders = getStored<Order>(LOCAL_STORAGE_KEYS.ORDERS);
        createdOrder = {
          id: 'ord_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
          customer_name: input.customer_name?.trim() || 'Müşteri',
          customer_phone: input.customer_phone?.trim() || '',
          pickup_address: input.pickup_address,
          delivery_address: input.delivery_address,
          customer_address: input.delivery_address,
          payment_type: 'kapida_nakit',
          total_price: offerPrice,
          customer_price: offerPrice,
          courier_net: offerPrice,
          distance_km: 0,
          estimated_minutes: estMins,
          service_type: input.delivery_type,
          task_description: input.task_description,
          base_price: offerPrice,
          fuel_cost: 0,
          wear_cost: 0,
          operation_cost: 0,
          tax_cost: 0,
          vat_cost: 0,
          commission: 0,
          notes: notesContent,
          requires_delivery_code: input.requires_delivery_code ?? true,
          delivery_code: input.delivery_code ?? null,
          delivery_code_verified: input.delivery_code_verified ?? false,
          status: 'bekliyor',
          created_at: new Date().toISOString()
        };
        localOrders.unshift(createdOrder);
        setStored(LOCAL_STORAGE_KEYS.ORDERS, localOrders);
      }

      const validOrder: Order = createdOrder!;

      // Ensure public.tasks record exists unconditionally
      console.log("BEFORE ensureTaskCreatedForOrder (createOrderAndDispatch)");
      await this.ensureTaskCreatedForOrder(validOrder);
      console.log("AFTER ensureTaskCreatedForOrder (createOrderAndDispatch)");

      // Publish Order Created Event
      eventBus.publish(
        createDomainEvent('TASK_CREATED', validOrder.id, {
          taskId: validOrder.id,
          order: validOrder
        })
      );

      // 2. Immediate Assistant Dispatch Pipeline
      await this.dispatchToNextCandidate(validOrder, []);

      return {
        success: true,
        order: validOrder,
        message: 'Siparişiniz başarıyla alındı ve canlı asistan ağına iletildi.'
      };
    } catch (err: any) {
      console.error('[LiveDispatch] Order creation error:', err);
      return {
        success: false,
        error: err?.message || 'Sipariş oluşturulurken bir hata oluştu.'
      };
    }
  }

  /**
   * 2. Find eligible active assistants and dispatch offer to the best candidate not yet excluded
   */
  public static async dispatchToNextCandidate(order: Order, excludedAssistantIds: string[] = []): Promise<boolean> {
    try {
      // Unconditionally ensure task is created in public.tasks FIRST
      const taskCreationResult = await this.ensureTaskCreatedForOrder(order);
      if (!taskCreationResult.success || !taskCreationResult.taskId) {
        console.error('[LiveDispatch] Task creation failed. Stopping dispatch pipeline.');
        return false;
      }
      const validTaskId = taskCreationResult.taskId;

      // Prevent duplicate dispatch offers for the same task/order
      if (isSupabaseConfigured && supabase) {
        try {
          const { data: existingOffers } = await supabase
            .from('dispatch_offers')
            .select('id, status')
            .eq('task_id', validTaskId)
            .eq('status', 'pending')
            .limit(1);

          if (existingOffers && existingOffers.length > 0) {
            console.log(`[LiveDispatch] Active pending offer already exists for task ${validTaskId}. Preventing duplicate dispatch.`);
            return true;
          }
        } catch (checkErr) {
          console.warn('[LiveDispatch] Existing offer check notice:', checkErr);
        }
      }

      let activeAssistants: Assistant[] = [];

      // Fetch active online assistants safely
      if (isSupabaseConfigured && supabase) {
        try {
          const { data, error } = await supabase
            .from('assistants')
            .select('*');

          if (!error && data && data.length > 0) {
            activeAssistants = (data as Assistant[]).filter(a =>
              Boolean(a.user_id || a.id) && a.is_online !== false && (a.status as any) !== 'pasif' && (a.status as any) !== 'pending'
            );
          }
        } catch (err) {
          console.warn('[LiveDispatch] Error loading assistants from Supabase:', err);
        }

        // Fallback: If no assistants found in assistants table, check profiles with role 'assistant'
        if (activeAssistants.length === 0) {
          try {
            const { data: profilesData } = await supabase
              .from('profiles')
              .select('*')
              .eq('role', 'assistant');

            if (profilesData && profilesData.length > 0) {
              activeAssistants = profilesData.map((p: any) => ({
                id: p.assistant_id || p.id,
                user_id: p.id,
                full_name: p.full_name || 'Asistan',
                email: p.email || '',
                phone: p.phone || '',
                vehicle_type: 'motosiklet',
                status: 'aktif',
                is_online: true,
                created_at: p.created_at || new Date().toISOString()
              }));
            }
          } catch (pErr) {
            console.warn('[LiveDispatch] Profiles fallback query notice:', pErr);
          }
        }
      }

      // Filter out assistants who already rejected or are excluded
      let candidates = activeAssistants.filter(a => {
        const asstId = a.user_id || a.id;
        return !excludedAssistantIds.includes(asstId) && !excludedAssistantIds.includes(a.id);
      });

      // Fallback: if no filtered candidates, use any active assistant
      if (candidates.length === 0 && activeAssistants.length > 0) {
        candidates = activeAssistants;
      }

      if (candidates.length === 0) {
        console.log(`[LiveDispatch] No candidates available for order ${order.id}. Task #${validTaskId} remains in open pool.`);
        // Even if no candidates, publish domain event so open pool receives task
        eventBus.publish(
          createDomainEvent('NOTIFICATION_CREATED', validTaskId, {
            notificationId: validTaskId,
            title: '⚡ Yeni Görev Havuzda!',
            body: `Sipariş #${order.id.slice(0, 8)}: ${order.notes || 'Yeni hizmet talebi'}`,
            type: 'task_created',
            order
          })
        );
        return false;
      }

      // Select top candidate
      const targetAssistant = candidates[0];
      const targetAssistantId = targetAssistant.user_id || targetAssistant.id;

      const offerId = typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : toUUID('off_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7));
      const offerData: DispatchOfferData = {
        id: offerId,
        task_id: validTaskId,
        assistant_id: targetAssistantId,
        status: 'pending',
        score: 98,
        offered_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + 60000).toISOString(),
        courier_net: order.courier_net ?? 0,
        customer_price: order.customer_price ?? order.total_price ?? 0,
        estimated_minutes: order.estimated_minutes ?? 15,
        distance_km: order.distance_km ?? 1.5,
        service_type: order.service_type || (order.notes?.includes('Geçerken') ? 'gecerken' : 'hemen'),
        order
      };

      // Save dispatch_sessions, dispatch_offers & notifications if available
      if (isSupabaseConfigured && supabase) {
        let activeSessionId: string | null = null;
        let offerInsertSuccess = false;

        const validOfferId = isUUID(offerData.id) ? offerData.id : toUUID(offerData.id);
        const validAssistantId = targetAssistantId;

        // Create or get dispatch_sessions record
        try {
          const { data: existingSessions } = await supabase
            .from('dispatch_sessions')
            .select('id')
            .eq('task_id', validTaskId)
            .eq('status', 'active')
            .order('created_at', { ascending: false })
            .limit(1);

          if (existingSessions && existingSessions.length > 0) {
            activeSessionId = existingSessions[0].id;
          } else {
            const newSessionId = toUUID('sess_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7));
            const { data: sessionData, error: sessionErr } = await supabase
              .from('dispatch_sessions')
              .insert({
                id: newSessionId,
                task_id: validTaskId,
                status: 'active'
              })
              .select('id')
              .single();

            if (!sessionErr && sessionData?.id) {
              activeSessionId = sessionData.id;
            } else if (sessionData?.id) {
              activeSessionId = sessionData.id;
            }
          }
        } catch (sessionErr) {
          console.warn('[LiveDispatch] dispatch_sessions creation notice:', sessionErr);
        }

        // Insert into dispatch_offers
        const offerPayload: Record<string, any> = {
          id: validOfferId,
          task_id: validTaskId,
          assistant_id: validAssistantId,
          status: 'pending',
          offered_at: offerData.offered_at,
          expires_at: offerData.expires_at || new Date(Date.now() + 60000).toISOString(),
          courier_net: offerData.courier_net,
          customer_price: offerData.customer_price,
          estimated_minutes: offerData.estimated_minutes,
          distance_km: offerData.distance_km,
          service_type: offerData.service_type
        };

        if (activeSessionId) {
          offerPayload.dispatch_session_id = activeSessionId;
        }

        console.log('[LiveDispatch] Inserting dispatch_offer:', offerPayload);

        try {
          const { error: offerErr } = await supabase
            .from('dispatch_offers')
            .insert([offerPayload]);

          if (!offerErr) {
            offerInsertSuccess = true;
            console.log('[LiveDispatch] dispatch_offers inserted successfully:', validOfferId);
          } else {
            console.error('[LiveDispatch] dispatch_offers insert primary attempt error:', offerErr);
            // If error was related to dispatch_session_id, retry without dispatch_session_id
            if (offerPayload.dispatch_session_id) {
              delete offerPayload.dispatch_session_id;
              const { error: retryErr } = await supabase
                .from('dispatch_offers')
                .insert([offerPayload]);

              if (!retryErr) {
                offerInsertSuccess = true;
                console.log('[LiveDispatch] dispatch_offers insert retry succeeded:', validOfferId);
              } else {
                console.error('[LiveDispatch] dispatch_offers insert retry error:', retryErr);
              }
            }
          }
        } catch (offerErr) {
          console.error('[LiveDispatch] dispatch_offers insert exception:', offerErr);
        }

        // Send notification
        try {
          let recipientUserId = validAssistantId;

          if (recipientUserId && isUUID(recipientUserId)) {
            await NotificationService.createNotification({
              recipient_profile_id: recipientUserId,
              title: '⚡ Yeni Görev Teklifi!',
              body: `Sipariş #${order.id.slice(0, 8)}: ${order.notes || 'Yeni hizmet talebi'}`,
              type: 'task_assigned',
              channels: ['app'],
              payload: offerData
            });
          }
        } catch (notifErr) {
          console.warn('[LiveDispatch] notifications insert notice:', notifErr);
        }
      }

      // Store in LocalStorage fallback array for offline/instant sync
      const storedOffers = getStored<DispatchOfferData>('ugra_dispatch_offers');
      storedOffers.unshift(offerData);
      setStored('ugra_dispatch_offers', storedOffers);

      // Emit Domain Event via EventBus for live Instant UI update
      eventBus.publish(
        createDomainEvent('NOTIFICATION_CREATED', offerId, {
          notificationId: offerId,
          recipientProfileId: targetAssistantId,
          title: '⚡ Yeni Görev Teklifi!',
          body: `Sipariş #${order.id.slice(0, 8)}: ${order.notes || 'Yeni hizmet talebi'}`,
          type: 'dispatch_offer',
          offer: offerData,
          order
        })
      );

      console.log(`[LiveDispatch] Task ${order.id} offered to assistant ${targetAssistant.id} (${targetAssistant.full_name})`);
      return true;
    } catch (err) {
      console.error('[LiveDispatch] dispatchToNextCandidate error:', err);
      return false;
    }
  }

  /**
   * 3. Handle Assistant Accept ("Kabul Et") Action
   */
  public static async acceptOffer(orderId: string, offerId: string, assistantId: string): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
      // Rule 7: Single assistant atomic lock check
      if (isSupabaseConfigured && supabase) {
        try {
          if (isUUID(orderId)) {
            const { data: checkOrder, error: checkErr } = await supabase
              .from('orders')
              .select('*')
              .eq('id', orderId)
              .maybeSingle();

            if (!checkErr && checkOrder) {
              if (checkOrder.assistant_id && checkOrder.assistant_id !== assistantId) {
                return {
                  success: false,
                  error: 'Bu sipariş başka bir asistan tarafından kabul edildi.'
                };
              }
              if (checkOrder.status === 'accepted' || checkOrder.status === 'on_the_way' || checkOrder.status === 'delivered' || checkOrder.status === 'completed') {
                if (checkOrder.assistant_id !== assistantId) {
                  return {
                    success: false,
                    error: 'Bu sipariş başka bir asistan tarafından zaten üstlenildi.'
                  };
                }
              }
            }
          }
        } catch (e) {
          console.warn('[LiveDispatch] Atomic check error:', e);
        }
      }

      // 1. Update order status and assistant_id in Supabase
      if (isSupabaseConfigured && supabase) {
        try {
          if (isUUID(orderId)) {
            const validAssistantId = isUUID(assistantId) ? assistantId : toUUID(assistantId);
            await supabase
              .from('orders')
              .update({
                assistant_id: validAssistantId,
                status: 'accepted'
              })
              .eq('id', orderId);

            if (isUUID(offerId)) {
              await supabase
                .from('dispatch_offers')
                .update({ status: 'completed' })
                .eq('id', offerId);

              const validTaskId = isUUID(orderId) ? orderId : toUUID(orderId);
              await supabase
                .from('dispatch_offers')
                .update({ status: 'cancelled' })
                .eq('task_id', validTaskId)
                .neq('id', offerId);
            }
          }
        } catch (dbErr) {
          console.warn('[LiveDispatch] Supabase accept update error:', dbErr);
        }
      }

      // 2. Update Local Storage Cache
      const localOrders = getStored<Order>(LOCAL_STORAGE_KEYS.ORDERS);
      const oIdx = localOrders.findIndex(o => o.id === orderId);
      if (oIdx !== -1) {
        localOrders[oIdx] = {
          ...localOrders[oIdx],
          assistant_id: assistantId,
          status: 'accepted',
          updated_at: new Date().toISOString()
        };
        setStored(LOCAL_STORAGE_KEYS.ORDERS, localOrders);
      }

      const storedOffers = getStored<DispatchOfferData>('ugra_dispatch_offers');
      storedOffers.forEach(o => {
        if (o.order_id === orderId) {
          if (o.id === offerId || o.assistant_id === assistantId) {
            o.status = 'completed';
          } else {
            o.status = 'cancelled';
          }
        }
      });
      setStored('ugra_dispatch_offers', storedOffers);

      // 3. Emit Domain Event to clear offer from other assistants live
      let resolvedCustomerId: string | undefined = undefined;
      if (isSupabaseConfigured && supabase && isUUID(orderId)) {
        try {
          const { data: ord } = await supabase.from('orders').select('customer_id, user_id').eq('id', orderId).maybeSingle();
          if (ord) resolvedCustomerId = ord.customer_id || ord.user_id;
        } catch (e) {}
      }

      eventBus.publish(
        createDomainEvent('TASK_ACCEPTED', orderId, {
          taskId: orderId,
          orderId,
          offerId,
          assistantId,
          customerId: resolvedCustomerId,
          status: 'accepted'
        })
      );

      return {
        success: true,
        message: 'Görev başarıyla kabul edildi ve hesabınıza atandı!'
      };
    } catch (err: any) {
      console.error('[LiveDispatch] acceptOffer error:', err);
      return {
        success: false,
        error: err?.message || 'Görev kabul edilirken bir hata oluştu.'
      };
    }
  }

  /**
   * 4. Handle Assistant Reject ("Reddet") Action
   */
  public static async rejectOffer(orderId: string, offerId: string, assistantId: string): Promise<{ success: boolean; message?: string }> {
    try {
      // 1. Mark offer as rejected in Supabase
      if (isSupabaseConfigured && supabase) {
        try {
          if (isUUID(offerId)) {
            await supabase
              .from('dispatch_offers')
              .update({ status: 'rejected' })
              .eq('id', offerId);
          }
        } catch (dbErr) {
          console.warn('[LiveDispatch] Supabase offer rejection update error:', dbErr);
        }
      }

      // Update Local Storage offers
      const storedOffers = getStored<DispatchOfferData>('ugra_dispatch_offers');
      const excludedAssistantIds: string[] = [assistantId];

      storedOffers.forEach(o => {
        if (o.order_id === orderId) {
          if (o.id === offerId || o.assistant_id === assistantId) {
            o.status = 'rejected';
          }
          if (o.assistant_id) {
            excludedAssistantIds.push(o.assistant_id);
          }
        }
      });
      setStored('ugra_dispatch_offers', storedOffers);

      // Emit event to remove offer card from current assistant
      eventBus.publish(
        createDomainEvent('TASK_CANCELLED', orderId, {
          taskId: orderId,
          orderId,
          offerId,
          assistantId,
          status: 'rejected'
        })
      );

      // 2. Fetch order and automatically dispatch to the NEXT available candidate
      let targetOrder: Order | null = null;
      const localOrders = getStored<Order>(LOCAL_STORAGE_KEYS.ORDERS);
      targetOrder = localOrders.find(o => o.id === orderId) || null;

      if (!targetOrder && isSupabaseConfigured && supabase && isUUID(orderId)) {
        const { data } = await supabase.from('orders').select('*').eq('id', orderId).maybeSingle();
        if (data) targetOrder = data as Order;
      }

      if (targetOrder) {
        await this.dispatchToNextCandidate(targetOrder, excludedAssistantIds);
      }

      return {
        success: true,
        message: 'Teklif reddedildi, sıradaki musait asistana yönlendiriliyor.'
      };
    } catch (err: any) {
      console.error('[LiveDispatch] rejectOffer error:', err);
      return {
        success: false,
        message: 'Teklif reddedildi.'
      };
    }
  }

  /**
   * 5. Update Order Status (Sequential progression: Bekliyor -> Kabul Edildi -> Yolda -> Teslim Edildi -> Tamamlandı)
   */
  public static async updateOrderStatus(orderId: string, newStatus: string): Promise<{ success: boolean; order?: Order; error?: string }> {
    try {
      let updatedOrder: Order | null = null;

      if (isSupabaseConfigured && supabase) {
        try {
          if (isUUID(orderId)) {
            // Update orders table
            const { data, error } = await supabase
              .from('orders')
              .update({
                status: newStatus
              })
              .eq('id', orderId)
              .select('*')
              .maybeSingle();

            if (!error && data) {
              updatedOrder = data as Order;
            }

            // Update tasks table
            await supabase
              .from('tasks')
              .update({
                status: newStatus
              })
              .eq('id', orderId);
          }
        } catch (dbErr) {
          console.warn('[LiveDispatch] Supabase status update warning:', dbErr);
        }
      }

      const localOrders = getStored<Order>(LOCAL_STORAGE_KEYS.ORDERS);
      const idx = localOrders.findIndex(o => o.id === orderId);
      if (idx !== -1) {
        localOrders[idx] = {
          ...localOrders[idx],
          status: newStatus,
          updated_at: new Date().toISOString()
        };
        setStored(LOCAL_STORAGE_KEYS.ORDERS, localOrders);
        if (!updatedOrder) updatedOrder = localOrders[idx];
      }

      // Broadcast update event
      eventBus.publish(
        createDomainEvent('TASK_COMPLETED', orderId, {
          taskId: orderId,
          orderId,
          status: newStatus
        })
      );

      return {
        success: true,
        order: updatedOrder || undefined
      };
    } catch (err: any) {
      console.error('[LiveDispatch] updateOrderStatus error:', err);
      return {
        success: false,
        error: err?.message || 'Sipariş durumu güncellenirken bir hata oluştu.'
      };
    }
  }
}
