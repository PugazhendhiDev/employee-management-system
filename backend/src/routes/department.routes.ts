import express from "express";
import {
  getDepartments,
  addDepartment,
  editDepartment,
  removeDepartment,
} from "../controllers/department.controller.ts";
import { verifyToken } from "../middlewares/auth.middleware.ts";
import { authorizeRoles } from "../middlewares/role.middleware.ts";

const router = express.Router();

router.get("/", verifyToken, getDepartments);
router.post("/", verifyToken, authorizeRoles("Admin"), addDepartment);
router.put("/:id", verifyToken, authorizeRoles("Admin"), editDepartment);
router.delete("/:id", verifyToken, authorizeRoles("Admin"), removeDepartment);

export default router;
