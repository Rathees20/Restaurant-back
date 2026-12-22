import bcrypt from 'bcryptjs'
import prismaPackage from '@prisma/client'

const { PrismaClient } = prismaPackage

const prisma = new PrismaClient()

async function main() {
  await prisma.setting.createMany({
    data: [
      { key: 'gst_rate', value: '5' },
      { key: 'restaurant_name', value: 'My Restaurant' },
      { key: 'gst_number', value: '' },
      { key: 'address', value: '' },
    ],
    skipDuplicates: true,
  })

  const passwordHash = await bcrypt.hash('Admin@123', 12)
  const adminEmail = 'admin@restaurant.local'
  const existingAdmin = await prisma.user.findUnique({
    where: { email: adminEmail },
    select: { id: true, passwordHash: true },
  })

  if (!existingAdmin) {
    await prisma.user.create({
      data: {
        name: 'Restaurant Admin',
        email: adminEmail,
        passwordHash,
        role: 'admin',
      },
    })
  } else if (!existingAdmin.passwordHash) {
    await prisma.user.update({
      where: { id: existingAdmin.id },
      data: { passwordHash, role: 'admin', active: true },
    })
  }
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(async () => prisma.$disconnect())
