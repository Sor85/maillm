-- 首次同步与补拉的历史邮件（automation_status 为空）改为 idle，不再自动生成摘要；增量同步的新邮件保持 pending
UPDATE `messages` SET `ai_status` = 'idle' WHERE `ai_status` = 'pending' AND `automation_status` IS NULL;
