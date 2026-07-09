-- Sprintly Realtime Configuration
-- Run this in your Supabase project's SQL editor to enable real-time updates
-- This is optional - if not run, the app will fall back to 5s polling

-- Add tasks and activity_log to the supabase_realtime publication
ALTER PUBLICATION supabase_realtime ADD TABLE tasks;
ALTER PUBLICATION supabase_realtime ADD TABLE activity_log;
