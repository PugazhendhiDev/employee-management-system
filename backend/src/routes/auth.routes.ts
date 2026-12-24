import express from "express"
import { signin, signup, logout } from "../controllers/auth.controller.ts";
import { verifyToken } from "../middlewares/auth.middleware.ts";

const router = express.Router()

router.post("/signup", signup);
router.post("/signin", signin);
router.post("/logout", verifyToken, logout);

export default router;