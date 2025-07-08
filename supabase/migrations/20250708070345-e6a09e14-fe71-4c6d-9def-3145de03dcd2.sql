
-- Fix the infinite recursion issue by creating a security definer function
CREATE OR REPLACE FUNCTION public.get_user_conversations(user_uuid uuid)
RETURNS TABLE(conversation_id uuid)
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT DISTINCT cp.conversation_id
  FROM public.conversation_participants cp
  WHERE cp.user_id = user_uuid;
$$;

-- Drop and recreate the problematic policies
DROP POLICY IF EXISTS "Users can view participants of their conversations" ON public.conversation_participants;
DROP POLICY IF EXISTS "Users can view conversations they participate in" ON public.conversations;
DROP POLICY IF EXISTS "Users can view messages in their conversations" ON public.messages;
DROP POLICY IF EXISTS "Users can insert messages in their conversations" ON public.messages;

-- Recreate policies using the security definer function to avoid recursion
CREATE POLICY "Users can view conversations they participate in" ON public.conversations
FOR SELECT USING (
  id IN (SELECT conversation_id FROM public.get_user_conversations(auth.uid()))
);

CREATE POLICY "Users can view participants of their conversations" ON public.conversation_participants
FOR SELECT USING (
  conversation_id IN (SELECT conversation_id FROM public.get_user_conversations(auth.uid()))
);

CREATE POLICY "Users can view messages in their conversations" ON public.messages
FOR SELECT USING (
  conversation_id IN (SELECT conversation_id FROM public.get_user_conversations(auth.uid()))
);

CREATE POLICY "Users can insert messages in their conversations" ON public.messages
FOR INSERT WITH CHECK (
  auth.uid() = sender_id AND
  conversation_id IN (SELECT conversation_id FROM public.get_user_conversations(auth.uid()))
);

-- Add missing policy for inserting conversation participants
CREATE POLICY "Users can add participants to conversations they're in" ON public.conversation_participants
FOR INSERT WITH CHECK (
  conversation_id IN (SELECT conversation_id FROM public.get_user_conversations(auth.uid())) OR
  user_id = auth.uid()
);
