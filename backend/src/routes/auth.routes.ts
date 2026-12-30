import express from "express";
import { signin, logout, verify } from "../controllers/auth.controller.ts";
import { verifyToken } from "../middlewares/auth.middleware.ts";
import { validateLoginPayload, loginLimiter } from "../middlewares/rateLimit.ts";

const router = express.Router();

router.post("/signin", validateLoginPayload, loginLimiter, signin);
router.post("/logout", verifyToken, logout);
router.get("/verify", verifyToken, verify);

export default router;