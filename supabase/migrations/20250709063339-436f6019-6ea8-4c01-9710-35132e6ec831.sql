
-- Add missing INSERT policy for conversations table
CREATE POLICY "Users can create conversations" ON public.conversations
FOR INSERT WITH CHECK (true);
