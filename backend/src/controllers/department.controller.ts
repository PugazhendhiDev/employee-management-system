import type { Request, Response } from 'express';
import { AppError } from '../utils/AppError.ts';
import { getOrgScope } from '../utils/tenantScope.ts';
import {
  getAllDepartments,
  createDepartment,
  updateDepartment,
  deleteDepartment,
} from '../services/department.service.ts';

function readParamId(rawId: string | string[] | undefined): string {
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  if (!id || !id.trim()) {
    throw new AppError('Department id is required.', 400);
  }
  return id.trim();
}

function normalizeBranchId(raw: unknown): string | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null || raw === '') return null;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    return trimmed ? trimmed : null;
  }
  throw new AppError('Invalid branchId.', 400);
}

export async function getDepartments(req: Request, res: Response): Promise<void> {
  const { organizationId } = getOrgScope(req.user!);
  const departments = await getAllDepartments(organizationId);
  res.status(200).json({ departments });
}

export async function addDepartment(req: Request, res: Response): Promise<void> {
  const { organizationId } = getOrgScope(req.user!);
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const description =
    typeof req.body?.description === 'string' ? req.body.description : undefined;
  const branchId = normalizeBranchId(req.body?.branchId);

  if (!name) {
    throw new AppError('Department name is required.', 400);
  }

  const department = await createDepartment(organizationId, {
    name,
    description,
    branchId: branchId ?? null,
  });
  res.status(201).json({ department });
}

export async function editDepartment(
  req: Request<{ id: string }>,
  res: Response
): Promise<void> {
  const { organizationId } = getOrgScope(req.user!);
  const id = readParamId(req.params.id);
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const description =
    typeof req.body?.description === 'string' ? req.body.description : undefined;
  const branchId = normalizeBranchId(req.body?.branchId);

  if (!name) {
    throw new AppError('Department name is required.', 400);
  }

  const department = await updateDepartment(organizationId, id, {
    name,
    description,
    branchId,
  });
  res.status(200).json({ department });
}

export async function removeDepartment(
  req: Request<{ id: string }>,
  res: Response
): Promise<void> {
  const { organizationId } = getOrgScope(req.user!);
  const id = readParamId(req.params.id);
  await deleteDepartment(organizationId, id);
  res.status(200).json({ message: 'Department deleted successfully.' });
}