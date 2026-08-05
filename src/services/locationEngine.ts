import { supabase, isSupabaseConfigured, isUUID, toUUID } from '@/lib/supabase';
import { GeofenceEvent, GeofenceType, LocationUpdate } from '@/types/location';
import { checkGeofenceTrigger, isValidGpsUpdate } from '@/lib/locationUtils';
import { LocationQueueService } from './locationQueue';
import { NotificationService } from './notificationService';
import { eventBus } from '@/lib/eventBus';

export interface ActiveTaskTarget {
  taskId: string;
  pickupLat?: number;
  pickupLng?: number;
  deliveryLat?: number;
  deliveryLng?: number;
  status: string;
  customerId: string;
}

/**
 * Production Live Location Engine (GPS & Geofence Manager)
 * Provides battery-optimized live position tracking, GPS filtering, geofencing,
 * offline fallback queueing, and automatic arrival suggestions.
 */
export class LocationEngine {
  private static lastLocationMap: Map<string, LocationUpdate> = new Map();
  private static activeTaskMap: Map<string, ActiveTaskTarget> = new Map();
  private static activeGeofences: Map<string, Set<GeofenceType>> = new Map();
  private static trackingIntervals: Map<string, NodeJS.Timeout> = new Map();
  private static watchIds: Map<string, number> = new Map();

  /**
   * Registers an active task for assistant geofence tracking
   */
  public static setActiveTask(assistantId: string, taskTarget: ActiveTaskTarget): void {
    this.activeTaskMap.set(assistantId, taskTarget);
    this.activeGeofences.set(taskTarget.taskId, new Set());
    console.log(`[LocationEngine] Active task ${taskTarget.taskId} registered for assistant ${assistantId} geofencing.`);
  }

  /**
   * Clears active task geofence tracking
   */
  public static clearActiveTask(assistantId: string): void {
    const taskTarget = this.activeTaskMap.get(assistantId);
    if (taskTarget) {
      this.activeGeofences.delete(taskTarget.taskId);
      this.activeTaskMap.delete(assistantId);
      console.log(`[LocationEngine] Active task cleared for assistant ${assistantId}.`);
    }
  }

  /**
   * Processes an incoming raw GPS coordinate update
   */
  public static async processLocationUpdate(update: LocationUpdate): Promise<boolean> {
    const prevLoc = this.lastLocationMap.get(update.assistantId);

    // 1. Filter out low accuracy, duplicate or glitchy GPS coordinates
    const filterResult = isValidGpsUpdate(update, prevLoc);
    if (!filterResult.valid) {
      console.log(`[LocationEngine] Location update filtered out: ${filterResult.reason}`);
      return false;
    }

    // Update memory cache
    this.lastLocationMap.set(update.assistantId, update);

    // 2. Transmit to Supabase / Backend API
    const transmitted = await this.sendLocationToBackend(update);
    if (!transmitted) {
      // Offline or network error: push to offline queue
      LocationQueueService.enqueue(update);
    } else {
      // Flush any queued offline items on successful transmission
      LocationQueueService.flushQueue((qItem) => this.sendLocationToBackend(qItem));
    }

    // 3. Evaluate Geofence Events & Auto Progress Suggestions
    await this.evaluateGeofences(update);

    return true;
  }

  /**
   * Sends location update to Supabase backend table
   */
  private static async sendLocationToBackend(update: LocationUpdate): Promise<boolean> {
    if (!isSupabaseConfigured || !supabase) {
      return false; // Offline or mock mode
    }

    try {
      const validAssistantUuid = isUUID(update.assistantId) ? update.assistantId : toUUID(update.assistantId);

      // 1. Insert historical location ping into assistant_locations table
      await supabase.from('assistant_locations').insert({
        assistant_id: validAssistantUuid,
        latitude: update.latitude,
        longitude: update.longitude,
        speed: update.speed || 0,
        created_at: update.updatedAt || new Date().toISOString(),
      });

      // 2. Update current location on assistants table
      const { error } = await supabase
        .from('assistants')
        .update({
          latitude: update.latitude,
          longitude: update.longitude,
          updated_at: update.updatedAt || new Date().toISOString(),
        })
        .eq('id', validAssistantUuid);

      return !error;
    } catch {
      return false;
    }
  }

  /**
   * Checks geofence entries/exits against registered active task
   */
  private static async evaluateGeofences(update: LocationUpdate): Promise<void> {
    const activeTask = this.activeTaskMap.get(update.assistantId);
    if (!activeTask) return;

    const triggeredGeofences = this.activeGeofences.get(activeTask.taskId) || new Set();

    let recipientUserId = update.assistantId;
    if (!isUUID(recipientUserId) && isSupabaseConfigured && supabase) {
      try {
        const { data: asst } = await supabase
          .from('assistants')
          .select('user_id')
          .eq('id', update.assistantId)
          .maybeSingle();
        if (asst?.user_id) {
          recipientUserId = asst.user_id;
        }
      } catch (err) {
        console.warn('[LocationEngine] Error resolving assistant user_id:', err);
      }
    }

    // A. Pickup Geofence Evaluation (100m radius)
    if (activeTask.pickupLat && activeTask.pickupLng) {
      const pickupCheck = checkGeofenceTrigger(
        update.latitude,
        update.longitude,
        activeTask.pickupLat,
        activeTask.pickupLng,
        100
      );

      if (pickupCheck.inside && !triggeredGeofences.has('pickup_enter')) {
        triggeredGeofences.add('pickup_enter');
        console.log(`[LocationEngine] GEOFENCE: Assistant entered Pickup zone (${pickupCheck.distanceMeters}m).`);

        // Emit Geofence Event
        const geofenceEvent: GeofenceEvent = {
          taskId: activeTask.taskId,
          assistantId: update.assistantId,
          geofenceType: 'pickup_enter',
          distanceMeters: pickupCheck.distanceMeters,
          timestamp: new Date().toISOString(),
        };

        // Automatic Suggestion: Prompt arrived at pickup
        if (isUUID(recipientUserId)) {
          await NotificationService.sendTaskNotification(
            recipientUserId,
            activeTask.taskId,
            'task_updated',
            'Teslim Alma Konumuna Ulaştınız 📍',
            'Teslim alma noktasına vardınız. "Teslim Aldım" adımına geçebilirsiniz.'
          );
        }

        eventBus.publish({
          id: `geo-${Date.now()}`,
          type: 'TASK_UPDATED' as any,
          aggregateId: activeTask.taskId,
          payload: geofenceEvent,
          timestamp: new Date().toISOString(),
        });
      } else if (!pickupCheck.inside && triggeredGeofences.has('pickup_enter') && !triggeredGeofences.has('pickup_exit')) {
        triggeredGeofences.add('pickup_exit');
        console.log(`[LocationEngine] GEOFENCE: Assistant exited Pickup zone.`);
      }
    }

    // B. Delivery Geofence Evaluation (100m radius)
    if (activeTask.deliveryLat && activeTask.deliveryLng) {
      const deliveryCheck = checkGeofenceTrigger(
        update.latitude,
        update.longitude,
        activeTask.deliveryLat,
        activeTask.deliveryLng,
        100
      );

      if (deliveryCheck.inside && !triggeredGeofences.has('delivery_enter')) {
        triggeredGeofences.add('delivery_enter');
        console.log(`[LocationEngine] GEOFENCE: Assistant entered Delivery zone (${deliveryCheck.distanceMeters}m).`);

        const geofenceEvent: GeofenceEvent = {
          taskId: activeTask.taskId,
          assistantId: update.assistantId,
          geofenceType: 'delivery_enter',
          distanceMeters: deliveryCheck.distanceMeters,
          timestamp: new Date().toISOString(),
        };

        if (isUUID(recipientUserId)) {
          await NotificationService.sendTaskNotification(
            recipientUserId,
            activeTask.taskId,
            'task_updated',
            'Teslimat Konumuna Ulaştınız 🏁',
            'Teslimat adresine vardınız. Teslimat kodunu doğrulayarak görevi tamamlayabilirsiniz.'
          );
        }

        eventBus.publish({
          id: `geo-${Date.now()}`,
          type: 'TASK_UPDATED' as any,
          aggregateId: activeTask.taskId,
          payload: geofenceEvent,
          timestamp: new Date().toISOString(),
        });
      } else if (!deliveryCheck.inside && triggeredGeofences.has('delivery_enter') && !triggeredGeofences.has('delivery_exit')) {
        triggeredGeofences.add('delivery_exit');
        console.log(`[LocationEngine] GEOFENCE: Assistant exited Delivery zone.`);
      }
    }

    this.activeGeofences.set(activeTask.taskId, triggeredGeofences);
  }

  /**
   * Starts periodic GPS location tracking for an assistant
   */
  public static startTracking(assistantId: string, intervalMs = 5000): void {
    this.stopTracking(assistantId);

    console.log(`[LocationEngine] Started live GPS tracking for assistant ${assistantId} (every ${intervalMs / 1000}s).`);

    // Use HTML5 Geolocation API if running in browser environment
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      const watchId = navigator.geolocation.watchPosition(
        (pos) => {
          this.processLocationUpdate({
            assistantId,
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            heading: pos.coords.heading || 0,
            speed: pos.coords.speed || 0,
            updatedAt: new Date(pos.timestamp).toISOString(),
          });
        },
        (err) => {
          console.warn('[LocationEngine] HTML5 Geolocation error:', err.message);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 3000 }
      );

      this.watchIds.set(assistantId, watchId);
    } else {
      // Fallback simulated periodic GPS tracker
      const interval = setInterval(() => {
        const last = this.lastLocationMap.get(assistantId) || {
          assistantId,
          latitude: 40.7731,
          longitude: 30.3948,
          accuracy: 10,
          updatedAt: new Date().toISOString(),
        };

        this.processLocationUpdate({
          ...last,
          latitude: last.latitude + (Math.random() - 0.5) * 0.0005,
          longitude: last.longitude + (Math.random() - 0.5) * 0.0005,
          updatedAt: new Date().toISOString(),
        });
      }, intervalMs);

      this.trackingIntervals.set(assistantId, interval);
    }
  }

  /**
   * Stops tracking cleanly to prevent battery drain or memory leaks
   */
  public static stopTracking(assistantId: string): void {
    const watchId = this.watchIds.get(assistantId);
    if (watchId !== undefined && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchId);
      this.watchIds.delete(assistantId);
    }

    const interval = this.trackingIntervals.get(assistantId);
    if (interval) {
      clearInterval(interval);
      this.trackingIntervals.delete(assistantId);
    }

    console.log(`[LocationEngine] Stopped live GPS tracking for assistant ${assistantId}.`);
  }
}
