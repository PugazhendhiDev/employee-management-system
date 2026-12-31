import express from "express";
import {
  getEmployees,
  getEmployee,
  addEmployee,
  editEmployee,
  removeEmployee,
} from "../controllers/employee.controller.ts";
import { requireOrgScope, requireRoles } from "../middlewares/rbac.middleware.ts";
import { Role } from "../generated/prisma/client.ts";

const router = express.Router();

const EMPLOYEE_ADMIN_ROLES = [Role.OrgAdmin, Role.BranchAdmin] as const;

router.use(requireOrgScope);

router.get("/", requireRoles(...EMPLOYEE_ADMIN_ROLES), getEmployees);
router.get("/:id", requireRoles(...EMPLOYEE_ADMIN_ROLES), getEmployee);
router.post("/", requireRoles(...EMPLOYEE_ADMIN_ROLES), addEmployee);
router.put("/:id", requireRoles(...EMPLOYEE_ADMIN_ROLES), editEmployee);
router.patch("/:id", requireRoles(...EMPLOYEE_ADMIN_ROLES), editEmployee);
router.delete("/:id", requireRoles(...EMPLOYEE_ADMIN_ROLES), removeEmployee);

export default router;