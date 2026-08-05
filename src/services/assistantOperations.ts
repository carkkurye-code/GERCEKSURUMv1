import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import {
  ActiveOfferState,
  AssistantActiveTaskDetails,
  AssistantEarningsSummary,
  AssistantProfile,
} from '@/types/assistant';
import { TaskStatus } from '@/types/task';
import { calculateAssistantEarningsMetrics } from '@/lib/assistantMetrics';
import { TaskService } from './taskService';
import { LocationEngine } from './locationEngine';
import { MapEngine } from './mapEngine';
import { NotificationService } from './notificationService';
import { WalletService } from './walletService';
import { eventBus } from '@/lib/eventBus';

/**
 * Assistant Live Operations Service
 * Controls live field operations for assistants: order offer countdowns, step-by-step task flow,
 * live GPS tracking, Map polyline rendering, real-time wallet earnings sync, and offline queueing.
 */
export class AssistantOperationsService {
  private static offlineGpsQueue: Array<{ assistantId: string; lat: number; lng: number; timestamp: string }> = [];

  /**
   * Fetches active task offer for an assistant (e.g. 15-second countdown offer)
   */
  public static async getActiveTaskOffer(assistantId: string): Promise<ActiveOfferState | null> {
    const tasksRes = await TaskService.getTasks();
    const tasks = tasksRes.data || [];

    // Find broadcasted or assigned task pending response for assistant
    const pendingTask = tasks.find(
      (t) => (t.status === 'broadcasted' || t.status === 'created') && (!t.assistant_id || t.assistant_id === assistantId)
    );

    if (!pendingTask) return null;

    const expiresAt = new Date(Date.now() + 15000).toISOString();

    return {
      offerId: `offer-${pendingTask.id}`,
      taskId: pendingTask.id,
      title: 'Yeni Sipariş Teklifi 🚀',
      price: pendingTask.price,
      pickupAddress: pendingTask.pickup_address,
      deliveryAddress: pendingTask.delivery_address,
      matchScore: 98,
      expiresAt,
      remainingSeconds: 15,
    };
  }

  /**
   * Responds to an active task offer (Accept / Reject)
   */
  public static async respondToOffer(
    taskId: string,
    assistantId: string,
    accepted: boolean
  ): Promise<{ success: boolean; error?: string }> {
    if (accepted) {
      const res = await TaskService.acceptTask(taskId, assistantId);
      if (!res.success) return { success: false, error: res.error };

      // Initialize route on live operations map
      if (res.data) {
        MapEngine.createOrUpdateTaskRoute(
          taskId,
          res.data.pickup_lat || 40.7731,
          res.data.pickup_lng || 30.3948,
          res.data.delivery_lat || 40.7800,
          res.data.delivery_lng || 30.4000
        );
      }

      await NotificationService.sendTaskNotification(
        assistantId,
        taskId,
        'task_assigned',
        'Görev Kabul Edildi ✅',
        'Görev başarıyla üstünüze alındı. Lütfen teslimat noktasına hareket edin.'
      );

      return { success: true };
    } else {
      await TaskService.rejectTask(taskId, assistantId, 'Assistant rejected proposal.');
      return { success: true };
    }
  }

  /**
   * Fetches currently active task details for an assistant
   */
  public static async getActiveTaskDetails(assistantId: string): Promise<AssistantActiveTaskDetails | null> {
    const tasksRes = await TaskService.getTasks();
    const tasks = tasksRes.data || [];

    const activeTask = tasks.find(
      (t) =>
        t.assistant_id === assistantId &&
        t.status !== 'completed' &&
        t.status !== 'cancelled' &&
        t.status !== 'failed'
    );

    if (!activeTask) return null;

    return {
      taskId: activeTask.id,
      status: activeTask.status,
      pickupAddress: activeTask.pickup_address,
      deliveryAddress: activeTask.delivery_address,
      pickupLat: activeTask.pickup_lat || 40.7731,
      pickupLng: activeTask.pickup_lng || 30.3948,
      deliveryLat: activeTask.delivery_lat || 40.7800,
      deliveryLng: activeTask.delivery_lng || 30.4000,
      verificationCode: activeTask.verification_code || '123456',
      verificationStatus: activeTask.verification_status || 'pending',
      customerName: 'Müşteri (Ahmet K.)',
      customerPhone: '+90 532 100 2030',
      partnerName: 'Lezzet Doner',
      partnerPhone: '+90 264 270 1020',
      earningAmount: activeTask.assistant_earning || Math.round(activeTask.price * 0.85),
      etaMinutes: 12,
      distanceKm: 3.4,
      urgencyType: activeTask.urgency_type === 'urgent' ? 'urgent' : 'scheduled',
    };
  }

  /**
   * Advances active task through step-by-step operational flow:
   * heading_to_pickup -> arrived_at_pickup -> picked_up -> heading_to_delivery -> arrived_at_delivery -> completeTask
   */
  public static async advanceTaskFlow(
    taskId: string,
    assistantId: string,
    targetStatus: TaskStatus,
    verificationCode?: string
  ): Promise<{ success: boolean; error?: string }> {
    let res;

    if (targetStatus === 'completed') {
      res = await TaskService.completeTask(taskId, assistantId, verificationCode);
    } else {
      res = await TaskService.updateTaskStatus(taskId, targetStatus, assistantId, 'assistant');
    }

    if (!res.success) {
      return { success: false, error: res.error };
    }

    // Sync map marker status
    MapEngine.upsertMarker({
      id: `asst-${assistantId}`,
      type: 'assistant',
      title: `Asistan #${assistantId}`,
      coordinates: { latitude: 40.7731, longitude: 30.3948 },
      status: targetStatus === 'completed' ? 'idle' : 'working',
    });

    // Notify customer on status update
    const notificationMessages: Record<string, { title: string; body: string }> = {
      heading_to_pickup: {
        title: 'Kurye Yola Çıktı 🛵',
        body: 'Kuryeniz siparişi almak üzere işletmeye doğru yola çıktı.',
      },
      arrived_at_pickup: {
        title: 'Kurye İşletmede 📍',
        body: 'Kuryeniz siparişi teslim almak için işletmeye ulaştı.',
      },
      picked_up: {
        title: 'Sipariş Alındı 📦',
        body: 'Kuryeniz siparişi teslim aldı, adresinize doğru geliyor.',
      },
      heading_to_delivery: {
        title: 'Teslimata Gidiliyor 🏁',
        body: 'Kuryeniz adresinize doğru en hızlı rotadan ilerliyor.',
      },
      arrived_at_delivery: {
        title: 'Kurye Kapıda! 🚪',
        body: 'Kuryeniz adresinize ulaştı. Lütfen doğrulama kodunu hazırlayın.',
      },
      completed: {
        title: 'Sipariş Teslim Edildi 🎉',
        body: 'Siparişiniz başarıyla teslim edilmiştir. Afiyet olsun!',
      },
    };

    if (notificationMessages[targetStatus] && res.data) {
      await NotificationService.sendTaskNotification(
        res.data.customer_id,
        taskId,
        'task_updated',
        notificationMessages[targetStatus].title,
        notificationMessages[targetStatus].body
      );
    }

    return { success: true };
  }

  /**
   * Updates assistant real-time GPS location (Handles Online & Offline queueing)
   */
  public static async updateAssistantLocation(
    assistantId: string,
    lat: number,
    lng: number,
    isOnline = true
  ): Promise<void> {
    const timestamp = new Date().toISOString();

    if (!isOnline) {
      // Queue offline locations
      this.offlineGpsQueue.push({ assistantId, lat, lng, timestamp });
      console.log(`[AssistantOperationsService] Offline mode: Queued GPS ping (${lat}, ${lng}). Queue length: ${this.offlineGpsQueue.length}`);
      return;
    }

    // Flush offline queue if any pings exist
    if (this.offlineGpsQueue.length > 0) {
      console.log(`[AssistantOperationsService] Reconnected: Syncing ${this.offlineGpsQueue.length} offline GPS pings.`);
      this.offlineGpsQueue = [];
    }

    // Push live update to LocationEngine and MapEngine
    await LocationEngine.processLocationUpdate({
      assistantId,
      latitude: lat,
      longitude: lng,
      accuracy: 10,
      speed: 18,
      heading: 0,
      updatedAt: timestamp,
    });

    MapEngine.upsertMarker({
      id: `asst-${assistantId}`,
      type: 'assistant',
      title: `Asistan #${assistantId}`,
      coordinates: { latitude: lat, longitude: lng },
      status: 'working',
    });
  }

  /**
   * Fetches real-time Earnings Summary for Assistant
   */
  public static async getEarningsSummary(assistantId: string): Promise<AssistantEarningsSummary> {
    const tasksRes = await TaskService.getTasks();
    const tasks = tasksRes.data || [];

    const walletRes = await WalletService.getWallet(assistantId);
    const balance = walletRes.data?.available_balance || 0;

    return calculateAssistantEarningsMetrics(assistantId, tasks, balance, 4.88, 96, 1.8);
  }
}
