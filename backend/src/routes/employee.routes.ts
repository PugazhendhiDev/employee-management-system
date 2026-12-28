import express from "express";
import {
  getEmployees,
  getEmployee,
  addEmployee,
  editEmployee,
  removeEmployee,
} from "../controllers/employee.controller.ts";
import { verifyToken } from "../middlewares/auth.middleware.ts";
import { authorizeRoles } from "../middlewares/role.middleware.ts";

const router = express.Router();

router.get("/", verifyToken, authorizeRoles("Admin"), getEmployees);
router.get("/:id", verifyToken, authorizeRoles("Admin"), getEmployee);
router.post("/", verifyToken, authorizeRoles("Admin"), addEmployee);
router.put("/:id", verifyToken, authorizeRoles("Admin"), editEmployee);
router.patch("/:id", verifyToken, authorizeRoles("Admin"), editEmployee);
router.delete("/:id", verifyToken, authorizeRoles("Admin"), removeEmployee);

export default router;