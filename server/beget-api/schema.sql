CREATE TABLE IF NOT EXISTS eft_client_proposals (
  share_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  owner_id BIGINT UNSIGNED NOT NULL,
  project_number VARCHAR(400) NOT NULL,
  show_prices TINYINT(1) NOT NULL,
  created_ts BIGINT UNSIGNED NOT NULL,
  expires_ts BIGINT UNSIGNED NOT NULL DEFAULT 0,
  open_count BIGINT UNSIGNED NOT NULL DEFAULT 0,
  snapshot LONGTEXT NOT NULL,
  PRIMARY KEY (share_id),
  KEY idx_proposals_owner (owner_id, created_ts),
  KEY idx_proposals_expiry (expires_ts)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS eft_users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  username VARCHAR(80) NOT NULL,
  display_name VARCHAR(160) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin','manager','estimator','viewer') NOT NULL DEFAULT 'manager',
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  last_login_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_eft_users_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS eft_projects (
  id CHAR(36) NOT NULL,
  name VARCHAR(255) NOT NULL,
  status ENUM('new','calculation','approval','completed','archived') NOT NULL DEFAULT 'new',
  owner_id BIGINT UNSIGNED NULL,
  revision INT UNSIGNED NOT NULL DEFAULT 1,
  payload LONGTEXT NOT NULL,
  created_by BIGINT UNSIGNED NOT NULL,
  updated_by BIGINT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_eft_projects_updated (updated_at),
  KEY idx_eft_projects_status (status),
  CONSTRAINT fk_eft_projects_owner FOREIGN KEY (owner_id) REFERENCES eft_users(id) ON DELETE SET NULL,
  CONSTRAINT fk_eft_projects_created FOREIGN KEY (created_by) REFERENCES eft_users(id),
  CONSTRAINT fk_eft_projects_updated FOREIGN KEY (updated_by) REFERENCES eft_users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS eft_project_versions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  project_id CHAR(36) NOT NULL,
  revision INT UNSIGNED NOT NULL,
  payload LONGTEXT NOT NULL,
  saved_by BIGINT UNSIGNED NOT NULL,
  reason VARCHAR(120) NOT NULL DEFAULT 'autosave',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_eft_project_revision (project_id, revision),
  KEY idx_eft_versions_created (project_id, created_at),
  CONSTRAINT fk_eft_versions_project FOREIGN KEY (project_id) REFERENCES eft_projects(id) ON DELETE CASCADE,
  CONSTRAINT fk_eft_versions_user FOREIGN KEY (saved_by) REFERENCES eft_users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS eft_questionnaires (
  id CHAR(36) NOT NULL,
  public_number VARCHAR(32) NOT NULL,
  status ENUM('new','reviewed','imported','archived') NOT NULL DEFAULT 'new',
  customer_name VARCHAR(180) NOT NULL DEFAULT '',
  phone VARCHAR(80) NOT NULL DEFAULT '',
  email VARCHAR(190) NOT NULL DEFAULT '',
  payload LONGTEXT NOT NULL,
  source_ip_hash CHAR(64) NOT NULL,
  consent_at DATETIME NULL,
  imported_project_id CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_eft_questionnaire_number (public_number),
  KEY idx_eft_questionnaires_status (status, created_at),
  CONSTRAINT fk_eft_questionnaire_project FOREIGN KEY (imported_project_id) REFERENCES eft_projects(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS eft_shared_documents (
  document_key VARCHAR(80) NOT NULL,
  revision INT UNSIGNED NOT NULL DEFAULT 1,
  payload LONGTEXT NOT NULL,
  updated_by BIGINT UNSIGNED NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (document_key),
  CONSTRAINT fk_eft_shared_user FOREIGN KEY (updated_by) REFERENCES eft_users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS eft_audit_log (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NULL,
  action_name VARCHAR(120) NOT NULL,
  entity_type VARCHAR(80) NOT NULL,
  entity_id VARCHAR(80) NOT NULL DEFAULT '',
  details LONGTEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_eft_audit_created (created_at),
  KEY idx_eft_audit_entity (entity_type, entity_id),
  CONSTRAINT fk_eft_audit_user FOREIGN KEY (user_id) REFERENCES eft_users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS eft_counters (
  counter_key VARCHAR(80) NOT NULL,
  next_value BIGINT UNSIGNED NOT NULL DEFAULT 1,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (counter_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS eft_site_daily_stats (
  visit_date DATE NOT NULL,
  visits INT UNSIGNED NOT NULL DEFAULT 0,
  visitors INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (visit_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS eft_questionnaire_attachments (
  id CHAR(36) NOT NULL,
  questionnaire_id CHAR(36) NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(80) NOT NULL,
  size_bytes INT UNSIGNED NOT NULL,
  content MEDIUMBLOB NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_eft_attachment_questionnaire (questionnaire_id),
  CONSTRAINT fk_eft_attachment_questionnaire FOREIGN KEY (questionnaire_id) REFERENCES eft_questionnaires(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS eft_intake_reads (
  user_id BIGINT UNSIGNED NOT NULL,
  questionnaire_id CHAR(36) NOT NULL,
  read_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, questionnaire_id),
  CONSTRAINT fk_eft_intake_read_user FOREIGN KEY (user_id) REFERENCES eft_users(id) ON DELETE CASCADE,
  CONSTRAINT fk_eft_intake_read_questionnaire FOREIGN KEY (questionnaire_id) REFERENCES eft_questionnaires(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS eft_mail_links (
  message_key VARCHAR(190) NOT NULL,
  project_id CHAR(36) NOT NULL,
  linked_by BIGINT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (message_key),
  KEY idx_eft_mail_link_project (project_id),
  CONSTRAINT fk_eft_mail_link_project FOREIGN KEY (project_id) REFERENCES eft_projects(id) ON DELETE CASCADE,
  CONSTRAINT fk_eft_mail_link_user FOREIGN KEY (linked_by) REFERENCES eft_users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS eft_price_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  revision INT UNSIGNED NOT NULL,
  catalog_key VARCHAR(20) NOT NULL,
  catalog_id VARCHAR(100) NOT NULL,
  before_row LONGTEXT NULL,
  after_row LONGTEXT NOT NULL,
  changed_by BIGINT UNSIGNED NOT NULL,
  changed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_eft_price_history_item (catalog_id, id),
  CONSTRAINT fk_eft_price_history_user FOREIGN KEY (changed_by) REFERENCES eft_users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS eft_login_attempts (
  scope_name ENUM('ip','account') NOT NULL,
  key_hash CHAR(64) NOT NULL,
  failures SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  window_started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  blocked_until DATETIME NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (scope_name, key_hash),
  KEY idx_eft_login_attempts_updated (updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS eft_file_folders (
  id CHAR(36) NOT NULL,
  parent_id CHAR(36) NULL,
  name VARCHAR(180) NOT NULL,
  created_by BIGINT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_eft_file_folders_parent (parent_id, name),
  CONSTRAINT fk_eft_file_folder_parent FOREIGN KEY (parent_id) REFERENCES eft_file_folders(id) ON DELETE CASCADE,
  CONSTRAINT fk_eft_file_folder_user FOREIGN KEY (created_by) REFERENCES eft_users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS eft_files (
  id CHAR(36) NOT NULL,
  folder_id CHAR(36) NULL,
  original_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  size_bytes INT UNSIGNED NOT NULL,
  content MEDIUMBLOB NOT NULL,
  created_by BIGINT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_eft_files_folder (folder_id, created_at),
  CONSTRAINT fk_eft_file_folder FOREIGN KEY (folder_id) REFERENCES eft_file_folders(id) ON DELETE SET NULL,
  CONSTRAINT fk_eft_file_user FOREIGN KEY (created_by) REFERENCES eft_users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
