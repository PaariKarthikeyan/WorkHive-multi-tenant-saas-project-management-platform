CREATE TABLE `team_messages` (
  `message_id` int NOT NULL AUTO_INCREMENT,
  `team_id` int NOT NULL,
  `sender_id` int NOT NULL,
  `message` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `reply_to_id` int DEFAULT NULL,
  `is_deleted` tinyint(1) DEFAULT '0',
  PRIMARY KEY (`message_id`),
  KEY `sender_id` (`sender_id`),
  KEY `idx_msgs_team` (`team_id`),
  KEY `idx_msgs_created` (`created_at`),
  KEY `fk_reply_to` (`reply_to_id`),
  CONSTRAINT `fk_reply_to` FOREIGN KEY (`reply_to_id`) REFERENCES `team_messages` (`message_id`) ON DELETE SET NULL,
  CONSTRAINT `team_messages_ibfk_1` FOREIGN KEY (`team_id`) REFERENCES `teams` (`team_id`) ON DELETE CASCADE,
  CONSTRAINT `team_messages_ibfk_2` FOREIGN KEY (`sender_id`) REFERENCES `users` (`user_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
