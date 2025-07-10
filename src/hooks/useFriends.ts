
import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

interface Friend {
  id: string;
  user_id: string;
  username: string;
  avatar_url: string | null;
  online: boolean;
  lastMessage?: string;
  timestamp?: string;
  conversation_id?: string;
}

export const useFriends = (currentUserId: string) => {
  const [friends, setFriends] = useState<Friend[]>([]);
  const { toast } = useToast();

  const fetchFriends = async () => {
    try {
      console.log('Fetching friends for user:', currentUserId);
      const { data, error } = await supabase
        .from('friendships')
        .select(`
          *,
          user1:profiles!friendships_user1_id_fkey(id, username, avatar_url),
          user2:profiles!friendships_user2_id_fkey(id, username, avatar_url)
        `)
        .or(`user1_id.eq.${currentUserId},user2_id.eq.${currentUserId}`);

      if (error) {
        console.error('Friends fetch error:', error);
        setFriends([]);
        return;
      }

      console.log('Fetched friendships:', data);

      // For each friendship, check if there's already a conversation
      const friendsWithConversations = await Promise.all(
        (data || []).map(async (friendship: any) => {
          const friend = friendship.user1_id === currentUserId ? friendship.user2 : friendship.user1;
          const friendUserId = friend?.id || '';
          
          // Check if conversation exists between current user and this friend
          let conversationId = null;
          
          try {
            // Get all conversations where current user is a participant
            const { data: myConversations, error: convError } = await supabase
              .from('conversation_participants')
              .select('conversation_id')
              .eq('user_id', currentUserId);

            if (!convError && myConversations) {
              // Check each conversation to see if the friend is also a participant
              for (const conv of myConversations) {
                const { data: otherParticipants, error: partError } = await supabase
                  .from('conversation_participants')
                  .select('user_id')
                  .eq('conversation_id', conv.conversation_id)
                  .neq('user_id', currentUserId);

                if (!partError && otherParticipants?.some((p: any) => p.user_id === friendUserId)) {
                  conversationId = conv.conversation_id;
                  break;
                }
              }
            }
          } catch (error) {
            console.error('Error checking conversation:', error);
          }

          return {
            id: friendship.id,
            user_id: friendUserId,
            username: friend?.username || 'Unknown User',
            avatar_url: friend?.avatar_url || null,
            online: Math.random() > 0.5, // Random online status for demo
            lastMessage: conversationId ? "Click to continue chatting" : "Click to start chatting",
            timestamp: "now",
            conversation_id: conversationId,
          };
        })
      );

      console.log('Processed friends data:', friendsWithConversations);
      setFriends(friendsWithConversations);
    } catch (error: any) {
      console.error('Failed to load friends:', error);
      setFriends([]);
    }
  };

  const startConversation = async (friendUserId: string, existingConversationId?: string, onSelectChat?: (chatId: string) => void) => {
    try {
      console.log('Starting conversation with user:', friendUserId);
      
      // If conversation already exists, just open it
      if (existingConversationId) {
        console.log('Opening existing conversation:', existingConversationId);
        onSelectChat?.(existingConversationId);
        return;
      }

      console.log('Creating new conversation between users:', currentUserId, 'and', friendUserId);
      
      // Create conversation - this should now work with the fixed RLS policies
      const { data: newConversation, error: createError } = await supabase
        .from('conversations')
        .insert({})
        .select()
        .single();

      if (createError) {
        console.error('Create conversation error:', createError);
        throw new Error(`Failed to create conversation: ${createError.message}`);
      }
      
      const conversationId = newConversation.id;
      console.log('Successfully created conversation:', conversationId);

      // Add both users as participants
      const { error: participantsError } = await supabase
        .from('conversation_participants')
        .insert([
          { conversation_id: conversationId, user_id: currentUserId },
          { conversation_id: conversationId, user_id: friendUserId }
        ]);

      if (participantsError) {
        console.error('Add participants error:', participantsError);
        throw new Error(`Failed to add participants: ${participantsError.message}`);
      }
      
      console.log('Added participants to conversation successfully');
      
      toast({
        title: "Conversation created",
        description: "You can now start chatting!",
      });

      // Update the friend's conversation_id in state
      setFriends(prev => prev.map(friend => 
        friend.user_id === friendUserId 
          ? { ...friend, conversation_id: conversationId, lastMessage: "Click to continue chatting" }
          : friend
      ));

      console.log('Opening conversation:', conversationId);
      onSelectChat?.(conversationId);
    } catch (error: any) {
      console.error('Failed to start conversation:', error);
      toast({
        variant: "destructive",
        title: "Failed to create conversation",
        description: error.message || "Please try again",
      });
    }
  };

  useEffect(() => {
    fetchFriends();

    // Set up real-time listener for friendships
    const friendshipsChannel = supabase
      .channel('friendships-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'friendships',
        },
        () => {
          fetchFriends();
        }
      )
      .subscribe();

    return () => {
      friendshipsChannel.unsubscribe();
    };
  }, [currentUserId]);

  return { friends, startConversation, refetchFriends: fetchFriends };
};
