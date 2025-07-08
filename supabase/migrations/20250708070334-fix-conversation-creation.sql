
-- Add missing policy for creating conversations
CREATE POLICY "Users can create conversations" ON public.conversations
FOR INSERT WITH CHECK (true);
