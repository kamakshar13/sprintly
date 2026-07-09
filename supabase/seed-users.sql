-- Sprintly Seed Users
-- Run this in your Supabase project's SQL editor after running schema.sql
-- This creates one user per role with bcrypt-hashed passwords
-- Password for all users: password123

-- Admin user
INSERT INTO users (name, email, password_hash, role, avatar)
VALUES (
  'Admin User',
  'admin@sprintly.dev',
  '$2a$10$DCVnQdJ1GL43rfVFkGme3OCfUNk3Ox2MtrAcMb059XAfRo13Yq./6',
  'admin',
  'https://api.dicebear.com/7.x/avataaars/svg?seed=admin'
) ON CONFLICT (email) DO NOTHING;

-- Manager user
INSERT INTO users (name, email, password_hash, role, avatar)
VALUES (
  'Manager User',
  'manager@sprintly.dev',
  '$2a$10$DCVnQdJ1GL43rfVFkGme3OCfUNk3Ox2MtrAcMb059XAfRo13Yq./6',
  'manager',
  'https://api.dicebear.com/7.x/avataaars/svg?seed=manager'
) ON CONFLICT (email) DO NOTHING;

-- Member user
INSERT INTO users (name, email, password_hash, role, avatar)
VALUES (
  'Member User',
  'member@sprintly.dev',
  '$2a$10$DCVnQdJ1GL43rfVFkGme3OCfUNk3Ox2MtrAcMb059XAfRo13Yq./6',
  'member',
  'https://api.dicebear.com/7.x/avataaars/svg?seed=member'
) ON CONFLICT (email) DO NOTHING;
