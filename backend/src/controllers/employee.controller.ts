import { Request, Response } from 'express';
import { AppError } from '../utils/AppError.ts';
import { EmployeeStatus } from '../generated/prisma/client.ts';
import {
  getAllEmployees,
  getEmployeeById,
  createEmployee,
  updateEmployee,
  deactivateEmployee,
} from '../services/employee.service.ts';

const VALID_STATUSES = new Set<string>(Object.values(EmployeeStatus));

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

export async function getEmployees(req: Request, res: Response): Promise<void> {
  const includeInactive = req.query.includeInactive === 'true';
  const employees = await getAllEmployees(includeInactive);
  res.status(200).json({ employees });
}

export async function getEmployee(
  req: Request<{ id: string }>,
  res: Response
): Promise<void> {
  const employee = await getEmployeeById(req.params.id);
  res.status(200).json({ employee });
}

export async function addEmployee(req: Request, res: Response): Promise<void> {
  const {
    firstName,
    lastName,
    email,
    password,
    phone,
    designation,
    salary,
    joiningDate,
    departmentId,
    timezone,
    shiftId,
  } = req.body;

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

  const employee = await createEmployee({
    firstName,
    lastName,
    email,
    password,
    phone,
    designation,
    salary,
    joiningDate,
    departmentId,
    timezone: typeof timezone === 'string' ? timezone.trim() : undefined,
    shiftId,
  });

  res.status(201).json({ employee });
}

export async function editEmployee(
  req: Request<{ id: string }>,
  res: Response
): Promise<void> {
  const {
    firstName,
    lastName,
    email,
    phone,
    designation,
    salary,
    joiningDate,
    status,
    departmentId,
    timezone,
    shiftId,
  } = req.body;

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

  const employee = await updateEmployee(req.params.id, {
    firstName,
    lastName,
    email,
    phone,
    designation,
    salary,
    joiningDate,
    status,
    departmentId,
    timezone: typeof timezone === 'string' ? timezone.trim() : undefined,
    shiftId,
  });

  res.status(200).json({ employee });
}

export async function removeEmployee(
  req: Request<{ id: string }>,
  res: Response
): Promise<void> {
  const employee = await deactivateEmployee(req.params.id);
  res.status(200).json({
    message: 'Employee deactivated and login access revoked. Historical records retained.',
    employee,
  });
}