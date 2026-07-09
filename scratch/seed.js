const { createClient } = require('@supabase/supabase-js');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');

// Manually parse .env.local
const envPath = path.resolve(process.cwd(), '.env.local');
const envContent = fs.readFileSync(envPath, 'utf8');
const env = {};
envContent.split('\n').forEach(line => {
  const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
  if (match) {
    const key = match[1];
    let value = match[2] || '';
    if (value.startsWith('"') && value.endsWith('"')) {
      value = value.substring(1, value.length - 1);
    } else if (value.startsWith("'") && value.endsWith("'")) {
      value = value.substring(1, value.length - 1);
    }
    env[key] = value.trim();
  }
});

const supabaseUrl = env.SUPABASE_URL;
const supabaseServiceKey = env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function main() {
  const password = 'password123';
  const salt = await bcrypt.genSalt(10);
  const hash = await bcrypt.hash(password, salt);

  console.log('Seeding users...');

  const users = [
    {
      name: 'Admin User',
      email: 'admin@sprintly.dev',
      password_hash: hash,
      role: 'admin',
      avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=admin'
    },
    {
      name: 'Manager User',
      email: 'manager@sprintly.dev',
      password_hash: hash,
      role: 'manager',
      avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=manager'
    },
    {
      name: 'Member User',
      email: 'member@sprintly.dev',
      password_hash: hash,
      role: 'member',
      avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=member'
    }
  ];

  for (const user of users) {
    const { data, error } = await supabase
      .from('users')
      .upsert(user, { onConflict: 'email' })
      .select();
    
    if (error) {
      console.error(`Error seeding ${user.role}:`, error);
    } else {
      console.log(`Seeded ${user.role}:`, data);
    }
  }
}

main().catch(console.error);
