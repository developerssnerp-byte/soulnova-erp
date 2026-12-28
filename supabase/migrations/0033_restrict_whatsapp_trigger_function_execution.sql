-- Explicitly restrict execution of trigger-only private notification functions.
revoke all on function private.enqueue_whatsapp_exam_published() from public,anon,authenticated;
revoke all on function private.enqueue_whatsapp_absence() from public,anon,authenticated;
