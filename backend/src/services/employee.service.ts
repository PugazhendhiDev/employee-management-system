import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma.ts';
import { AppError } from '../utils/AppError.ts';
import { EmployeeStatus } from '../generated/prisma/client.ts';

interface CreateEmployeeWithAccountInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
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
  phone?: string;
  designation?: string;
  salary?: number;
  joiningDate?: string;
  status?: EmployeeStatus;
  departmentId?: string;
  timezone?: string;
  shiftId?: string | null;
  reconcileFutureOnly?: boolean;
}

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

export async function getAllEmployees(includeInactive = false) {
  return prisma.employee.findMany({
    where: includeInactive ? undefined : { status: 'Active' },
    orderBy: { createdAt: 'desc' },
    include: {
      department: { select: { id: true, name: true } },
      shift: { select: { id: true, name: true, timeZone: true } },
      user: { select: { id: true, email: true, role: true, isActive: true } },
    },
  });
}

export async function getEmployeeById(id: string) {
  const employee = await prisma.employee.findUnique({
    where: { id },
    include: {
      department: { select: { id: true, name: true } },
      shift: { select: { id: true, name: true, timeZone: true } },
      user: { select: { id: true, email: true, role: true, isActive: true } },
    },
  });

  if (!employee) {
    throw new AppError('Employee not found.', 404);
  }

  return employee;
}

export async function createEmployee(data: CreateEmployeeWithAccountInput) {
  const email = data.email.trim().toLowerCase();

  const [existingUser, existingEmployee] = await Promise.all([
    prisma.user.findUnique({ where: { email } }),
    prisma.employee.findUnique({ where: { email } }),
  ]);

  if (existingUser || existingEmployee) {
    throw new AppError('An account or employee with this email already exists.', 409);
  }

  const department = await prisma.department.findUnique({
    where: { id: data.departmentId },
  });

  if (!department) {
    throw new AppError('Selected department does not exist.', 404);
  }

  const tz = data.timezone?.trim() || 'Asia/Kolkata';
  if (!isValidTimeZone(tz)) {
    throw new AppError('Invalid IANA timezone.', 400);
  }

  if (data.shiftId) {
    const shift = await prisma.shift.findUnique({ where: { id: data.shiftId } });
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
        role: 'User',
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
        departmentId: data.departmentId,
        timezone: tz,
        shiftId: data.shiftId || null,
        userId: newUser.id,
      },
      include: {
        department: { select: { id: true, name: true } },
        shift: { select: { id: true, name: true, timeZone: true } },
        user: { select: { id: true, email: true, role: true, isActive: true } },
      },
    });
  });
}

export async function updateEmployee(id: string, data: UpdateEmployeeInput) {
  const employee = await prisma.employee.findUnique({ where: { id } });

  if (!employee) {
    throw new AppError('Employee not found.', 404);
  }

  if (data.departmentId) {
    const department = await prisma.department.findUnique({
      where: { id: data.departmentId },
    });
    if (!department) {
      throw new AppError('Selected department does not exist.', 404);
    }
  }

  const normalizedTimezone =
    data.timezone === undefined ? undefined : data.timezone.trim();

  if (normalizedTimezone !== undefined && !isValidTimeZone(normalizedTimezone)) {
    throw new AppError('Invalid IANA timezone.', 400);
  }

  if (data.shiftId) {
    const shift = await prisma.shift.findUnique({ where: { id: data.shiftId } });
    if (!shift) {
      throw new AppError('Selected shift does not exist.', 404);
    }
  }

  const normalizedEmail = data.email?.trim().toLowerCase();

  if (normalizedEmail && normalizedEmail !== employee.email) {
    const [existingEmployee, existingUser] = await Promise.all([
      prisma.employee.findUnique({ where: { email: normalizedEmail } }),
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
      (data.firstName || data.lastName || normalizedEmail || data.status !== undefined)
    ) {
      await tx.user.update({
        where: { id: employee.userId },
        data: {
          name: `${updatedFirstName} ${updatedLastName}`,
          ...(normalizedEmail && { email: normalizedEmail }),
          ...(data.status !== undefined && { isActive: data.status === 'Active' }),
        },
      });
    }

    return tx.employee.update({
      where: { id },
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
        timezone: normalizedTimezone,
        shiftId: data.shiftId === undefined ? undefined : data.shiftId || null,
      },
      include: {
        department: { select: { id: true, name: true } },
        shift: { select: { id: true, name: true, timeZone: true } },
        user: { select: { id: true, email: true, role: true, isActive: true } },
      },
    });
  });
}

export async function deactivateEmployee(id: string) {
  const employee = await prisma.employee.findUnique({ where: { id } });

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
      where: { id },
      data: {
        status: 'Inactive',
      },
      include: {
        department: { select: { id: true, name: true } },
        shift: { select: { id: true, name: true, timeZone: true } },
        user: { select: { id: true, email: true, role: true, isActive: true } },
      },
    });
  });
}