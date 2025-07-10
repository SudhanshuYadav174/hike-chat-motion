
-- Fix the RLS policy issue by ensuring proper policies exist
DROP POLICY IF EXISTS "Users can create conversations" ON public.conversations;

-- Create a more permissive policy that allows authenticated users to create conversations
CREATE POLICY "Authenticated users can create conversations" ON public.conversations
FOR INSERT TO authenticated
WITH CHECK (true);

-- Also ensure the conversation_participants table has proper policies
DROP POLICY IF EXISTS "Users can add participants to conversations they're in" ON public.conversation_participants;

CREATE POLICY "Users can add participants to conversations" ON public.conversation_participants
FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id OR EXISTS (
  SELECT 1 FROM public.conversation_participants cp 
  WHERE cp.conversation_id = conversation_participants.conversation_id 
  AND cp.user_id = auth.uid()
));
