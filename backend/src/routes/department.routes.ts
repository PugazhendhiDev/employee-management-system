import express from "express";
import {
  getDepartments,
  addDepartment,
  editDepartment,
  removeDepartment,
} from "../controllers/department.controller.ts";
import { requireOrgScope, requireRoles } from "../middlewares/rbac.middleware.ts";
import { Role } from "../generated/prisma/client.ts";

const router = express.Router();

router.use(requireOrgScope);

router.get("/", requireRoles(Role.OrgAdmin, Role.BranchAdmin), getDepartments);
router.post("/", requireRoles(Role.OrgAdmin), addDepartment);
router.put("/:id", requireRoles(Role.OrgAdmin), editDepartment);
router.patch("/:id", requireRoles(Role.OrgAdmin), editDepartment);
router.delete("/:id", requireRoles(Role.OrgAdmin), removeDepartment);

export default router;