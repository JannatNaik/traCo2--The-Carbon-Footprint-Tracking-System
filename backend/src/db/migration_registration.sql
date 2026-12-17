-- Migration: Multi-step registration tables
-- Run after the initial schema.sql

PRAGMA foreign_keys = ON;

-- Organization details (Step 2)
CREATE TABLE IF NOT EXISTS organizations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE,
  name TEXT NOT NULL,
  type TEXT,
  industry_sector TEXT,
  website TEXT,
  logo_url TEXT,
  country TEXT,
  state TEXT,
  city TEXT,
  business_address TEXT,
  registration_number TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Operational details (Step 3)
CREATE TABLE IF NOT EXISTS operational_details (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL UNIQUE,
  number_of_employees TEXT,
  number_of_facilities INTEGER,
  operating_days INTEGER,
  average_operating_hours REAL,
  monthly_production_qty REAL,
  production_unit TEXT,
  number_of_vehicles INTEGER,
  main_energy_sources TEXT,       -- JSON array
  renewable_energy_usage TEXT,
  waste_categories TEXT,          -- JSON array
  water_consumption REAL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE
);

-- Sustainability profile (Step 4)
CREATE TABLE IF NOT EXISTS sustainability_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL UNIQUE,
  baseline_year INTEGER,
  carbon_reduction_target TEXT,
  renewable_energy_percentage REAL,
  environmental_certifications TEXT,  -- JSON array
  reporting_preferences TEXT,          -- JSON array
  is_complete INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE
);

-- Add new columns to users table for extended profile
-- SQLite doesn't have IF NOT EXISTS for ALTER TABLE, so we wrap in a try-catch in the migration script
