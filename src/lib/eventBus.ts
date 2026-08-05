import { DomainEvent, DomainEventType } from './domainEvents';

export type EventHandler<T = any> = (event: DomainEvent<T>) => Promise<void> | void;

interface QueuedEvent {
  event: DomainEvent;
  retries: number;
  maxRetries: number;
  lastError?: string;
}

class EventBus {
  private handlers: Map<DomainEventType, Set<EventHandler>> = new Map();
  private eventQueue: QueuedEvent[] = [];
  private isProcessingQueue = false;

  /**
   * Subscribe a handler to a specific domain event type
   */
  public subscribe<T = any>(eventType: DomainEventType, handler: EventHandler<T>): () => void {
    if (!this.handlers.has(eventType)) {
      this.handlers.set(eventType, new Set());
    }
    this.handlers.get(eventType)!.add(handler as EventHandler);

    // Return unsubscribe function
    return () => this.unsubscribe(eventType, handler as EventHandler);
  }

  /**
   * Unsubscribe a handler from a domain event type
   */
  public unsubscribe(eventType: DomainEventType, handler: EventHandler): void {
    const set = this.handlers.get(eventType);
    if (set) {
      set.delete(handler);
      if (set.size === 0) {
        this.handlers.delete(eventType);
      }
    }
  }

  /**
   * Publish an event synchronously to all active subscribers
   */
  public async publish<T = any>(event: DomainEvent<T>): Promise<void> {
    console.log(`[EventBus] Publishing event: ${event.type} (ID: ${event.id})`, event.payload);
    const subscribers = this.handlers.get(event.type);
    if (!subscribers || subscribers.size === 0) {
      return;
    }

    const promises: Promise<void>[] = [];
    subscribers.forEach((handler) => {
      try {
        const result = handler(event);
        if (result instanceof Promise) {
          promises.push(
            result.catch((err) => {
              console.error(`[EventBus] Handler error for event ${event.type}:`, err);
              this.queue(event, 3, err?.message || String(err));
            })
          );
        }
      } catch (err: any) {
        console.error(`[EventBus] Sync handler error for event ${event.type}:`, err);
        this.queue(event, 3, err?.message || String(err));
      }
    });

    await Promise.allSettled(promises);
  }

  /**
   * Alias for publish()
   */
  public async emit<T = any>(event: DomainEvent<T>): Promise<void> {
    return this.publish(event);
  }

  /**
   * Add a failed or background event to the retry queue
   */
  public queue(event: DomainEvent, maxRetries: number = 3, initialError?: string): void {
    console.warn(`[EventBus] Queueing event for retry: ${event.type} (Reason: ${initialError || 'Background task'})`);
    this.eventQueue.push({
      event,
      retries: 0,
      maxRetries,
      lastError: initialError,
    });
    this.processQueue();
  }

  /**
   * Retry queued events
   */
  public async retry(): Promise<void> {
    if (this.eventQueue.length === 0) return;
    console.log(`[EventBus] Retrying ${this.eventQueue.length} queued events...`);
    await this.processQueue(true);
  }

  /**
   * Internal queue processor
   */
  private async processQueue(forceRetry: boolean = false): Promise<void> {
    if (this.isProcessingQueue) return;
    this.isProcessingQueue = true;

    try {
      const remainingQueue: QueuedEvent[] = [];

      for (const item of this.eventQueue) {
        if (item.retries >= item.maxRetries && !forceRetry) {
          console.error(`[EventBus] Max retries reached for event ${item.event.type} (${item.event.id}). Dropping event.`);
          continue;
        }

        item.retries += 1;
        try {
          const subscribers = this.handlers.get(item.event.type);
          if (subscribers) {
            for (const handler of subscribers) {
              await handler(item.event);
            }
          }
        } catch (err: any) {
          console.error(`[EventBus] Retry failed for event ${item.event.type} (Attempt ${item.retries}):`, err);
          item.lastError = err?.message || String(err);
          remainingQueue.push(item);
        }
      }

      this.eventQueue = remainingQueue;
    } finally {
      this.isProcessingQueue = false;
    }
  }
}

export const eventBus = new EventBus();
