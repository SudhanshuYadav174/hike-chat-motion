
-- Add columns to profiles table for profile photos and additional info
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS bio TEXT,
ADD COLUMN IF NOT EXISTS phone TEXT,
ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'online';

-- Create blocked_users table to track blocked relationships
CREATE TABLE IF NOT EXISTS public.blocked_users (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  blocker_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(blocker_id, blocked_id)
);

-- Enable RLS for blocked_users
ALTER TABLE public.blocked_users ENABLE ROW LEVEL SECURITY;

-- Create policies for blocked_users
CREATE POLICY "Users can view their blocked relationships" 
ON public.blocked_users
FOR SELECT 
USING (((SELECT auth.uid()) = blocker_id) OR ((SELECT auth.uid()) = blocked_id));

CREATE POLICY "Users can block other users" 
ON public.blocked_users
FOR INSERT 
WITH CHECK ((SELECT auth.uid()) = blocker_id);

CREATE POLICY "Users can unblock users they blocked" 
ON public.blocked_users
FOR DELETE 
USING ((SELECT auth.uid()) = blocker_id);

-- Add reply_to column to messages table for reply functionality
ALTER TABLE public.messages 
ADD COLUMN IF NOT EXISTS reply_to UUID REFERENCES public.messages(id);

-- Add deleted_at column to messages for soft delete
ALTER TABLE public.messages 
ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP WITH TIME ZONE;

-- Create storage bucket for profile images and file uploads
INSERT INTO storage.buckets (id, name, public) 
VALUES ('profiles', 'profiles', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public) 
VALUES ('chat-files', 'chat-files', true)
ON CONFLICT (id) DO NOTHING;

-- Create storage policies for profiles bucket
CREATE POLICY "Users can upload their own profile images" 
ON storage.objects FOR INSERT 
WITH CHECK (bucket_id = 'profiles' AND (SELECT auth.uid())::text = (storage.foldername(name))[1]);

CREATE POLICY "Anyone can view profile images" 
ON storage.objects FOR SELECT 
USING (bucket_id = 'profiles');

CREATE POLICY "Users can update their own profile images" 
ON storage.objects FOR UPDATE 
USING (bucket_id = 'profiles' AND (SELECT auth.uid())::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can delete their own profile images" 
ON storage.objects FOR DELETE 
USING (bucket_id = 'profiles' AND (SELECT auth.uid())::text = (storage.foldername(name))[1]);

-- Create storage policies for chat-files bucket
CREATE POLICY "Users can upload chat files" 
ON storage.objects FOR INSERT 
WITH CHECK (bucket_id = 'chat-files' AND auth.uid() IS NOT NULL);

CREATE POLICY "Anyone can view chat files" 
ON storage.objects FOR SELECT 
USING (bucket_id = 'chat-files');

-- Add policy to allow users to delete their own messages
CREATE POLICY "Users can delete their own messages" 
ON public.messages
FOR UPDATE 
USING ((SELECT auth.uid()) = sender_id);
