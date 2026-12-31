import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { prisma } from '../src/lib/prisma.ts';
import { Role } from '../src/generated/prisma/client.ts';

const DEFAULT_SHIFTS = [
  { name: 'India Standard', timeZone: 'Asia/Kolkata', startMinutes: 570, graceMinutes: 15, endMinutes: 1080, halfDayHours: 4.0 },
  { name: 'US Eastern', timeZone: 'America/New_York', startMinutes: 570, graceMinutes: 15, endMinutes: 1080, halfDayHours: 4.0 },
  { name: 'US Central', timeZone: 'America/Chicago', startMinutes: 570, graceMinutes: 15, endMinutes: 1080, halfDayHours: 4.0 },
  { name: 'US Pacific', timeZone: 'America/Los_Angeles', startMinutes: 570, graceMinutes: 15, endMinutes: 1080, halfDayHours: 4.0 },
  { name: 'UK Standard', timeZone: 'Europe/London', startMinutes: 570, graceMinutes: 15, endMinutes: 1080, halfDayHours: 4.0 },
  { name: 'Singapore Standard', timeZone: 'Asia/Singapore', startMinutes: 570, graceMinutes: 15, endMinutes: 1080, halfDayHours: 4.0 },
  { name: 'UTC Remote', timeZone: 'UTC', startMinutes: 570, graceMinutes: 15, endMinutes: 1080, halfDayHours: 4.0 },
];

async function seedShiftsForOrg(organizationId: string) {
  for (const shift of DEFAULT_SHIFTS) {
    await prisma.shift.upsert({
      where: {
        organizationId_name: {
          organizationId,
          name: shift.name,
        },
      },
      update: {
        timeZone: shift.timeZone,
        startMinutes: shift.startMinutes,
        graceMinutes: shift.graceMinutes,
        endMinutes: shift.endMinutes,
        halfDayHours: shift.halfDayHours,
      },
      create: {
        organizationId,
        ...shift,
      },
    });
  }
}

async function main() {
  const platformEmail =
    process.env.PLATFORM_ADMIN_EMAIL?.trim().toLowerCase() || 'superadmin@ems-platform.local';
  const platformPassword = process.env.PLATFORM_ADMIN_PASSWORD || 'SuperAdmin@123';
  const platformPasswordHash = await bcrypt.hash(platformPassword, 12);

  await prisma.user.upsert({
    where: { email: platformEmail },
    update: {
      role: Role.PlatformAdmin,
      isActive: true,
      organizationId: null,
      branchId: null,
    },
    create: {
      name: 'Platform Super Admin',
      email: platformEmail,
      passwordHash: platformPasswordHash,
      role: Role.PlatformAdmin,
      isActive: true,
      organizationId: null,
      branchId: null,
    },
  });

  const demoOrg = await prisma.organization.upsert({
    where: { slug: 'default-company' },
    update: { isActive: true },
    create: {
      name: 'Default Company',
      slug: 'default-company',
      isActive: true,
    },
  });

  const hqBranch = await prisma.branch.upsert({
    where: {
      organizationId_name: {
        organizationId: demoOrg.id,
        name: 'Headquarters',
      },
    },
    update: { isActive: true },
    create: {
      organizationId: demoOrg.id,
      name: 'Headquarters',
      city: 'Chennai',
      timezone: 'Asia/Kolkata',
      isActive: true,
    },
  });

  const orgAdminEmail =
    process.env.ORG_ADMIN_EMAIL?.trim().toLowerCase() || 'admin@company.com';
  const orgAdminPassword = process.env.ORG_ADMIN_PASSWORD || 'Admin@123';
  const orgAdminPasswordHash = await bcrypt.hash(orgAdminPassword, 10);

  await prisma.user.upsert({
    where: { email: orgAdminEmail },
    update: {
      role: Role.OrgAdmin,
      isActive: true,
      organizationId: demoOrg.id,
      branchId: null,
    },
    create: {
      name: 'Organization Admin',
      email: orgAdminEmail,
      passwordHash: orgAdminPasswordHash,
      role: Role.OrgAdmin,
      isActive: true,
      organizationId: demoOrg.id,
      branchId: null,
    },
  });

  await seedShiftsForOrg(demoOrg.id);

  await prisma.department.upsert({
    where: {
      organizationId_name: {
        organizationId: demoOrg.id,
        name: 'General',
      },
    },
    update: {},
    create: {
      organizationId: demoOrg.id,
      name: 'General',
      description: 'Default department',
    },
  });

  console.log(`PlatformAdmin ready: ${platformEmail}`);
  console.log(`Demo Org: ${demoOrg.name} (${demoOrg.slug}) | Branch: ${hqBranch.name}`);
  console.log(`OrgAdmin ready: ${orgAdminEmail}`);
  console.log(`Default shifts seeded for ${demoOrg.slug}`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());