/*
# Align notification grants with policies

1. Permission alignment
- Allow authenticated users to reach notification INSERT and DELETE operations.
- Row-level policies continue to restrict both operations to active administrators.
- The existing column-restricted UPDATE grant remains limited to `is_read`.

2. Data safety
- No tables, columns, or records are removed or changed.
*/

GRANT INSERT, DELETE ON public.notifications TO authenticated;
REVOKE UPDATE ON public.notifications FROM authenticated;
GRANT UPDATE (is_read) ON public.notifications TO authenticated;