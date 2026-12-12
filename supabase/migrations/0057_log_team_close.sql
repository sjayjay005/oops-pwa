-- close_team writes a 'close' row, which 0027's check would refuse. The
-- constraint is widened rather than dropped: an unknown action in a
-- moderation log is worse than no log.

alter table moderation_log drop constraint moderation_log_action_check;
alter table moderation_log add constraint moderation_log_action_check
  check (action in ('void', 'restore', 'close'));
