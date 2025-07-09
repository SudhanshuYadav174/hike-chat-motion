
-- Drop any existing duplicate policies and recreate the correct one
DROP POLICY IF EXISTS "Users can create conversations" ON public.conversations;

-- Create the proper INSERT policy for conversations
CREATE POLICY "Users can create conversations" ON public.conversations
FOR INSERT WITH CHECK (true);

-- Also ensure we have the missing file storage columns for messages if needed
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS file_url TEXT;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS file_name TEXT;
