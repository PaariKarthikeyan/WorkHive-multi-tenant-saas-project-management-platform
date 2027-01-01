-- Add the team_id column
ALTER TABLE projects
ADD COLUMN team_id INT NULL;

-- Add foreign key as a separate statement
ALTER TABLE projects
ADD CONSTRAINT fk_projects_team
FOREIGN KEY (team_id) REFERENCES teams(team_id) ON DELETE SET NULL;

-- Assign teams to existing projects
UPDATE projects SET team_id = 1 WHERE project_id IN (1, 2, 3) AND tenant_id = 1;
UPDATE projects SET team_id = 2 WHERE project_id = 4 AND tenant_id = 1;
UPDATE projects SET team_id = 3 WHERE project_id IN (5, 6) AND tenant_id = 2;
UPDATE projects SET team_id = 4 WHERE project_id = 7 AND tenant_id = 2;

-- Confirm it worked
SELECT p.project_id, p.name, p.team_id, t.team_name
FROM projects p
LEFT JOIN teams t ON p.team_id = t.team_id
WHERE p.tenant_id = 1;

-- Add security fields to users table
ALTER TABLE users
  ADD COLUMN secondary_email   VARCHAR(150) NULL,
  ADD COLUMN phone             VARCHAR(20)  NULL,
  ADD COLUMN two_factor_enabled TINYINT(1)  NOT NULL DEFAULT 0,
  ADD COLUMN reset_token       VARCHAR(255) NULL,
  ADD COLUMN reset_token_expiry DATETIME    NULL;

ALTER TABLE users
  ADD COLUMN avatar_url       VARCHAR(500)  NULL,
  ADD COLUMN bio              TEXT          NULL,
  ADD COLUMN department       VARCHAR(100)  NULL,
  ADD COLUMN job_title        VARCHAR(100)  NULL,
  ADD COLUMN location         VARCHAR(150)  NULL,
  ADD COLUMN timezone         VARCHAR(80)   NULL DEFAULT 'Asia/Kolkata',
  ADD COLUMN date_of_birth    DATE          NULL,
  ADD COLUMN gender           ENUM('male','female','non_binary','prefer_not_to_say') NULL,
  ADD COLUMN linkedin_url     VARCHAR(300)  NULL,
  ADD COLUMN notification_email  TINYINT(1) NOT NULL DEFAULT 1,
  ADD COLUMN notification_sms    TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN theme_preference VARCHAR(10)   NOT NULL DEFAULT 'system';

ALTER TABLE tenants
  ADD COLUMN subscription_start DATE NULL,
  ADD COLUMN subscription_end   DATE NULL,
  ADD COLUMN subscription_status ENUM('active','expired','trial') NOT NULL DEFAULT 'trial';

-- Set existing tenants a 30-day trial from today
UPDATE tenants
SET subscription_start  = CURDATE(),
    subscription_end    = DATE_ADD(CURDATE(), INTERVAL 30 DAY),
    subscription_status = 'trial'
WHERE subscription_end IS NULL;
