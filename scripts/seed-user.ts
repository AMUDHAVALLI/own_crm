import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";

async function main() {
  const email = "ammudhavalli@gmail.com";
  const password = "admin123";
  const name = "CRM Admin";
  const role = "ADMIN";

  // Check if user already exists
  const existingUser = await prisma.user.findUnique({
    where: { email },
  });

  if (existingUser) {
    // Update password to match
    const hashedPassword = await bcrypt.hash(password, 12);
    await prisma.user.update({
      where: { email },
      data: { password: hashedPassword, role },
    });
    console.log("✅ User updated successfully!");
    console.log("   Email:", email);
    console.log("   Password: admin123");
    console.log("");
    console.log("🔑 Sign in at: http://localhost:3000/auth/signin");
    console.log("   Email: ammudhavalli@gmail.com");
    console.log("   Password: admin123");
    return;
  }

  const hashedPassword = await bcrypt.hash(password, 12);

  const user = await prisma.user.create({
    data: {
      name,
      email,
      password: hashedPassword,
      role,
    },
  });

  console.log("✅ User created successfully!");
  console.log("   Name:", user.name);
  console.log("   Email:", user.email);
  console.log("   Role:", user.role);
  console.log("");
  console.log("🔑 Sign in at: http://localhost:3000/auth/signin");
  console.log("   Email: ammudhavalli@gmail.com");
  console.log("   Password: admin123");
}

main()
  .catch((e) => {
    console.error("❌ Error seeding user:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
