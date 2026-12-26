import { prisma } from '../lib/prisma.ts';
import { AppError } from '../utils/AppError.ts';

interface DepartmentInput {
  name: string;
  description?: string;
}

export async function getAllDepartments() {
  return prisma.department.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      _count: {
        select: {
          employees: { where: { status: 'Active' } },
        },
      },
    },
  });
}

export async function createDepartment(data: DepartmentInput) {
  const existing = await prisma.department.findUnique({
    where: { name: data.name.trim() },
  });

  if (existing) {
    throw new AppError('Department with this name already exists.', 409);
  }

  return prisma.department.create({
    data: {
      name: data.name.trim(),
      description: data.description?.trim(),
    },
  });
}

export async function updateDepartment(id: string, data: DepartmentInput) {
  const department = await prisma.department.findUnique({ where: { id } });

  if (!department) {
    throw new AppError('Department not found.', 404);
  }

  return prisma.department.update({
    where: { id },
    data: {
      name: data.name.trim(),
      description: data.description?.trim(),
    },
  });
}

export async function deleteDepartment(id: string) {
  const department = await prisma.department.findUnique({
    where: { id },
  });

  if (!department) {
    throw new AppError('Department not found.', 404);
  }

  const activeEmployeeCount = await prisma.employee.count({
    where: { departmentId: id, status: 'Active' },
  });

  if (activeEmployeeCount > 0) {
    throw new AppError('Cannot delete a department that still has active employees.', 400);
  }

  return prisma.department.delete({
    where: { id },
  });
}
