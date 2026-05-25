-- ============================================================
-- Migration 008 — Numéro de transfert d'appel
-- Numéro vers lequel l'agent IA transfère quand le client
-- demande à parler à un humain
-- ============================================================

ALTER TABLE entrepreneurs
  ADD COLUMN IF NOT EXISTS forwarding_phone_number TEXT;

COMMENT ON COLUMN entrepreneurs.forwarding_phone_number IS
  'Numéro de téléphone réel (cellulaire ou bureau) vers lequel transférer les appels quand le client demande un humain';
