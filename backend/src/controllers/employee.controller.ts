import { Request, Response } from 'express';
import { AppError } from '../utils/AppError.ts';
import {
  getAllEmployees,
  getEmployeeById,
  createEmployee,
  updateEmployee,
  deactivateEmployee,
} from '../services/employee.service.ts';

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
  const { firstName, lastName, email, password, designation, departmentId } = req.body;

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

  const employee = await createEmployee(req.body);
  res.status(201).json({ employee });
}

export async function editEmployee(
  req: Request<{ id: string }>,
  res: Response
): Promise<void> {
  const employee = await updateEmployee(req.params.id, req.body);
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
