-- Migration 012 — Langue de l'agent IA séparée de la langue de l'interface
-- Permet à l'entrepreneur de choisir la langue de son interface indépendamment
-- de la langue utilisée par l'agent IA avec les clients.

ALTER TABLE entrepreneurs
  ADD COLUMN IF NOT EXISTS agent_language language_code DEFAULT 'fr';

-- Initialiser agent_language à partir de locale pour les comptes existants
UPDATE entrepreneurs
  SET agent_language = locale
  WHERE agent_language IS NULL;
