const Database = require('better-sqlite3');
const fs = require('node:fs');
const path = require('node:path');

const DB_DIR = path.join(process.cwd(), 'data');
const DB_FILE = process.env.MODELS_DB_PATH || path.join(DB_DIR, 'models.db');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS models (
  endpoint_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT,
  tasks TEXT,
  tags TEXT,
  output_modalities TEXT,
  lab TEXT,
  family TEXT,
  hosting TEXT,
  thumbnail_url TEXT,
  model_url TEXT,
  license_type TEXT,
  status TEXT,
  unavailable INTEGER NOT NULL DEFAULT 0,
  is_selected INTEGER NOT NULL DEFAULT 0,
  unit_price REAL,
  price_unit TEXT,
  currency TEXT,
  pricing_text TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_seen_at TEXT
);

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT
);

CREATE TABLE IF NOT EXISTS model_schemas (
  endpoint_id TEXT PRIMARY KEY,
  document TEXT NOT NULL,
  input_schema_name TEXT NOT NULL,
  output_schema_name TEXT,
  fetched_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_models_category ON models(category);
CREATE INDEX IF NOT EXISTS idx_models_selected ON models(is_selected);
CREATE INDEX IF NOT EXISTS idx_models_unavailable ON models(unavailable);
`;

const SEED_MODELS = [
  {
    endpointId: 'fal-ai/flux-lora',
    title: 'FLUX LoRA',
    description: 'FLUX.1 with LoRA support for custom styles and characters.',
    family: 'Flux',
  },
  {
    endpointId: 'fal-ai/flux/dev',
    title: 'FLUX.1 [dev]',
    description: 'FLUX.1 [dev], next generation text-to-image model.',
    family: 'Flux',
  },
  {
    endpointId: 'fal-ai/flux-realism',
    title: 'FLUX Realism',
    description: 'FLUX fine-tuned for photorealistic image generation.',
    family: 'Flux',
  },
];

function nowIso() {
  return new Date().toISOString();
}

function seedIfEmpty(db) {
  const { count } = db.prepare('SELECT COUNT(*) AS count FROM models').get();
  if (count > 0) return;

  const insert = db.prepare(`
    INSERT INTO models (
      endpoint_id, title, description, category, tasks, tags, output_modalities,
      lab, family, hosting, model_url, license_type, status,
      unavailable, is_selected, created_at, updated_at, last_seen_at
    ) VALUES (
      @endpoint_id, @title, @description, @category, @tasks, @tags, @output_modalities,
      @lab, @family, @hosting, @model_url, @license_type, @status,
      0, 1, @created_at, @updated_at, NULL
    )
  `);

  const timestamp = nowIso();
  const insertAll = db.transaction((models) => {
    for (const model of models) {
      insert.run({
        endpoint_id: model.endpointId,
        title: model.title,
        description: model.description,
        category: 'text-to-image',
        tasks: JSON.stringify(['text-to-image']),
        tags: JSON.stringify(['output:image', 'input:text']),
        output_modalities: JSON.stringify(['image']),
        lab: 'Black Forest Labs',
        family: model.family,
        hosting: 'serverless',
        model_url: `https://fal.run/${model.endpointId}`,
        license_type: null,
        status: 'public',
        created_at: timestamp,
        updated_at: timestamp,
      });
    }
  });

  insertAll(SEED_MODELS);
}

function createDb() {
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  const db = new Database(DB_FILE);
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 5000');
  db.exec(SCHEMA);
  seedIfEmpty(db);
  return db;
}

function getDb() {
  if (!globalThis.__falCatalogDb) {
    globalThis.__falCatalogDb = createDb();
  }
  return globalThis.__falCatalogDb;
}

module.exports = {
  DB_FILE,
  SEED_MODELS,
  getDb,
};
