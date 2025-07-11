
import { motion, AnimatePresence } from 'framer-motion';
import { Users, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FriendItem } from './FriendItem';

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

interface FriendsListProps {
  friends: Friend[];
  selectedChat: string | null;
  onStartConversation: (friendUserId: string, existingConversationId?: string) => void;
  onAddFriend: () => void;
  onFriendRemoved?: () => void;
  currentUserId: string;
}

export const FriendsList = ({ friends, selectedChat, onStartConversation, onAddFriend, onFriendRemoved, currentUserId }: FriendsListProps) => {
  if (friends.length === 0) {
    return (
      <div className="text-center py-8">
        <Users className="mx-auto mb-2 text-white/50" size={32} />
        <p className="text-white/50 mb-4">No friends yet</p>
        <Button
          onClick={onAddFriend}
          className="bg-hike-purple-500 hover:bg-hike-purple-600"
        >
          <UserPlus size={16} className="mr-2" />
          Add Friends
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-1 p-2">
      <AnimatePresence>
        {friends.map((friend, index) => (
          <FriendItem
            key={friend.id}
            friend={friend}
            isSelected={selectedChat === friend.conversation_id}
            onStartConversation={onStartConversation}
            onFriendRemoved={onFriendRemoved}
            currentUserId={currentUserId}
            delay={index * 0.1}
          />
        ))}
      </AnimatePresence>
    </div>
  );
};
