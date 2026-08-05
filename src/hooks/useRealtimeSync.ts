import { useEffect } from 'react';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { IntegrationService } from '@/services/integrationService';
import { eventBus } from '@/lib/eventBus';
import { createDomainEvent } from '@/lib/domainEvents';

/**
 * Production Realtime Synchronization Hook for UĞRA Platform
 * Listens to Supabase Realtime Postgres Changes on tasks, wallets, notifications,
 * and ratings tables, and pipes live mutations directly into the EventBus.
 */
export function useRealtimeSync(userId?: string): void {
  useEffect(() => {
    // Ensure Integration Engine service listeners are active
    IntegrationService.initialize();

    if (!isSupabaseConfigured || !supabase) {
      console.log('[RealtimeSync] Running in mock/offline mode (Realtime disabled).');
      return;
    }

    console.log('[RealtimeSync] Subscribing to Supabase Realtime channels for Tasks, Wallets, Notifications, and Ratings...');

    const channel = supabase
      .channel('ugra-realtime-engine')
      // 1. Tasks Table Listener
      .on(
        'postgres_changes' as any,
        { event: '*', schema: 'public', table: 'tasks' },
        (payload: any) => {
          console.log('[RealtimeSync] Task table change:', payload.eventType, payload.new);
          const newRow = payload.new as any;
          if (!newRow) return;

          if (payload.eventType === 'INSERT') {
            eventBus.publish(
              createDomainEvent('TASK_CREATED', newRow.id, {
                taskId: newRow.id,
                customerId: newRow.customer_id,
                partnerId: newRow.partner_id,
                price: newRow.price,
                pickupAddress: newRow.pickup_address,
                deliveryAddress: newRow.delivery_address,
                taskType: newRow.task_type,
              })
            );
          } else if (payload.eventType === 'UPDATE') {
            const oldRow = payload.old as any;
            if (newRow.status === 'assigned' && oldRow?.status !== 'assigned') {
              eventBus.publish(
                createDomainEvent('TASK_ACCEPTED', newRow.id, {
                  taskId: newRow.id,
                  assistantId: newRow.assistant_id,
                  customerId: newRow.customer_id,
                })
              );
            } else if (newRow.status === 'picked_up' && oldRow?.status !== 'picked_up') {
              eventBus.publish(
                createDomainEvent('TASK_PICKED_UP', newRow.id, {
                  taskId: newRow.id,
                  assistantId: newRow.assistant_id,
                  customerId: newRow.customer_id,
                })
              );
            } else if (newRow.status === 'completed' && oldRow?.status !== 'completed') {
              eventBus.publish(
                createDomainEvent('TASK_COMPLETED', newRow.id, {
                  taskId: newRow.id,
                  assistantId: newRow.assistant_id,
                  customerId: newRow.customer_id,
                  partnerId: newRow.partner_id,
                  price: newRow.price,
                })
              );
            } else if (newRow.status === 'cancelled' && oldRow?.status !== 'cancelled') {
              eventBus.publish(
                createDomainEvent('TASK_CANCELLED', newRow.id, {
                  taskId: newRow.id,
                  customerId: newRow.customer_id,
                  assistantId: newRow.assistant_id,
                  price: newRow.price,
                  reason: newRow.cancel_reason,
                })
              );
            }
          }
        }
      )
      // 2. Wallets Table Listener
      .on(
        'postgres_changes' as any,
        { event: '*', schema: 'public', table: 'wallets' },
        (payload: any) => {
          console.log('[RealtimeSync] Wallet table change:', payload.eventType, payload.new);
          const newRow = payload.new as any;
          if (!newRow) return;

          eventBus.publish(
            createDomainEvent('WALLET_UPDATED', newRow.profile_id, {
              profileId: newRow.profile_id,
              walletId: newRow.id,
              transactionType: 'realtime_update',
              amount: 0,
              newBalance: newRow.available_balance,
              description: 'Realtime bakiye güncellemesi',
            })
          );
        }
      )
      // 3. Notifications Table Listener
      .on(
        'postgres_changes' as any,
        { event: 'INSERT', schema: 'public', table: 'notifications' },
        (payload: any) => {
          console.log('[RealtimeSync] Notification inserted:', payload.new);
          const newRow = payload.new as any;
          if (!newRow) return;

          eventBus.publish(
            createDomainEvent('NOTIFICATION_CREATED', newRow.id, {
              notificationId: newRow.id,
              recipientProfileId: newRow.recipient_profile_id,
              title: newRow.title,
              body: newRow.body,
              type: newRow.type,
            })
          );
        }
      )
      // 4. Ratings Table Listener
      .on(
        'postgres_changes' as any,
        { event: 'INSERT', schema: 'public', table: 'ratings' },
        (payload: any) => {
          console.log('[RealtimeSync] Rating inserted:', payload.new);
          const newRow = payload.new as any;
          if (!newRow) return;

          eventBus.publish(
            createDomainEvent('RATING_CREATED', newRow.id, {
              ratingId: newRow.id,
              taskId: newRow.task_id,
              reviewerProfileId: newRow.reviewer_profile_id,
              targetProfileId: newRow.target_profile_id,
              targetType: newRow.target_type,
              score: newRow.score,
              comment: newRow.comment,
              tags: newRow.tags,
            })
          );
        }
      )
      .subscribe((status: any) => {
        console.log('[RealtimeSync] Channel status:', status);
      });

    return () => {
      console.log('[RealtimeSync] Unsubscribing from Realtime channel...');
      if (supabase && typeof supabase.removeChannel === 'function') {
        supabase.removeChannel(channel);
      }
    };
  }, [userId]);
}
