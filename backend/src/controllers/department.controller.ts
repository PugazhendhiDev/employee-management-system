import { Request, Response } from 'express';
import { AppError } from '../utils/AppError.ts';
import {
  getAllDepartments,
  createDepartment,
  updateDepartment,
  deleteDepartment,
} from '../services/department.service.ts';

export async function getDepartments(req: Request, res: Response): Promise<void> {
  const departments = await getAllDepartments();
  res.status(200).json({ departments });
}

export async function addDepartment(req: Request, res: Response): Promise<void> {
  const { name, description } = req.body;

  if (!name || !name.trim()) {
    throw new AppError('Department name is required.', 400);
  }

  const department = await createDepartment({ name, description });
  res.status(201).json({ department });
}

export async function editDepartment(
  req: Request<{ id: string }>,
  res: Response
): Promise<void> {
  const { id } = req.params;
  const { name, description } = req.body;

  if (!name || !name.trim()) {
    throw new AppError('Department name is required.', 400);
  }

  const department = await updateDepartment(id, { name, description });
  res.status(200).json({ department });
}

export async function removeDepartment(
  req: Request<{ id: string }>,
  res: Response
): Promise<void> {
  const { id } = req.params;
  await deleteDepartment(id);
  res.status(200).json({ message: 'Department deleted successfully.' });
}
