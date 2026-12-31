import { prisma } from '../lib/prisma.ts';
import { AppError } from '../utils/AppError.ts';

interface DepartmentInput {
  name: string;
  description?: string;
  branchId?: string | null;
}

const DEPARTMENT_INCLUDE = {
  branch: { select: { id: true, name: true, city: true } },
  _count: {
    select: {
      employees: { where: { status: 'Active' } },
    },
  },
} as const;

async function assertBranchInOrg(organizationId: string, branchId: string) {
  const branch = await prisma.branch.findFirst({
    where: { id: branchId, organizationId },
    select: { id: true },
  });
  if (!branch) {
    throw new AppError('Selected branch does not exist in this organization.', 404);
  }
}

function getPrismaErrorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const err = error as { code?: unknown; cause?: { code?: unknown } };
  if (typeof err.code === 'string') return err.code;
  if (typeof err.cause?.code === 'string') return err.cause.code;
  return undefined;
}

export async function getAllDepartments(organizationId: string) {
  return prisma.department.findMany({
    where: { organizationId },
    orderBy: { createdAt: 'desc' },
    include: DEPARTMENT_INCLUDE,
  });
}

export async function createDepartment(organizationId: string, data: DepartmentInput) {
  const trimmedName = data.name.trim();

  const existing = await prisma.department.findFirst({
    where: {
      organizationId,
      name: trimmedName,
    },
  });

  if (existing) {
    throw new AppError('Department with this name already exists.', 409);
  }

  if (data.branchId) {
    await assertBranchInOrg(organizationId, data.branchId);
  }

  return prisma.department.create({
    data: {
      organizationId,
      name: trimmedName,
      description: data.description?.trim(),
      branchId: data.branchId ?? null,
    },
    include: DEPARTMENT_INCLUDE,
  });
}

export async function updateDepartment(
  organizationId: string,
  id: string,
  data: DepartmentInput
) {
  const department = await prisma.department.findFirst({
    where: { id, organizationId },
  });

  if (!department) {
    throw new AppError('Department not found.', 404);
  }

  const trimmedName = data.name.trim();

  const duplicate = await prisma.department.findFirst({
    where: {
      organizationId,
      name: trimmedName,
      NOT: { id },
    },
  });

  if (duplicate) {
    throw new AppError('Department with this name already exists.', 409);
  }

  if (data.branchId) {
    await assertBranchInOrg(organizationId, data.branchId);
  }

  return prisma.department.update({
    where: { id: department.id },
    data: {
      name: trimmedName,
      description: data.description?.trim(),
      ...(data.branchId !== undefined && { branchId: data.branchId }),
    },
    include: DEPARTMENT_INCLUDE,
  });
}

export async function deleteDepartment(organizationId: string, id: string) {
  const department = await prisma.department.findFirst({
    where: { id, organizationId },
  });

  if (!department) {
    throw new AppError('Department not found.', 404);
  }

  if (department.name.toLowerCase() === 'general') {
    throw new AppError('Default General department cannot be deleted.', 400);
  }

  const assignedEmployeeCount = await prisma.employee.count({
    where: {
      departmentId: id,
      organizationId,
    },
  });

  if (assignedEmployeeCount > 0) {
    throw new AppError(
      'Cannot delete a department that has assigned employees (active or inactive). Reassign them first.',
      409
    );
  }

  try {
    return await prisma.department.delete({
      where: { id: department.id },
    });
  } catch (error) {
    const code = getPrismaErrorCode(error);
    if (code === 'P2003' || code === 'P2014') {
      throw new AppError(
        'Cannot delete this department because historical records still reference it.',
        409
      );
    }
    throw error;
  }
}