import { supabase, isSupabaseConfigured, isUUID, toUUID } from '@/lib/supabase';
import {
  Task,
  TaskStatus,
  CreateTaskInput,
  TaskEvent,
  TaskActorRole,
  isValidTaskTransition,
} from '@/types/task';
import { IntegrationService } from './integrationService';

export interface ServiceResult<T = any> {
  success: boolean;
  data?: T;
  error?: string;
}

/**
 * Production Task Engine Service for UĞRA Platform
 * Manages the entire lifecycle of task execution, state transitions, atomic assignments,
 * verification codes, and event auditing.
 */
export class TaskService {
  /**
   * Helper: Generate a random 6-digit numeric verification code
   */
  private static generateVerificationCode(): string {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  /**
   * Helper: Record task lifecycle event in task_events table
   */
  private static async logTaskEvent(
    taskId: string,
    actorId: string | undefined,
    actorRole: TaskActorRole,
    eventType: string,
    previousStatus: TaskStatus | undefined,
    newStatus: TaskStatus,
    metadata: Record<string, any> = {}
  ): Promise<void> {
    if (!isSupabaseConfigured || !supabase) {
      console.log(`[TaskEvent Mock] Task ${taskId}: ${eventType} (${previousStatus} -> ${newStatus}) by ${actorRole}`);
      return;
    }

    try {
      await supabase.from('task_events').insert({
        task_id: taskId,
        actor_id: actorId || null,
        actor_role: actorRole,
        event_type: eventType,
        previous_status: previousStatus || null,
        new_status: newStatus,
        metadata,
      });
    } catch (err) {
      console.error('Task event log error:', err);
    }
  }

  /**
   * @deprecated DO NOT USE FOR NEW ORDERS. Use LiveDispatchService.createOrderAndDispatch or ensureTaskCreatedForOrder instead.
   * Tasks must only be inserted into public.tasks via LiveDispatchService.
   */
  public static async createTask(input: CreateTaskInput): Promise<ServiceResult<Task>> {
    const code = this.generateVerificationCode();
    const offerPrice = Math.max(100, Number(input.customer_price ?? input.price ?? 250));
    const platformCommission = 0; // UĞRA does not charge order commission
    const assistantEarning = offerPrice; // 100% of customer offer goes to assistant

    let taskDesc = input.task_description?.trim() || '';
    if (!taskDesc && input.notes) {
      taskDesc = input.notes.replace(/^\[.*?\]\s*/, '').trim();
    }
    if (!taskDesc) {
      taskDesc = 'Hizmet Talebi';
    }

    const newTaskPayload = {
      customer_id: input.customer_id,
      partner_id: input.partner_id || null,
      task_type: input.task_type || 'hemen_ugra',
      urgency_type: input.urgency_type || 'standard',
      task_description: taskDesc,
      service_type: input.service_type || 'hemen',
      pickup_address: input.pickup_address,
      delivery_address: input.delivery_address,
      pickup_lat: input.pickup_lat || null,
      pickup_lng: input.pickup_lng || null,
      delivery_lat: input.delivery_lat || null,
      delivery_lng: input.delivery_lng || null,
      pickup_contact: input.pickup_contact || {},
      delivery_contact: input.delivery_contact || {},
      verification_code: code,
      verification_status: 'pending',
      price: offerPrice,
      customer_price: offerPrice,
      courier_net: offerPrice,
      distance_km: input.distance_km ?? 0,
      estimated_minutes: input.estimated_minutes ?? 0,
      assistant_earning: offerPrice,
      platform_commission: 0,
      status: 'created' as TaskStatus,
    };

    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('tasks')
          .insert(newTaskPayload)
          .select('*')
          .single();

        if (error) {
          return { success: false, error: error.message };
        }

        await this.logTaskEvent(
          data.id,
          input.customer_id,
          'customer',
          'created',
          undefined,
          'created',
          { task_type: input.task_type, price: input.price }
        );

        // Emit TASK_CREATED domain event
        await IntegrationService.emitTaskCreated({
          taskId: data.id,
          customerId: input.customer_id,
          partnerId: input.partner_id || undefined,
          price: input.price,
          pickupAddress: input.pickup_address,
          deliveryAddress: input.delivery_address,
          taskType: input.task_type,
        }, input.customer_id);

        return { success: true, data: data as Task };
      } catch (err: any) {
        return { success: false, error: err.message || 'Görev oluşturulurken bir hata oluştu.' };
      }
    }

    return { success: false, error: 'Supabase veritabanı bağlantısı bulunamadı.' };
  }

  /**
   * Fetch a single task by ID
   */
  public static async getTaskById(taskId: string): Promise<ServiceResult<Task>> {
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('tasks')
          .select('*')
          .eq('id', taskId)
          .single();

        if (error) return { success: false, error: error.message };
        return { success: true, data: data as Task };
      } catch (err: any) {
        return { success: false, error: err.message };
      }
    }

    return { success: false, error: 'Görev bulunamadı.' };
  }

  /**
   * Fetch all tasks (Admin/Operations query)
   */
  public static async getTasks(): Promise<ServiceResult<Task[]>> {
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('tasks')
          .select('*')
          .order('created_at', { ascending: false });

        if (error) return { success: false, error: error.message };
        return { success: true, data: (data || []) as Task[] };
      } catch (err: any) {
        return { success: false, error: err.message };
      }
    }

    return { success: true, data: [] };
  }

  /**
   * 2. Broadcast Task to available assistants in the pool
   */
  public static async broadcastTask(taskId: string, actorId?: string): Promise<ServiceResult<Task>> {
    return this.transitionTaskState(taskId, 'broadcasted', actorId, 'system', 'broadcasted');
  }

  /**
   * 3. Accept Task (Atomic execution to prevent duplicate assistant assignment)
   */
  public static async acceptTask(taskId: string, assistantId: string): Promise<ServiceResult<Task>> {
    if (isSupabaseConfigured && supabase) {
      try {
        const validTaskUuid = isUUID(taskId) ? taskId : toUUID(taskId);
        const validAssistantUuid = isUUID(assistantId) ? assistantId : toUUID(assistantId);

        // Conditional update directly via table
        const { data: existing } = await supabase.from('tasks').select('*').eq('id', validTaskUuid).maybeSingle();
        if (!existing) return { success: false, error: 'Görev bulunamadı.' };

        if (!isValidTaskTransition(existing.status, 'assigned')) {
          return { success: false, error: `Geçersiz durum geçişi: ${existing.status} -> assigned` };
        }

        if (existing.assistant_id) {
          return { success: false, error: 'Bu göreve zaten başka bir asistan atanmış.' };
        }

        const { data: updated, error: updateErr } = await supabase
          .from('tasks')
          .update({
            assistant_id: assistantId,
            status: 'assigned',
            assigned_at: new Date().toISOString(),
          })
          .eq('id', taskId)
          .is('assistant_id', null) // Atomic constraint check
          .select('*')
          .single();

        if (updateErr || !updated) {
          return { success: false, error: 'Görev kabul edilirken bir çakışma oluştu.' };
        }

        await this.logTaskEvent(taskId, assistantId, 'assistant', 'assigned', existing.status, 'assigned');

        await IntegrationService.emitTaskAccepted({
          taskId,
          assistantId,
          customerId: updated.customer_id,
        }, assistantId);

        return { success: true, data: updated as Task };
      } catch (err: any) {
        return { success: false, error: err.message || 'Görev kabul edilemedi.' };
      }
    }

    return { success: false, error: 'Supabase veritabanı bağlantısı bulunamadı.' };
  }

  /**
   * 4. Reject Task (by assistant, returns to broadcasted)
   */
  public static async rejectTask(taskId: string, assistantId: string, reason?: string): Promise<ServiceResult<null>> {
    await this.logTaskEvent(taskId, assistantId, 'assistant', 'rejected', undefined, 'broadcasted', { reason });
    return { success: true };
  }

  /**
   * 5. Assign Assistant manually (Admin or System)
   */
  public static async assignAssistant(taskId: string, assistantId: string, adminId?: string): Promise<ServiceResult<Task>> {
    return this.transitionTaskState(
      taskId,
      'assigned',
      adminId,
      adminId ? 'admin' : 'system',
      'assigned',
      { assistant_id: assistantId, assigned_at: new Date().toISOString() }
    );
  }

  /**
   * 6. Pickup Task (Assistant picked up the package/item)
   */
  public static async pickupTask(taskId: string, assistantId: string): Promise<ServiceResult<Task>> {
    return this.transitionTaskState(
      taskId,
      'picked_up',
      assistantId,
      'assistant',
      'picked_up',
      { pickup_at: new Date().toISOString() }
    );
  }

  /**
   * 7. Verify Task via Verification Code
   */
  public static async verifyTask(taskId: string, code: string, actorId: string): Promise<ServiceResult<boolean>> {
    if (!isSupabaseConfigured || !supabase) {
      return { success: true, data: true };
    }

    try {
      // Security check: Check if verification failed 3 times
      const { data: wrongAttempts } = await supabase
        .from('task_events')
        .select('id')
        .eq('task_id', taskId)
        .eq('event_type', 'verification_attempt')
        .eq('metadata->>success', 'false');

      if (wrongAttempts && wrongAttempts.length >= 3) {
        return {
          success: false,
          error: 'Doğrulama kodu 3 kez yanlış girildiği için kilitlendi. Lütfen müşteri hizmetleri ile iletişime geçin.',
        };
      }

      const { data: task, error } = await supabase.from('tasks').select('verification_code').eq('id', taskId).single();
      if (error || !task) {
        return { success: false, error: 'Görev bulunamadı.' };
      }

      const isMatch = task.verification_code.trim() === code.trim();
      if (!isMatch) {
        await this.logTaskEvent(taskId, actorId, 'assistant', 'verification_attempt', undefined, 'arrived_at_delivery', {
          success: false,
          entered_code: code,
        });
        return { success: false, error: 'Doğrulama kodu hatalı.' };
      }

      await supabase
        .from('tasks')
        .update({ verification_status: 'verified' })
        .eq('id', taskId);

      await this.logTaskEvent(taskId, actorId, 'assistant', 'verification_attempt', undefined, 'arrived_at_delivery', {
        success: true,
      });

      return { success: true, data: true };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  /**
   * 8. Complete Task
   */
  public static async completeTask(taskId: string, actorId: string, verificationCode?: string): Promise<ServiceResult<Task>> {
    // If code supplied, verify first
    if (verificationCode) {
      const verifyRes = await this.verifyTask(taskId, verificationCode, actorId);
      if (!verifyRes.success) {
        return { success: false, error: verifyRes.error };
      }
    }

    return this.transitionTaskState(
      taskId,
      'completed',
      actorId,
      'assistant',
      'completed',
      { delivered_at: new Date().toISOString(), verification_status: 'verified' }
    );
  }

  /**
   * 9. Cancel Task
   */
  public static async cancelTask(taskId: string, actorId: string, actorRole: TaskActorRole = 'customer', reason?: string): Promise<ServiceResult<Task>> {
    return this.transitionTaskState(
      taskId,
      'cancelled',
      actorId,
      actorRole,
      'cancelled',
      { cancelled_at: new Date().toISOString(), cancel_reason: reason }
    );
  }

  /**
   * 10. Fail Task (e.g., Unreachable customer, delivery issue)
   */
  public static async failTask(taskId: string, actorId: string, reason: string): Promise<ServiceResult<Task>> {
    return this.transitionTaskState(
      taskId,
      'failed',
      actorId,
      'assistant',
      'failed',
      { fail_reason: reason }
    );
  }

  /**
   * Public method to update task progress to any valid TaskStatus
   */
  public static async updateTaskStatus(
    taskId: string,
    targetStatus: TaskStatus,
    actorId: string,
    actorRole: TaskActorRole = 'assistant'
  ): Promise<ServiceResult<Task>> {
    return this.transitionTaskState(taskId, targetStatus, actorId, actorRole, targetStatus);
  }

  /**
   * Internal State Machine Executor with Strict Validation
   */
  private static async transitionTaskState(
    taskId: string,
    targetStatus: TaskStatus,
    actorId?: string,
    actorRole: TaskActorRole = 'system',
    eventType: string = 'status_update',
    additionalUpdates: Record<string, any> = {}
  ): Promise<ServiceResult<Task>> {
    if (isSupabaseConfigured && supabase) {
      try {
        // 1. Fetch current status
        const { data: currentTask, error: fetchErr } = await supabase
          .from('tasks')
          .select('*')
          .eq('id', taskId)
          .single();

        if (fetchErr || !currentTask) {
          return { success: false, error: 'Görev bulunamadı.' };
        }

        const currentStatus: TaskStatus = currentTask.status as TaskStatus;

        // 2. Validate transition against State Machine Rules (Admins can override)
        if (actorRole !== 'admin' && !isValidTaskTransition(currentStatus, targetStatus)) {
          return {
            success: false,
            error: `Geçersiz durum geçişi: '${currentStatus}' -> '${targetStatus}'`,
          };
        }

        // 3. Update task
        const updatePayload = {
          status: targetStatus,
          ...additionalUpdates,
        };

        const { data: updatedTask, error: updateErr } = await supabase
          .from('tasks')
          .update(updatePayload)
          .eq('id', taskId)
          .select('*')
          .single();

        if (updateErr) {
          return { success: false, error: updateErr.message };
        }

        // 4. Log event
        await this.logTaskEvent(
          taskId,
          actorId,
          actorRole,
          eventType,
          currentStatus,
          targetStatus,
          additionalUpdates
        );

        // 5. Emit Domain Events based on transition
        if (targetStatus === 'picked_up') {
          await IntegrationService.emitTaskPickedUp({
            taskId,
            assistantId: updatedTask.assistant_id || actorId || '',
            customerId: updatedTask.customer_id,
          }, actorId);
        } else if (targetStatus === 'completed') {
          await IntegrationService.emitTaskCompleted({
            taskId,
            assistantId: updatedTask.assistant_id || actorId || '',
            customerId: updatedTask.customer_id,
            partnerId: updatedTask.partner_id || undefined,
            price: updatedTask.price,
          }, actorId);
        } else if (targetStatus === 'cancelled') {
          await IntegrationService.emitTaskCancelled({
            taskId,
            customerId: updatedTask.customer_id,
            assistantId: updatedTask.assistant_id || undefined,
            price: updatedTask.price,
            reason: additionalUpdates.cancel_reason,
            cancelledBy: actorId,
          }, actorId);
        }

        return { success: true, data: updatedTask as Task };
      } catch (err: any) {
        return { success: false, error: err.message || 'Görev durumu güncellenemedi.' };
      }
    }

    return { success: false, error: 'Supabase veritabanı bağlantısı bulunamadı.' };
  }
}
