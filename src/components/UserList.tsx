
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, User, Users, UserPlus, Bell } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { AddFriendModal } from './AddFriendModal';
import { FriendRequestsModal } from './FriendRequestsModal';

interface UserListProps {
  selectedChat: string | null;
  onSelectChat: (chatId: string) => void;
  currentUserId: string;
}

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

export const UserList = ({ selectedChat, onSelectChat, currentUserId }: UserListProps) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'friends' | 'groups'>('friends');
  const [friends, setFriends] = useState<Friend[]>([]);
  const [showAddFriend, setShowAddFriend] = useState(false);
  const [showFriendRequests, setShowFriendRequests] = useState(false);
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);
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

  const fetchPendingRequests = async () => {
    try {
      const { data, error } = await supabase
        .from('friend_requests')
        .select('id')
        .eq('requested_id', currentUserId)
        .eq('status', 'pending');

      if (error) {
        console.error('Pending requests fetch error:', error);
        setPendingRequestsCount(0);
        return;
      }
      
      setPendingRequestsCount(data?.length || 0);
    } catch (error: any) {
      console.error('Failed to fetch pending requests:', error);
      setPendingRequestsCount(0);
    }
  };

  const startConversation = async (friendUserId: string, existingConversationId?: string) => {
    try {
      console.log('Starting conversation with user:', friendUserId);
      
      // If conversation already exists, just open it
      if (existingConversationId) {
        console.log('Opening existing conversation:', existingConversationId);
        onSelectChat(existingConversationId);
        return;
      }

      console.log('Creating new conversation');
      
      // Create conversation with explicit logging
      const { data: newConversation, error: createError } = await supabase
        .from('conversations')
        .insert({})
        .select()
        .single();

      if (createError) {
        console.error('Create conversation error details:', {
          message: createError.message,
          details: createError.details,
          hint: createError.hint,
          code: createError.code
        });
        throw createError;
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
        throw participantsError;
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
      onSelectChat(conversationId);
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
    fetchPendingRequests();

    // Set up real-time listeners
    const friendRequestsChannel = supabase
      .channel('friend-requests-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'friend_requests',
          filter: `requested_id=eq.${currentUserId}`,
        },
        () => {
          fetchPendingRequests();
        }
      )
      .subscribe();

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
      friendRequestsChannel.unsubscribe();
      friendshipsChannel.unsubscribe();
    };
  }, [currentUserId]);

  const filteredFriends = friends.filter(friend =>
    friend.username.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="h-full flex flex-col">
      {/* Search */}
      <div className="p-4 border-b border-white/10">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-white/50" size={16} />
          <Input
            placeholder="Search friends..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10 glass border-white/20 text-white placeholder:text-white/50 focus:border-hike-purple-400"
          />
        </div>
      </div>

      {/* Action Buttons */}
      <div className="p-4 border-b border-white/10 space-y-2">
        <Button
          onClick={() => setShowAddFriend(true)}
          className="w-full bg-hike-purple-500 hover:bg-hike-purple-600 text-white"
        >
          <UserPlus size={16} className="mr-2" />
          Add Friends
        </Button>
        <Button
          onClick={() => setShowFriendRequests(true)}
          variant="outline"
          className="w-full border-white/20 text-white hover:bg-white/10 relative"
        >
          <Bell size={16} className="mr-2" />
          Friend Requests
          {pendingRequestsCount > 0 && (
            <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center">
              {pendingRequestsCount}
            </span>
          )}
        </Button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-white/10">
        <Button
          variant={activeTab === 'friends' ? 'default' : 'ghost'}
          className={`flex-1 rounded-none ${activeTab === 'friends' ? 'bg-hike-purple-500 text-white' : 'text-white/70 hover:text-white hover:bg-white/10'}`}
          onClick={() => setActiveTab('friends')}
        >
          <User size={16} className="mr-2" />
          Friends
        </Button>
        <Button
          variant={activeTab === 'groups' ? 'default' : 'ghost'}
          className={`flex-1 rounded-none ${activeTab === 'groups' ? 'bg-hike-purple-500 text-white' : 'text-white/70 hover:text-white hover:bg-white/10'}`}
          onClick={() => setActiveTab('groups')}
        >
          <Users size={16} className="mr-2" />
          Groups
        </Button>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto">
        {activeTab === 'friends' ? (
          <div className="space-y-1 p-2">
            <AnimatePresence>
              {filteredFriends.map((friend, index) => (
                <motion.div
                  key={friend.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  transition={{ duration: 0.3, delay: index * 0.1 }}
                  className={`p-3 rounded-xl cursor-pointer transition-all duration-200 hover:bg-white/10 ${
                    selectedChat === friend.conversation_id ? 'bg-hike-purple-500/30 border border-hike-purple-400/50' : ''
                  }`}
                  onClick={() => startConversation(friend.user_id, friend.conversation_id)}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <div className="flex items-center space-x-3">
                    <div className="relative">
                      <Avatar className="w-12 h-12">
                        <AvatarImage src={friend.avatar_url || ''} alt={friend.username} />
                        <AvatarFallback className="bg-gradient-to-r from-hike-purple-400 to-hike-pink-400 text-white">
                          {friend.username.charAt(0)}
                        </AvatarFallback>
                      </Avatar>
                      <div className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-background ${
                        friend.online ? 'bg-green-400' : 'bg-gray-400'
                      }`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <h3 className="font-semibold text-white truncate">{friend.username}</h3>
                        <span className="text-xs text-white/50">{friend.timestamp}</span>
                      </div>
                      <p className="text-sm text-white/70 truncate">{friend.lastMessage}</p>
                    </div>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
            
            {filteredFriends.length === 0 && (
              <div className="text-center py-8">
                <Users className="mx-auto mb-2 text-white/50" size={32} />
                <p className="text-white/50 mb-4">No friends yet</p>
                <Button
                  onClick={() => setShowAddFriend(true)}
                  className="bg-hike-purple-500 hover:bg-hike-purple-600"
                >
                  <UserPlus size={16} className="mr-2" />
                  Add Friends
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="text-center py-8">
            <Users className="mx-auto mb-2 text-white/50" size={32} />
            <p className="text-white/50">Groups coming soon!</p>
          </div>
        )}
      </div>

      {/* Modals */}
      <AddFriendModal
        isOpen={showAddFriend}
        onClose={() => setShowAddFriend(false)}
        currentUserId={currentUserId}
      />
      
      <FriendRequestsModal
        isOpen={showFriendRequests}
        onClose={() => setShowFriendRequests(false)}
        currentUserId={currentUserId}
      />
    </div>
  );
};
