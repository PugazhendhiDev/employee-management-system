import { prisma } from '../lib/prisma.ts';
import { AppError } from '../utils/AppError.ts';
import type { TenantScope } from './attendance.service.ts';

function getTodayDate(): Date {
  const now = new Date();
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  return new Date(`${yyyy}-${mm}-${dd}T00:00:00.000Z`);
}

export async function getAdminDashboardStats(scope: TenantScope) {
  const today = getTodayDate();

  const employeeWhere = {
    organizationId: scope.organizationId,
    ...(scope.branchId ? { branchId: scope.branchId } : {}),
  };

  const [
    totalEmployees,
    totalDepartments,
    presentToday,
    pendingLeaves,
    recentLeaves,
    todayAttendance,
  ] = await Promise.all([
    prisma.employee.count({
      where: {
        ...employeeWhere,
        status: 'Active',
      },
    }),
    prisma.department.count({
      where: { organizationId: scope.organizationId },
    }),
    prisma.attendance.count({
      where: {
        date: today,
        status: { in: ['Present', 'Late', 'HalfDay'] },
        employee: employeeWhere,
      },
    }),
    prisma.leave.count({
      where: {
        status: 'Pending',
        employee: employeeWhere,
      },
    }),
    prisma.leave.findMany({
      where: {
        status: 'Pending',
        employee: employeeWhere,
      },
      take: 5,
      orderBy: { createdAt: 'desc' },
      include: {
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            designation: true,
            branchId: true,
            department: { select: { name: true } },
          },
        },
      },
    }),
    prisma.attendance.findMany({
      where: {
        date: today,
        employee: employeeWhere,
      },
      take: 5,
      orderBy: { checkIn: 'desc' },
      include: {
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            designation: true,
            branchId: true,
            department: { select: { name: true } },
          },
        },
      },
    }),
  ]);

  return {
    stats: {
      totalEmployees,
      totalDepartments,
      presentToday,
      pendingLeaves,
    },
    recentLeaves,
    todayAttendance,
  };
}

export async function getUserDashboardStats(userId: string) {
  const employee = await prisma.employee.findUnique({
    where: { userId },
    include: {
      department: { select: { id: true, name: true } },
    },
  });

  if (!employee) {
    throw new AppError('Employee profile not found for this user.', 404);
  }

  const today = getTodayDate();

  const [
    todayAttendance,
    totalPresentDays,
    pendingLeaves,
    approvedLeaves,
    recentLeaves,
  ] = await Promise.all([
    prisma.attendance.findUnique({
      where: {
        employeeId_date: {
          employeeId: employee.id,
          date: today,
        },
      },
    }),
    prisma.attendance.count({
      where: {
        employeeId: employee.id,
        status: { in: ['Present', 'Late', 'HalfDay'] },
        employee: { organizationId: employee.organizationId },
      },
    }),
    prisma.leave.count({
      where: {
        employeeId: employee.id,
        status: 'Pending',
        employee: { organizationId: employee.organizationId },
      },
    }),
    prisma.leave.count({
      where: {
        employeeId: employee.id,
        status: 'Approved',
        employee: { organizationId: employee.organizationId },
      },
    }),
    prisma.leave.findMany({
      where: {
        employeeId: employee.id,
        employee: { organizationId: employee.organizationId },
      },
      take: 5,
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  return {
    employee,
    todayAttendance,
    stats: {
      totalPresentDays,
      pendingLeaves,
      approvedLeaves,
    },
    recentLeaves,
  };
}