import type { Request, Response } from 'express';
import { AppError } from '../utils/AppError.ts';
import { EmployeeStatus, Role } from '../generated/prisma/client.ts';
import { getBranchScope } from '../utils/tenantScope.ts';
import {
  getAllEmployees,
  getEmployeeById,
  createEmployee,
  updateEmployee,
  deactivateEmployee,
} from '../services/employee.service.ts';

const VALID_STATUSES = new Set<string>(Object.values(EmployeeStatus));
const ASSIGNABLE_ROLES = new Set<Role>([
  Role.User,
  Role.BranchAdmin,
  Role.OrgAdmin,
]);

function isValidTimeZone(tz: string): boolean {
  const trimmed = tz.trim();
  if (!trimmed) return false;
  try {
    Intl.DateTimeFormat('en-US', { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

function parseAssignableRole(rawRole: unknown): Role | undefined {
  if (rawRole === undefined) return undefined;
  if (typeof rawRole !== 'string' || !ASSIGNABLE_ROLES.has(rawRole as Role)) {
    throw new AppError('Invalid role. Allowed roles: User, BranchAdmin, OrgAdmin.', 400);
  }
  return rawRole as Role;
}

export async function getEmployees(req: Request, res: Response): Promise<void> {
  const requestedBranchId =
    typeof req.query.branchId === 'string' ? req.query.branchId : undefined;
  const scope = getBranchScope(req.user!, requestedBranchId);
  const includeInactive = req.query.includeInactive === 'true';
  const employees = await getAllEmployees(scope, includeInactive);
  res.status(200).json({ employees });
}

export async function getEmployee(
  req: Request<{ id: string }>,
  res: Response
): Promise<void> {
  const scope = getBranchScope(req.user!);
  const employee = await getEmployeeById(scope, req.params.id);
  res.status(200).json({ employee });
}

export async function addEmployee(req: Request, res: Response): Promise<void> {
  const {
    firstName,
    lastName,
    email,
    password,
    role: rawRole,
    phone,
    designation,
    salary,
    joiningDate,
    departmentId,
    branchId,
    timezone,
    shiftId,
  } = req.body;

  const requesterRole = req.user?.role;
  const parsedRole = parseAssignableRole(rawRole);

  if (
    requesterRole !== Role.OrgAdmin &&
    parsedRole !== undefined &&
    parsedRole !== Role.User
  ) {
    throw new AppError('Only an OrgAdmin can assign admin roles.', 403);
  }

  const roleToAssign: Role =
    requesterRole === Role.OrgAdmin ? (parsedRole ?? Role.User) : Role.User;

  const normalizedBranchId =
    requesterRole === Role.OrgAdmin && typeof branchId === 'string' && branchId.trim()
      ? branchId.trim()
      : undefined;

  if (
    roleToAssign === Role.BranchAdmin &&
    !normalizedBranchId &&
    requesterRole !== Role.BranchAdmin
  ) {
    throw new AppError('Branch is required when assigning BranchAdmin role.', 400);
  }

  const scope = getBranchScope(req.user!, normalizedBranchId);

  if (
    !firstName?.trim() ||
    !lastName?.trim() ||
    !email?.trim() ||
    !password ||
    !designation?.trim() ||
    !departmentId
  ) {
    throw new AppError(
      'First name, last name, email, password, designation, and department are required.',
      400
    );
  }

  if (password.length < 6) {
    throw new AppError('Password must be at least 6 characters long.', 400);
  }

  if (timezone !== undefined && (typeof timezone !== 'string' || !isValidTimeZone(timezone))) {
    throw new AppError('Invalid IANA timezone.', 400);
  }

  const employee = await createEmployee(scope, {
    firstName,
    lastName,
    email,
    password,
    role: roleToAssign,
    phone,
    designation,
    salary,
    joiningDate,
    departmentId,
    timezone: typeof timezone === 'string' ? timezone.trim() : undefined,
    shiftId,
  });

  res.status(201).json({
    message: 'Employee created successfully.',
    employee,
  });
}

export async function editEmployee(
  req: Request<{ id: string }>,
  res: Response
): Promise<void> {
  const scope = getBranchScope(req.user!);
  const requesterRole = req.user?.role;

  const {
    firstName,
    lastName,
    email,
    role: rawRole,
    phone,
    designation,
    salary,
    joiningDate,
    status,
    departmentId,
    branchId,
    timezone,
    shiftId,
  } = req.body;

  const parsedRole = parseAssignableRole(rawRole);

  if (parsedRole !== undefined && requesterRole !== Role.OrgAdmin) {
    throw new AppError('Only an OrgAdmin can change account roles.', 403);
  }

  const normalizedBranchId =
    branchId === null
      ? null
      : typeof branchId === 'string' && branchId.trim()
        ? branchId.trim()
        : undefined;

  if (status !== undefined && !VALID_STATUSES.has(status)) {
    throw new AppError('Invalid employee status.', 400);
  }

  if (timezone !== undefined) {
    if (typeof timezone !== 'string' || !isValidTimeZone(timezone)) {
      throw new AppError('Invalid IANA timezone.', 400);
    }
  }

  if (shiftId !== undefined && shiftId !== null && typeof shiftId !== 'string') {
    throw new AppError('Invalid shift ID.', 400);
  }

  const existing = await getEmployeeById(scope, req.params.id);

  const effectiveBranchId =
    normalizedBranchId !== undefined ? normalizedBranchId : existing.branchId;

  if (parsedRole === Role.BranchAdmin && !effectiveBranchId) {
    throw new AppError('Branch is required when assigning BranchAdmin role.', 400);
  }

  const employee = await updateEmployee(scope, req.params.id, {
    firstName,
    lastName,
    email,
    ...(requesterRole === Role.OrgAdmin && parsedRole !== undefined
      ? { role: parsedRole }
      : {}),
    phone,
    designation,
    salary,
    joiningDate,
    status,
    departmentId,
    branchId: normalizedBranchId,
    timezone: typeof timezone === 'string' ? timezone.trim() : undefined,
    shiftId,
  });

  const existingRole =
    (existing as { user?: { role?: Role }; role?: Role }).user?.role ??
    (existing as { role?: Role }).role;

  const roleChanged =
    requesterRole === Role.OrgAdmin &&
    parsedRole !== undefined &&
    parsedRole !== existingRole;
  const branchChanged =
    normalizedBranchId !== undefined && normalizedBranchId !== existing.branchId;
  const scheduleChanged =
    (shiftId !== undefined && shiftId !== existing.shiftId) ||
    (timezone !== undefined && timezone.trim() !== existing.timezone);

  const changes: string[] = [];
  if (roleChanged) changes.push('role');
  if (branchChanged) changes.push('branch');
  if (scheduleChanged) changes.push('shift & timezone');

  const message =
    changes.length > 0
      ? `Employee ${changes.join(', ')} updated.`
      : 'Employee details updated.';

  res.status(200).json({ message, employee });
}

export async function removeEmployee(
  req: Request<{ id: string }>,
  res: Response
): Promise<void> {
  const scope = getBranchScope(req.user!);
  const employee = await deactivateEmployee(scope, req.params.id);
  res.status(200).json({
    message: 'Employee deactivated and login access revoked. Historical records retained.',
    employee,
  });
}