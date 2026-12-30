import express from "express";
import {
  getEmployees,
  getEmployee,
  addEmployee,
  editEmployee,
  removeEmployee,
} from "../controllers/employee.controller.ts";
import { authorizeRoles } from "../middlewares/role.middleware.ts";

const router = express.Router();

router.get("/", authorizeRoles("Admin"), getEmployees);
router.get("/:id", authorizeRoles("Admin"), getEmployee);
router.post("/", authorizeRoles("Admin"), addEmployee);
router.put("/:id", authorizeRoles("Admin"), editEmployee);
router.patch("/:id", authorizeRoles("Admin"), editEmployee);
router.delete("/:id", authorizeRoles("Admin"), removeEmployee);

export default router;