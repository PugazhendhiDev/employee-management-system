import express from "express";
import {
  getDepartments,
  addDepartment,
  editDepartment,
  removeDepartment,
} from "../controllers/department.controller.ts";
import { authorizeRoles } from "../middlewares/role.middleware.ts";

const router = express.Router();

router.get("/", getDepartments);
router.post("/", authorizeRoles("Admin"), addDepartment);
router.put("/:id", authorizeRoles("Admin"), editDepartment);
router.delete("/:id", authorizeRoles("Admin"), removeDepartment);

export default router;
