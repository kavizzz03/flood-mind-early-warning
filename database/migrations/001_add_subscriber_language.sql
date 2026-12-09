-- Migration 001: Add subscriber language preference and translation_feedback table

BEGIN;

ALTER TABLE user_subscribers
    ADD COLUMN IF NOT EXISTS language VARCHAR(5) NOT NULL DEFAULT 'en';

UPDATE user_subscribers
SET language = 'en'
WHERE language IS NULL OR language NOT IN ('en', 'si', 'ta');

CREATE TABLE IF NOT EXISTS translation_feedback (
    id SERIAL PRIMARY KEY,
    page_url VARCHAR(500) NOT NULL,
    language VARCHAR(5) NOT NULL CHECK (language IN ('en', 'si', 'ta')),
    original_text TEXT NOT NULL,
    suggested_text TEXT NOT NULL,
    message_key VARCHAR(200),
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_at TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_tf_status ON translation_feedback (status, created_at DESC);

COMMIT;
