import bcrypt from 'bcryptjs';
import { prisma } from '../src/lib/prisma.ts';

async function main() {
  const passwordHash = await bcrypt.hash('Admin@123', 10);

  await prisma.user.upsert({
    where: { email: 'admin@company.com' },
    update: {},
    create: {
      name: 'System Admin',
      email: 'admin@company.com',
      passwordHash,
      role: 'Admin',
    },
  });

  console.log('Initial Admin created: admin@company.com / Admin@123');
}

main().finally(() => prisma.$disconnect());
