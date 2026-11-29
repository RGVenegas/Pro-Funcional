import { Injectable, NotFoundException } from '@nestjs/common';
import { serial } from '../common/transaction';
import { PrismaService } from '../prisma/prisma.service';
import { CreateClinicalEvaluationDto, UpdateClinicalEvaluationDto } from './dto/clinical-evaluation.dto';

@Injectable()
export class ClinicalService {
  constructor(private prisma: PrismaService) {}

  async createEvaluation(
    patientId: string,
    professionalId: string,
    professionalName: string,
    dto: CreateClinicalEvaluationDto,
  ) {
    const patient = await this.prisma.user.findUnique({
      where: { id: patientId },
    });

    if (!patient) {
      throw new NotFoundException('Paciente no encontrado');
    }

    return serial(this.prisma, async (tx) => {
      // 1. Crear registro clínico
      const evalRecord = await tx.clinicalEvaluation.create({
        data: {
          patientId,
          professionalId,
          professionalName,
          evaPain: dto.evaPain,
          romDegrees: dto.romDegrees,
          jointOrArea: dto.jointOrArea,
          subjective: dto.subjective,
          objective: dto.objective,
          assessment: dto.assessment,
          plan: dto.plan,
          physicalRestrictions: dto.physicalRestrictions,
        },
      });

      const current = await tx.user.findUnique({ where: { id: patientId } });
      const care: any = structuredClone(current.care || {});
      if (care.routine) { care.routine.status = 'draft'; delete care.routine.approvedAt; delete care.routine.approvedBy; await tx.user.update({ where: { id: patientId }, data: { care } }); }
      // 2. Actualizar restricciones globales del paciente si se especifican
      if (dto.physicalRestrictions !== undefined) {
        await tx.user.update({
          where: { id: patientId },
          data: {
            physicalRestrictions: dto.physicalRestrictions,
          },
        });
      }

      // 3. Registrar actividad
      await tx.activityLog.create({
        data: {
          userId: patientId,
          userName: patient.name,
          action: `registró evaluación kinésica (EVA: ${dto.evaPain}/10 - ROM: ${dto.romDegrees}° en ${dto.jointOrArea}) por ${professionalName}`,
        },
      });

      return evalRecord;
    });
  }

  async getPatientHistory(patientId: string) {
    const records = await this.prisma.clinicalEvaluation.findMany({
      where: { patientId },
      orderBy: { date: 'desc' },
    });

    // Formatear datos para curvas de Recharts
    const chartData = [...records].reverse().map((r, idx) => ({
      session: `Sesión ${idx + 1}`,
      date: r.date.toLocaleDateString('es-CL', { day: '2-digit', month: 'short' }),
      evaPain: r.evaPain,
      romDegrees: r.romDegrees,
      jointOrArea: r.jointOrArea,
      note: r.assessment,
    }));

    return {
      history: records,
      chartData,
    };
  }

  async updateEvaluation(
    patientId: string,
    evalId: string,
    dto: UpdateClinicalEvaluationDto,
    professionalName = 'Staff',
  ) {
    return serial(this.prisma, async (tx) => {
      const record = await tx.clinicalEvaluation.findUnique({ where: { id: evalId } });
      if (!record || record.patientId !== patientId) {
        throw new NotFoundException('Evaluación kinésica no encontrada');
      }

      const updated = await tx.clinicalEvaluation.update({
        where: { id: evalId },
        data: {
          ...(dto.evaPain !== undefined ? { evaPain: dto.evaPain } : {}),
          ...(dto.romDegrees !== undefined ? { romDegrees: dto.romDegrees } : {}),
          ...(dto.jointOrArea !== undefined ? { jointOrArea: dto.jointOrArea } : {}),
          ...(dto.subjective !== undefined ? { subjective: dto.subjective } : {}),
          ...(dto.objective !== undefined ? { objective: dto.objective } : {}),
          ...(dto.assessment !== undefined ? { assessment: dto.assessment } : {}),
          ...(dto.plan !== undefined ? { plan: dto.plan } : {}),
          ...(dto.physicalRestrictions !== undefined ? { physicalRestrictions: dto.physicalRestrictions } : {}),
        },
      });

      const current = await tx.user.findUnique({ where: { id: patientId } });
      if (current) {
        const care: any = structuredClone(current.care || {});
        const userUpdate: any = {};
        if (care.routine) {
          care.routine.status = 'draft';
          delete care.routine.approvedAt;
          delete care.routine.approvedBy;
          userUpdate.care = care;
        }
        if (dto.physicalRestrictions !== undefined) {
          userUpdate.physicalRestrictions = dto.physicalRestrictions;
        }
        if (Object.keys(userUpdate).length > 0) {
          await tx.user.update({ where: { id: patientId }, data: userUpdate });
        }
        await tx.activityLog.create({
          data: {
            userId: patientId,
            userName: current.name,
            action: `actualizó evaluación kinésica (${updated.jointOrArea}) por ${professionalName}`,
          },
        });
      }

      return updated;
    });
  }

  async deleteEvaluation(patientId: string, evalId: string) {
    return serial(this.prisma, async (tx) => {
      const record = await tx.clinicalEvaluation.findUnique({ where: { id: evalId } });
      if (!record || record.patientId !== patientId) {
        throw new NotFoundException('Evaluación kinésica no encontrada');
      }
      await tx.clinicalEvaluation.delete({ where: { id: evalId } });
      return { success: true, message: 'Evaluación kinésica eliminada correctamente' };
    });
  }
}
