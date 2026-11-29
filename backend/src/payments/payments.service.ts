import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ProcessPaymentDto } from './dto/process-payment.dto';
import { MembershipPlan } from '@prisma/client';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  private readonly accessToken: string;

  constructor(private readonly prisma: PrismaService) {
    this.accessToken = process.env.MP_ACCESS_TOKEN || '';
    if (!this.accessToken) {
      this.logger.warn('⚠️ MP_ACCESS_TOKEN no está definido en variables de entorno.');
    }
  }

  async processPayment(dto: ProcessPaymentDto, authUserId?: string) {
    try {
      this.logger.log(`Iniciando cobro vía Orders API Mercado Pago por $${dto.transaction_amount} CLP para ${dto.payer.email}`);

      // Detectar automáticamente si es tarjeta de débito o crédito
      const isDebit =
        dto.payment_method_id?.toLowerCase().includes('deb') ||
        dto.payment_type_id === 'debit_card';

      // En Chile, Mercado Pago requiere 'debvisa' o 'debmaster' para débito
      let paymentMethodId = dto.payment_method_id;
      if (isDebit) {
        if (paymentMethodId === 'visa') paymentMethodId = 'debvisa';
        if (paymentMethodId === 'master') paymentMethodId = 'debmaster';
      }

      const paymentMethodType = isDebit ? 'debit_card' : (dto.payment_type_id || 'credit_card');
      const installmentsCount = isDebit ? 1 : (Number(dto.installments) || 1);

      const paymentMethodObj: Record<string, any> = {
        id: paymentMethodId,
        type: paymentMethodType,
        token: dto.token,
        statement_descriptor: 'PROFUNCIONAL',
      };

      // En Mercado Pago Orders API, prepaid_card prohíbe la propiedad installments
      if (paymentMethodType !== 'prepaid_card') {
        paymentMethodObj.installments = installmentsCount;
      }

      const orderPayload = {
        type: 'online',
        processing_mode: 'automatic',
        external_reference: `PROFUNCIONAL-${Date.now()}`,
        total_amount: String(Math.round(dto.transaction_amount)),
        items: [
          {
            title: dto.description || 'Servicio ProFuncional',
            unit_price: String(Math.round(dto.transaction_amount)),
            quantity: 1,
            category_id: 'services',
            external_code: dto.serviceId || 'PROFUNCIONAL-PACK',
          },
        ],
        transactions: {
          payments: [
            {
              payment_method: paymentMethodObj,
              amount: String(Math.round(dto.transaction_amount)),
            },
          ],
        },
        payer: {
          email: dto.payer.email || 'test_user_7198116789143971735@testuser.com',
          first_name: dto.payer.first_name || 'Paciente',
          last_name: dto.payer.last_name || 'ProFuncional',
          phone: dto.payer.phone || {
            area_code: '56',
            number: '912345678',
          },
          identification: dto.payer.identification?.number
            ? dto.payer.identification
            : {
                type: 'RUT',
                number: '111111111',
              },
        },
      };

      const res = await fetch('https://api.mercadopago.com/v1/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.accessToken}`,
          'X-Idempotency-Key': `order-${Date.now()}-${Math.random().toString(36).substring(7)}`,
          'User-Agent': 'MercadoPago Node.js SDK v3.6.1 (node v24.15.0-x64-win32)',
          'X-Product-Id': 'bc32b6ntrpp001u8nhkg',
          'X-Tracking-Id': 'platform:v24|v24.15.0,type:SDK3.6.1,so;',
          ...(dto.deviceId ? { 'X-Meli-Session-Id': dto.deviceId } : {}),
        },
        body: JSON.stringify(orderPayload),
      });

      const orderResponse = await res.json();

      if (!res.ok) {
        this.logger.error('Respuesta de error de Mercado Pago Orders API:', JSON.stringify(orderResponse));

        // Si la orden fue evaluada pero el pago fue rechazado por simulación (OTHE, CALL, FUND, SECU, etc.)
        const failedPayment = orderResponse.data?.transactions?.payments?.[0];
        if (failedPayment) {
          return {
            success: false,
            status: failedPayment.status || 'rejected',
            status_detail: failedPayment.status_detail || orderResponse.errors?.[0]?.details?.[0] || 'cc_rejected_other_reason',
            id: failedPayment.id || orderResponse.data?.id,
            payment_method_id: paymentMethodId,
            transaction_amount: dto.transaction_amount,
            installments: installmentsCount,
          };
        }

        const errDetail =
          orderResponse.errors?.[0]?.details?.join(' | ') ||
          orderResponse.errors?.[0]?.message ||
          orderResponse.message ||
          'Error procesando la orden en Mercado Pago.';
        throw new BadRequestException(errDetail);
      }

      this.logger.log(`Orden procesada en Mercado Pago: ID=${orderResponse.id}, status=${orderResponse.status}`);

      const paymentResult = orderResponse.transactions?.payments?.[0];
      const isApproved =
        orderResponse.status === 'processed' ||
        paymentResult?.status === 'processed' ||
        paymentResult?.status === 'approved';

      const paymentId = paymentResult?.id || orderResponse.id;

      // Si el pago fue aprobado, acreditar sesiones en Neon
      if (isApproved) {
        await this.accreditSessions(dto, authUserId);
      }

      return {
        success: isApproved,
        status: isApproved ? 'approved' : orderResponse.status,
        status_detail: paymentResult?.status_detail || orderResponse.status_detail || 'accredited',
        id: paymentId,
        payment_method_id: dto.payment_method_id,
        transaction_amount: dto.transaction_amount,
        installments: dto.installments,
      };
    } catch (error: any) {
      this.logger.error('Error procesando pago con Mercado Pago:', error);
      const msg = error?.message || error?.cause?.description || 'Error procesando el pago en Mercado Pago.';
      throw new BadRequestException(msg);
    }
  }

  async handleWebhook(body: any) {
    this.logger.log(`Webhook Mercado Pago recibido: ${JSON.stringify(body)}`);
    return { received: true };
  }

  private async accreditSessions(dto: ProcessPaymentDto, authUserId?: string) {
    try {
      const targetUserId = dto.memberId || authUserId;
      if (!targetUserId && !dto.payer.email) return;

      const user = await this.prisma.user.findFirst({
        where: {
          OR: [
            ...(targetUserId ? [{ id: targetUserId }] : []),
            ...(dto.payer.email ? [{ email: dto.payer.email }] : []),
          ],
        },
      });

      if (!user) {
        this.logger.warn(`No se encontró usuario para acreditar sesiones: ${targetUserId} / ${dto.payer.email}`);
        return;
      }

      const sessionsToAdd = dto.sessions || 1;
      const packName = dto.description || 'Paquete de Sesiones';
      const resolvedPlan =
        sessionsToAdd <= 4
          ? MembershipPlan.BASIC
          : sessionsToAdd <= 8
            ? MembershipPlan.STANDARD
            : MembershipPlan.PREMIUM;
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 30);

      // Crear o renovar paquete activo
      await this.prisma.sessionPackage.create({
        data: {
          userId: user.id,
          packName,
          plan: resolvedPlan,
          totalSessions: sessionsToAdd,
          remainingSessions: sessionsToAdd,
          price: Number(dto.transaction_amount),
          expiresAt,
          isActive: true,
        },
      });

      // Registrar en log de actividades
      await this.prisma.activityLog.create({
        data: {
          userId: user.id,
          userName: user.name,
          action: `Acreditación automática de ${sessionsToAdd} sesiones vía Checkout Mercado Pago (${packName}).`,
        },
      });

      this.logger.log(`Acreditadas ${sessionsToAdd} sesiones exitosamente a ${user.name} (${user.email})`);
    } catch (e) {
      this.logger.error('Error acreditando sesiones post-pago:', e);
    }
  }
}
