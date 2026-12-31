import { prisma } from '../lib/prisma.ts';
import { AppError } from '../utils/AppError.ts';
import { LeaveStatus } from '../generated/prisma/client.ts';
import type { TenantScope } from './attendance.service.ts';

interface ApplyLeaveInput {
  type: string;
  startDate: string;
  endDate: string;
  reason: string;
}

export async function getAllLeaves(scope: TenantScope, status?: LeaveStatus) {
  return prisma.leave.findMany({
    where: {
      ...(status ? { status } : {}),
      employee: {
        organizationId: scope.organizationId,
        ...(scope.branchId ? { branchId: scope.branchId } : {}),
      },
    },
    orderBy: { createdAt: 'desc' },
    include: {
      employee: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          designation: true,
          branchId: true,
          organizationId: true,
          department: { select: { id: true, name: true } },
        },
      },
    },
  });
}

export async function getLeavesByUserId(userId: string) {
  const employee = await prisma.employee.findUnique({
    where: { userId },
  });

  if (!employee) {
    throw new AppError('Employee profile not found for this user.', 404);
  }

  return prisma.leave.findMany({
    where: {
      employeeId: employee.id,
      employee: { organizationId: employee.organizationId },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function applyLeave(userId: string, data: ApplyLeaveInput) {
  const employee = await prisma.employee.findUnique({
    where: { userId },
  });

  if (!employee) {
    throw new AppError('Employee profile not found for this user.', 404);
  }

  if (employee.status === 'Inactive') {
    throw new AppError('Inactive employees cannot apply for leave.', 403);
  }

  if (!employee.organizationId) {
    throw new AppError('Organization scope is missing on employee profile.', 403);
  }

  const start = new Date(data.startDate);
  const end = new Date(data.endDate);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new AppError('Invalid start date or end date.', 400);
  }

  if (end < start) {
    throw new AppError('End date cannot be earlier than start date.', 400);
  }

  return prisma.leave.create({
    data: {
      type: data.type.trim(),
      startDate: start,
      endDate: end,
      reason: data.reason.trim(),
      employeeId: employee.id,
    },
  });
}

export async function updateLeaveStatus(
  scope: TenantScope,
  id: string,
  status: LeaveStatus
) {
  const leave = await prisma.leave.findFirst({
    where: {
      id,
      employee: {
        organizationId: scope.organizationId,
        ...(scope.branchId ? { branchId: scope.branchId } : {}),
      },
    },
  });

  if (!leave) {
    throw new AppError('Leave request not found.', 404);
  }

  if (leave.status !== 'Pending') {
    throw new AppError(`Leave request has already been ${leave.status.toLowerCase()}.`, 400);
  }

  return prisma.leave.update({
    where: { id: leave.id },
    data: { status },
    include: {
      employee: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          branchId: true,
          organizationId: true,
        },
      },
    },
  });
}

export async function cancelLeave(id: string, userId: string) {
  const employee = await prisma.employee.findUnique({
    where: { userId },
  });

  if (!employee) {
    throw new AppError('Employee profile not found.', 404);
  }

  const leave = await prisma.leave.findFirst({
    where: {
      id,
      employeeId: employee.id,
      employee: { organizationId: employee.organizationId },
    },
  });

  if (!leave) {
    throw new AppError('Leave request not found.', 404);
  }

  if (leave.status !== 'Pending') {
    throw new AppError('Only pending leave requests can be cancelled.', 400);
  }

  return prisma.leave.delete({
    where: { id: leave.id },
  });
}