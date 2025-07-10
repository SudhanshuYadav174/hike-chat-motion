
-- First, let's check and fix the conversations table policies
DROP POLICY IF EXISTS "Authenticated users can create conversations" ON public.conversations;
DROP POLICY IF EXISTS "Users can create conversations" ON public.conversations;

-- Create a simple policy that allows any authenticated user to create conversations
CREATE POLICY "Allow authenticated users to create conversations" ON public.conversations
FOR INSERT TO authenticated
WITH CHECK (true);

-- Also fix the conversation_participants policies to be more permissive
DROP POLICY IF EXISTS "Users can add participants to conversations" ON public.conversation_participants;
DROP POLICY IF EXISTS "Users can add participants to conversations they're in" ON public.conversation_participants;

-- Allow authenticated users to add themselves and others to conversations
CREATE POLICY "Allow participants to be added to conversations" ON public.conversation_participants
FOR INSERT TO authenticated
WITH CHECK (true);

-- Make sure we can read conversation participants
DROP POLICY IF EXISTS "Users can view participants of their conversations" ON public.conversation_participants;

CREATE POLICY "Users can view conversation participants" ON public.conversation_participants
FOR SELECT TO authenticated
USING (true);
