import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma.ts';
import { AppError } from '../utils/AppError.ts';
import { EmployeeStatus, Role } from '../generated/prisma/client.ts';
import type { ScopedActor } from '../utils/tenantScope.ts';

type BranchScope = {
  organizationId: string;
  branchId?: string;
};

interface CreateEmployeeWithAccountInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  role?: Role;
  phone?: string | null;
  designation: string;
  salary?: number;
  joiningDate?: string;
  departmentId: string;
  timezone?: string;
  shiftId?: string | null;
}

interface UpdateEmployeeInput {
  firstName?: string;
  lastName?: string;
  email?: string;
  role?: Role;
  phone?: string;
  designation?: string;
  salary?: number;
  joiningDate?: string;
  status?: EmployeeStatus;
  departmentId?: string;
  branchId?: string | null;
  timezone?: string;
  shiftId?: string | null;
  reconcileFutureOnly?: boolean;
}

const EMPLOYEE_INCLUDE = {
  department: { select: { id: true, name: true } },
  branch: { select: { id: true, name: true, city: true } },
  shift: { select: { id: true, name: true, timeZone: true } },
  user: { select: { id: true, email: true, role: true, isActive: true } },
} as const;

function isValidTimeZone(tz: string): boolean {
  if (typeof tz !== 'string') return false;
  const trimmed = tz.trim();
  if (!trimmed) return false;

  try {
    Intl.DateTimeFormat('en-US', { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

function buildEmployeeWhere(scope: BranchScope, includeInactive = false) {
  return {
    organizationId: scope.organizationId,
    ...(scope.branchId ? { branchId: scope.branchId } : {}),
    ...(includeInactive ? {} : { status: EmployeeStatus.Active }),
  };
}

export async function getAllEmployees(scope: BranchScope, includeInactive = false) {
  return prisma.employee.findMany({
    where: buildEmployeeWhere(scope, includeInactive),
    orderBy: { createdAt: 'desc' },
    include: EMPLOYEE_INCLUDE,
  });
}

export async function getEmployeeById(scope: BranchScope, id: string) {
  const employee = await prisma.employee.findFirst({
    where: {
      id,
      organizationId: scope.organizationId,
      ...(scope.branchId ? { branchId: scope.branchId } : {}),
    },
    include: EMPLOYEE_INCLUDE,
  });

  if (!employee) {
    throw new AppError('Employee not found.', 404);
  }

  return employee;
}

export async function createEmployee(scope: BranchScope, data: CreateEmployeeWithAccountInput) {
  const email = data.email.trim().toLowerCase();
  const roleToAssign: Role = data.role ?? Role.User;
  const branchId = scope.branchId ?? null;

  if (roleToAssign === Role.BranchAdmin && !branchId) {
    throw new AppError('Branch scope is required to create a BranchAdmin.', 400);
  }

  if (roleToAssign === Role.User && !branchId) {
    throw new AppError('Branch scope is required to create an employee.', 400);
  }

  const [existingUser, existingEmployee] = await Promise.all([
    prisma.user.findUnique({ where: { email } }),
    prisma.employee.findFirst({
      where: { email, organizationId: scope.organizationId },
    }),
  ]);

  if (existingUser || existingEmployee) {
    throw new AppError('An account or employee with this email already exists.', 409);
  }

  const department = await prisma.department.findFirst({
    where: { id: data.departmentId, organizationId: scope.organizationId },
  });

  if (!department) {
    throw new AppError('Selected department does not exist.', 404);
  }

  const tz = data.timezone?.trim() || 'Asia/Kolkata';
  if (!isValidTimeZone(tz)) {
    throw new AppError('Invalid IANA timezone.', 400);
  }

  if (data.shiftId) {
    const shift = await prisma.shift.findFirst({
      where: { id: data.shiftId, organizationId: scope.organizationId },
    });
    if (!shift) {
      throw new AppError('Selected shift does not exist.', 404);
    }
  }

  const passwordHash = await bcrypt.hash(data.password, 10);
  const fullName = `${data.firstName.trim()} ${data.lastName.trim()}`;
  const normalizedPhone = data.phone?.trim() ? data.phone.trim() : null;

  return prisma.$transaction(async (tx) => {
    const newUser = await tx.user.create({
      data: {
        name: fullName,
        email,
        passwordHash,
        role: roleToAssign,
        organizationId: scope.organizationId,
        branchId,
        isActive: true,
      },
    });

    return tx.employee.create({
      data: {
        firstName: data.firstName.trim(),
        lastName: data.lastName.trim(),
        email,
        phone: normalizedPhone,
        designation: data.designation.trim(),
        salary: data.salary,
        joiningDate: data.joiningDate ? new Date(`${data.joiningDate}T00:00:00.000Z`) : undefined,
        organizationId: scope.organizationId,
        branchId,
        departmentId: data.departmentId,
        timezone: tz,
        shiftId: data.shiftId || null,
        userId: newUser.id,
      },
      include: EMPLOYEE_INCLUDE,
    });
  });
}

export async function updateEmployee(
  scope: BranchScope,
  id: string,
  data: UpdateEmployeeInput
) {
  const employee = await prisma.employee.findFirst({
    where: {
      id,
      organizationId: scope.organizationId,
      ...(scope.branchId ? { branchId: scope.branchId } : {}),
    },
    include: {
      user: { select: { id: true, role: true } },
    },
  });

  if (!employee) {
    throw new AppError('Employee not found.', 404);
  }

  const nextRole = data.role ?? employee.user?.role;
  const nextBranchId =
    data.branchId !== undefined ? data.branchId : employee.branchId;

  if (nextRole === Role.BranchAdmin && !nextBranchId) {
    throw new AppError('Branch is required when assigning BranchAdmin role.', 400);
  }

  if (data.departmentId) {
    const department = await prisma.department.findFirst({
      where: { id: data.departmentId, organizationId: scope.organizationId },
    });
    if (!department) {
      throw new AppError('Selected department does not exist.', 404);
    }
  }

  if (data.branchId) {
    if (scope.branchId && data.branchId !== scope.branchId) {
      throw new AppError('Cannot reassign employee outside your branch scope.', 403);
    }

    const branch = await prisma.branch.findFirst({
      where: { id: data.branchId, organizationId: scope.organizationId },
      select: { id: true },
    });
    if (!branch) {
      throw new AppError('Selected branch does not exist.', 404);
    }
  }

  const normalizedTimezone =
    data.timezone === undefined ? undefined : data.timezone.trim();

  if (normalizedTimezone !== undefined && !isValidTimeZone(normalizedTimezone)) {
    throw new AppError('Invalid IANA timezone.', 400);
  }

  if (data.shiftId) {
    const shift = await prisma.shift.findFirst({
      where: { id: data.shiftId, organizationId: scope.organizationId },
    });
    if (!shift) {
      throw new AppError('Selected shift does not exist.', 404);
    }
  }

  const normalizedEmail = data.email?.trim().toLowerCase();

  if (normalizedEmail && normalizedEmail !== employee.email) {
    const [existingEmployee, existingUser] = await Promise.all([
      prisma.employee.findFirst({
        where: { email: normalizedEmail, organizationId: scope.organizationId },
      }),
      prisma.user.findUnique({ where: { email: normalizedEmail } }),
    ]);

    const conflictsEmployee = existingEmployee && existingEmployee.id !== employee.id;
    const conflictsUser = existingUser && existingUser.id !== employee.userId;

    if (conflictsEmployee || conflictsUser) {
      throw new AppError('An account or employee with this email already exists.', 409);
    }
  }

  const updatedFirstName = data.firstName?.trim() ?? employee.firstName;
  const updatedLastName = data.lastName?.trim() ?? employee.lastName;
  const trimmedPhone = data.phone?.trim();
  const normalizedPhone =
    data.phone === undefined
      ? undefined
      : trimmedPhone
        ? trimmedPhone
        : null;

  return prisma.$transaction(async (tx) => {
    if (
      employee.userId &&
      (data.firstName ||
        data.lastName ||
        normalizedEmail ||
        data.role !== undefined ||
        data.status !== undefined ||
        data.branchId !== undefined)
    ) {
      await tx.user.update({
        where: { id: employee.userId },
        data: {
          name: `${updatedFirstName} ${updatedLastName}`,
          ...(normalizedEmail && { email: normalizedEmail }),
          ...(data.role !== undefined && { role: data.role }),
          ...(data.status !== undefined && { isActive: data.status === 'Active' }),
          ...(data.branchId !== undefined && { branchId: data.branchId }),
        },
      });
    }

    return tx.employee.update({
      where: { id: employee.id },
      data: {
        firstName: data.firstName?.trim(),
        lastName: data.lastName?.trim(),
        email: normalizedEmail,
        phone: normalizedPhone,
        designation: data.designation?.trim(),
        salary: data.salary,
        joiningDate: data.joiningDate ? new Date(`${data.joiningDate}T00:00:00.000Z`) : undefined,
        status: data.status,
        departmentId: data.departmentId,
        ...(data.branchId !== undefined && { branchId: data.branchId }),
        timezone: normalizedTimezone,
        shiftId: data.shiftId === undefined ? undefined : data.shiftId || null,
      },
      include: EMPLOYEE_INCLUDE,
    });
  });
}

export async function deactivateEmployee(scope: BranchScope, id: string) {
  const employee = await prisma.employee.findFirst({
    where: {
      id,
      organizationId: scope.organizationId,
      ...(scope.branchId ? { branchId: scope.branchId } : {}),
    },
  });

  if (!employee) {
    throw new AppError('Employee not found.', 404);
  }

  if (employee.status === 'Inactive') {
    throw new AppError('Employee is already inactive.', 400);
  }

  return prisma.$transaction(async (tx) => {
    if (employee.userId) {
      await tx.user.update({
        where: { id: employee.userId },
        data: {
          isActive: false,
        },
      });
    }

    return tx.employee.update({
      where: { id: employee.id },
      data: {
        status: 'Inactive',
      },
      include: EMPLOYEE_INCLUDE,
    });
  });
}

export type { ScopedActor };