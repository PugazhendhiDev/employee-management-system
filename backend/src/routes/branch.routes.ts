import express, { type Request } from "express";
import { prisma } from "../lib/prisma.ts";
import { AppError } from "../utils/AppError.ts";
import { requireOrgScope, requireRoles } from "../middlewares/rbac.middleware.ts";
import { Role } from "../generated/prisma/client.ts";

const router = express.Router();

router.use(requireOrgScope);

function readParam(val: string | string[] | undefined): string {
  return Array.isArray(val) ? val[0] ?? "" : val ?? "";
}

router.get(
  "/",
  requireRoles(Role.OrgAdmin, Role.BranchAdmin),
  async (req, res) => {
    const user = req.user!;
    const where =
      user.role === Role.BranchAdmin
        ? { id: user.branchId ?? "", organizationId: user.organizationId! }
        : { organizationId: user.organizationId! };

    const branches = await prisma.branch.findMany({
      where,
      orderBy: { createdAt: "asc" },
      include: {
        _count: {
          select: { employees: true, users: true },
        },
      },
    });

    res.status(200).json({ branches });
  }
);

router.post(
  "/",
  requireRoles(Role.OrgAdmin),
  async (req, res) => {
    const user = req.user!;
    const body = req.body ?? {};
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const cityRaw = body.city ?? body.address;
    const city = typeof cityRaw === "string" && cityRaw.trim() ? cityRaw.trim() : null;
    const tzRaw = body.timezone ?? body.timeZone;
    const timezone =
      typeof tzRaw === "string" && tzRaw.trim() ? tzRaw.trim() : "Asia/Kolkata";

    if (!name) {
      throw new AppError("Branch name is required.", 400);
    }

    const branch = await prisma.branch.create({
      data: {
        name,
        city,
        timezone,
        isActive: true,
        organizationId: user.organizationId!,
      },
    });

    res.status(201).json({ branch });
  }
);

router.patch(
  "/:id/status",
  requireRoles(Role.OrgAdmin),
  async (req: Request<{ id: string }>, res) => {
    const user = req.user!;
    const branchId = readParam(req.params.id);
    const body = req.body ?? {};

    const isActive =
      typeof body.isActive === "boolean"
        ? body.isActive
        : typeof body.status === "string"
          ? body.status.toLowerCase() === "active"
          : undefined;

    if (!branchId) {
      throw new AppError("Invalid branch ID.", 400);
    }

    if (typeof isActive !== "boolean") {
      throw new AppError("isActive must be a boolean.", 400);
    }

    const existing = await prisma.branch.findFirst({
      where: { id: branchId, organizationId: user.organizationId! },
      select: { id: true },
    });

    if (!existing) {
      throw new AppError("Branch not found.", 404);
    }

    const branch = await prisma.branch.update({
      where: { id: existing.id },
      data: { isActive },
    });

    res.status(200).json({ branch });
  }
);

router.patch(
  "/:id",
  requireRoles(Role.OrgAdmin),
  async (req: Request<{ id: string }>, res) => {
    const user = req.user!;
    const branchId = readParam(req.params.id);
    const body = req.body ?? {};

    if (!branchId) {
      throw new AppError("Invalid branch ID.", 400);
    }

    const existing = await prisma.branch.findFirst({
      where: { id: branchId, organizationId: user.organizationId! },
    });

    if (!existing) {
      throw new AppError("Branch not found.", 404);
    }

    const cityRaw = body.city ?? body.address;
    const tzRaw = body.timezone ?? body.timeZone;

    const branch = await prisma.branch.update({
      where: { id: existing.id },
      data: {
        ...(typeof body.name === "string" && body.name.trim()
          ? { name: body.name.trim() }
          : {}),
        ...(cityRaw !== undefined
          ? { city: typeof cityRaw === "string" && cityRaw.trim() ? cityRaw.trim() : null }
          : {}),
        ...(typeof tzRaw === "string" && tzRaw.trim()
          ? { timezone: tzRaw.trim() }
          : {}),
        ...(typeof body.isActive === "boolean" ? { isActive: body.isActive } : {}),
      },
    });

    res.status(200).json({ branch });
  }
);

export default router;