const bcrypt = require('bcryptjs');

async function generateHash(password) {
  const salt = await bcrypt.genSalt(10);
  const hash = await bcrypt.hash(password, salt);
  return hash;
}

async function main() {
  const password = 'password123';
  const hash = await generateHash(password);
  
  console.log('Password:', password);
  console.log('Bcrypt hash:', hash);
  console.log('\nSQL to insert users:');
  console.log(`-- Admin user`);
  console.log(`INSERT INTO users (name, email, password_hash, role, avatar)`);
  console.log(`VALUES (`);
  console.log(`  'Admin User',`);
  console.log(`  'admin@sprintly.dev',`);
  console.log(`  '${hash}',`);
  console.log(`  'admin',`);
  console.log(`  'https://api.dicebear.com/7.x/avataaars/svg?seed=admin'`);
  console.log(`) ON CONFLICT (email) DO NOTHING;`);
  console.log(`\n-- Manager user`);
  console.log(`INSERT INTO users (name, email, password_hash, role, avatar)`);
  console.log(`VALUES (`);
  console.log(`  'Manager User',`);
  console.log(`  'manager@sprintly.dev',`);
  console.log(`  '${hash}',`);
  console.log(`  'manager',`);
  console.log(`  'https://api.dicebear.com/7.x/avataaars/svg?seed=manager'`);
  console.log(`) ON CONFLICT (email) DO NOTHING;`);
  console.log(`\n-- Member user`);
  console.log(`INSERT INTO users (name, email, password_hash, role, avatar)`);
  console.log(`VALUES (`);
  console.log(`  'Member User',`);
  console.log(`  'member@sprintly.dev',`);
  console.log(`  '${hash}',`);
  console.log(`  'member',`);
  console.log(`  'https://api.dicebear.com/7.x/avataaars/svg?seed=member'`);
  console.log(`) ON CONFLICT (email) DO NOTHING;`);
}

main().catch(console.error);
