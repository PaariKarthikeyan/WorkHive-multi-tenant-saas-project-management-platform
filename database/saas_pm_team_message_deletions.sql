CREATE TABLE `team_message_deletions` (
  `message_id` int NOT NULL,
  `user_id` int NOT NULL,
  `deleted_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`message_id`,`user_id`),
  KEY `user_id` (`user_id`),
  CONSTRAINT `team_message_deletions_ibfk_1` FOREIGN KEY (`message_id`) REFERENCES `team_messages` (`message_id`) ON DELETE CASCADE,
  CONSTRAINT `team_message_deletions_ibfk_2` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
