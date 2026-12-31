import { Router, Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma.ts';
import { Prisma, Role } from '../generated/prisma/client.ts';
import { verifyToken } from '../middlewares/auth.middleware.ts';
import { requireRoles } from '../middlewares/rbac.middleware.ts';
import { AppError } from '../utils/AppError.ts';

const router = Router();

router.use(verifyToken, requireRoles(Role.PlatformAdmin));

const DEFAULT_SHIFTS = [
  { name: 'India Standard', timeZone: 'Asia/Kolkata', startMinutes: 570, graceMinutes: 15, endMinutes: 1080, halfDayHours: 4.0 },
  { name: 'UTC Remote', timeZone: 'UTC', startMinutes: 570, graceMinutes: 15, endMinutes: 1080, halfDayHours: 4.0 },
];

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function readParam(val: string | string[] | undefined): string {
  return Array.isArray(val) ? val[0] ?? '' : val ?? '';
}

async function syncOrganizationUsersAccess(
  tx: Prisma.TransactionClient,
  organizationId: string,
  isActive: boolean
): Promise<void> {
  await tx.user.updateMany({
    where: {
      organizationId,
      role: { not: Role.PlatformAdmin },
    },
    data: { isActive },
  });
}

async function syncBranchUsersAccess(
  tx: Prisma.TransactionClient,
  organizationId: string,
  branchId: string,
  isActive: boolean
): Promise<void> {
  await tx.user.updateMany({
    where: {
      organizationId,
      branchId,
      role: { in: [Role.BranchAdmin, Role.User] },
    },
    data: { isActive },
  });
}

router.get('/organizations', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const organizations = await prisma.organization.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: {
            branches: true,
            users: true,
            employees: true,
          },
        },
        branches: {
          select: { id: true, name: true, city: true, timezone: true, isActive: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    res.json({ organizations });
  } catch (err) {
    next(err);
  }
});

router.post('/organizations', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const {
      name,
      slug,
      branchName = 'Headquarters',
      city,
      timezone = 'Asia/Kolkata',
      adminName,
      adminEmail,
      adminPassword,
    } = req.body ?? {};

    if (!name || !adminName || !adminEmail || !adminPassword) {
      throw new AppError(
        'name, adminName, adminEmail, and adminPassword are required.',
        400
      );
    }

    const normalizedSlug = slugify(slug || name);
    const normalizedEmail = String(adminEmail).trim().toLowerCase();

    const existingEmail = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });
    if (existingEmail) {
      throw new AppError('Admin email is already in use.', 409);
    }

    const existingSlug = await prisma.organization.findUnique({
      where: { slug: normalizedSlug },
      select: { id: true },
    });
    if (existingSlug) {
      throw new AppError('Organization slug is already in use.', 409);
    }

    const passwordHash = await bcrypt.hash(String(adminPassword), 10);

    const result = await prisma.$transaction(async (tx) => {
      const organization = await tx.organization.create({
        data: {
          name: String(name).trim(),
          slug: normalizedSlug,
          isActive: true,
        },
      });

      const branch = await tx.branch.create({
        data: {
          organizationId: organization.id,
          name: String(branchName).trim() || 'Headquarters',
          city: city ? String(city).trim() : null,
          timezone: String(timezone),
          isActive: true,
        },
      });

      await tx.department.create({
        data: {
          organizationId: organization.id,
          name: 'General',
          description: 'Default department',
        },
      });

      await tx.shift.createMany({
        data: DEFAULT_SHIFTS.map((s) => ({
          organizationId: organization.id,
          ...s,
        })),
      });

      const orgAdmin = await tx.user.create({
        data: {
          name: String(adminName).trim(),
          email: normalizedEmail,
          passwordHash,
          role: Role.OrgAdmin,
          isActive: true,
          organizationId: organization.id,
          branchId: null,
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          organizationId: true,
        },
      });

      return { organization, branch, orgAdmin };
    });

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

router.patch('/organizations/:id/status', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = readParam(req.params.id);
    const body = req.body ?? {};

    const isActive =
      typeof body.isActive === 'boolean'
        ? body.isActive
        : typeof body.status === 'string'
          ? body.status.toLowerCase() === 'active'
          : undefined;

    if (!id) {
      throw new AppError('Organization id is required.', 400);
    }

    if (typeof isActive !== 'boolean') {
      throw new AppError('isActive must be a boolean.', 400);
    }

    const existing = await prisma.organization.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      throw new AppError('Organization not found.', 404);
    }

    const organization = await prisma.$transaction(async (tx) => {
      const updated = await tx.organization.update({
        where: { id },
        data: { isActive },
        select: {
          id: true,
          name: true,
          slug: true,
          isActive: true,
        },
      });

      await syncOrganizationUsersAccess(tx, id, isActive);

      return updated;
    });

    res.json({ organization });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/organizations/:id/branches',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const organizationId = readParam(req.params.id);
      const body = req.body ?? {};

      const name = String(body.name ?? '').trim();
      const cityRaw = body.city ?? body.address;
      const city = cityRaw ? String(cityRaw).trim() : null;
      const timezone = String(body.timezone ?? body.timeZone ?? 'Asia/Kolkata').trim();

      const adminName = String(body.adminName ?? body.branchAdminName ?? '').trim();
      const adminEmail = String(body.adminEmail ?? body.branchAdminEmail ?? '')
        .trim()
        .toLowerCase();
      const adminPassword = String(body.adminPassword ?? body.branchAdminPassword ?? '');

      if (!organizationId) {
        throw new AppError('Organization id is required.', 400);
      }

      if (!name) {
        throw new AppError('Branch name is required.', 400);
      }

      const org = await prisma.organization.findUnique({
        where: { id: organizationId },
        select: { id: true },
      });
      if (!org) {
        throw new AppError('Organization not found.', 404);
      }

      const hasAdminInput = Boolean(adminName || adminEmail || adminPassword);
      let passwordHash: string | undefined;

      if (hasAdminInput) {
        if (!adminName || !adminEmail || !adminPassword) {
          throw new AppError(
            'Branch admin name, email, and password are all required when assigning an admin.',
            400
          );
        }

        const existingUser = await prisma.user.findUnique({
          where: { email: adminEmail },
          select: { id: true },
        });
        if (existingUser) {
          throw new AppError('Branch admin email is already in use.', 409);
        }

        passwordHash = await bcrypt.hash(adminPassword, 10);
      }

      const result = await prisma.$transaction(async (tx) => {
        const branch = await tx.branch.create({
          data: {
            organizationId,
            name,
            city,
            timezone: timezone || 'Asia/Kolkata',
            isActive: true,
          },
        });

        let branchAdmin = null;
        if (hasAdminInput && passwordHash) {
          branchAdmin = await tx.user.create({
            data: {
              name: adminName,
              email: adminEmail,
              passwordHash,
              role: Role.BranchAdmin,
              isActive: true,
              organizationId,
              branchId: branch.id,
            },
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
              organizationId: true,
              branchId: true,
            },
          });
        }

        return { branch, branchAdmin };
      });

      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/organizations/:orgId/branches/:branchId/status',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const organizationId = readParam(req.params.orgId);
      const branchId = readParam(req.params.branchId);
      const body = req.body ?? {};

      const isActive =
        typeof body.isActive === 'boolean'
          ? body.isActive
          : typeof body.status === 'string'
            ? body.status.toLowerCase() === 'active'
            : undefined;

      if (!organizationId || !branchId) {
        throw new AppError('Organization id and branch id are required.', 400);
      }

      if (typeof isActive !== 'boolean') {
        throw new AppError('isActive must be a boolean.', 400);
      }

      const existing = await prisma.branch.findFirst({
        where: { id: branchId, organizationId },
        select: { id: true },
      });
      if (!existing) {
        throw new AppError('Branch not found.', 404);
      }

      const branch = await prisma.$transaction(async (tx) => {
        const updated = await tx.branch.update({
          where: { id: branchId },
          data: { isActive },
          select: {
            id: true,
            name: true,
            city: true,
            timezone: true,
            isActive: true,
            organizationId: true,
          },
        });

        await syncBranchUsersAccess(tx, organizationId, branchId, isActive);

        return updated;
      });

      res.json({ branch });
    } catch (err) {
      next(err);
    }
  }
);

export default router;