import bcrypt from 'bcryptjs';
import { prisma } from '../src/lib/prisma.ts';

async function seedShifts() {
  const shifts = [
    { name: 'India Standard', timeZone: 'Asia/Kolkata', startMinutes: 570, graceMinutes: 15, endMinutes: 1080, halfDayHours: 4.0 },
    { name: 'US Eastern', timeZone: 'America/New_York', startMinutes: 570, graceMinutes: 15, endMinutes: 1080, halfDayHours: 4.0 },
    { name: 'US Central', timeZone: 'America/Chicago', startMinutes: 570, graceMinutes: 15, endMinutes: 1080, halfDayHours: 4.0 },
    { name: 'US Pacific', timeZone: 'America/Los_Angeles', startMinutes: 570, graceMinutes: 15, endMinutes: 1080, halfDayHours: 4.0 },
    { name: 'UK Standard', timeZone: 'Europe/London', startMinutes: 570, graceMinutes: 15, endMinutes: 1080, halfDayHours: 4.0 },
    { name: 'Singapore Standard', timeZone: 'Asia/Singapore', startMinutes: 570, graceMinutes: 15, endMinutes: 1080, halfDayHours: 4.0 },
    { name: 'UTC Remote', timeZone: 'UTC', startMinutes: 570, graceMinutes: 15, endMinutes: 1080, halfDayHours: 4.0 },
  ];

  for (const shift of shifts) {
    await prisma.shift.upsert({
      where: { name: shift.name },
      update: shift,
      create: shift,
    });
  }
}

async function main() {
  const passwordHash = await bcrypt.hash('Admin@123', 10);

  await prisma.user.upsert({
    where: { email: 'admin@company.com' },
    update: { isActive: true },
    create: {
      name: 'System Admin',
      email: 'admin@company.com',
      passwordHash,
      role: 'Admin',
      isActive: true,
    },
  });

  await seedShifts();

  console.log('Initial Admin created: admin@company.com / Admin@123');
  console.log('Default shifts seeded: India Standard, US Eastern, UTC Remote');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());