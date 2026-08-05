import { LocationUpdate, QueuedLocationUpdate } from '@/types/location';

const LOCATION_QUEUE_KEY = 'ugra_offline_location_queue';
const MAX_QUEUE_SIZE = 100;

/**
 * Offline Location Queue Service
 * Buffers location updates in LocalStorage when offline and flushes them on network re-connection.
 */
export class LocationQueueService {
  /**
   * Retrieves current queued items
   */
  public static getQueue(): QueuedLocationUpdate[] {
    try {
      const data = localStorage.getItem(LOCATION_QUEUE_KEY);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  }

  /**
   * Enqueues a location update for offline retry
   */
  public static enqueue(update: LocationUpdate): void {
    try {
      const queue = this.getQueue();
      const queuedItem: QueuedLocationUpdate = {
        ...update,
        queueId: `loc-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        retryCount: 0,
      };

      queue.push(queuedItem);

      // Keep only last N items to conserve storage
      if (queue.length > MAX_QUEUE_SIZE) {
        queue.shift();
      }

      localStorage.setItem(LOCATION_QUEUE_KEY, JSON.stringify(queue));
      console.log(`[LocationQueue] Enqueued offline location update (${queue.length} in queue).`);
    } catch (err) {
      console.error('[LocationQueue] Failed to enqueue location update:', err);
    }
  }

  /**
   * Clears all items in queue
   */
  public static clearQueue(): void {
    try {
      localStorage.removeItem(LOCATION_QUEUE_KEY);
    } catch (err) {
      console.error('[LocationQueue] Failed to clear queue:', err);
    }
  }

  /**
   * Attempts to flush queued updates using provided async sender callback
   */
  public static async flushQueue(
    sendFn: (update: LocationUpdate) => Promise<boolean>
  ): Promise<{ flushedCount: number; remainingCount: number }> {
    const queue = this.getQueue();
    if (queue.length === 0) {
      return { flushedCount: 0, remainingCount: 0 };
    }

    console.log(`[LocationQueue] Attempting to flush ${queue.length} queued locations...`);
    const remainingQueue: QueuedLocationUpdate[] = [];
    let flushedCount = 0;

    for (const item of queue) {
      try {
        const success = await sendFn(item);
        if (success) {
          flushedCount += 1;
        } else {
          item.retryCount += 1;
          if (item.retryCount < 5) {
            remainingQueue.push(item);
          }
        }
      } catch {
        item.retryCount += 1;
        if (item.retryCount < 5) {
          remainingQueue.push(item);
        }
      }
    }

    try {
      localStorage.setItem(LOCATION_QUEUE_KEY, JSON.stringify(remainingQueue));
    } catch (err) {
      console.error('[LocationQueue] Failed to save remaining queue:', err);
    }

    console.log(`[LocationQueue] Flushed ${flushedCount} locations. ${remainingQueue.length} remaining.`);
    return { flushedCount, remainingCount: remainingQueue.length };
  }
}
