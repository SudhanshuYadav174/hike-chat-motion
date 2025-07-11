
import { motion } from 'framer-motion';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { UserActionsMenu } from './UserActionsMenu';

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

interface FriendItemProps {
  friend: Friend;
  isSelected: boolean;
  onStartConversation: (friendUserId: string, existingConversationId?: string) => void;
  onFriendRemoved?: () => void;
  currentUserId: string;
  delay?: number;
}

export const FriendItem = ({ friend, isSelected, onStartConversation, onFriendRemoved, currentUserId, delay = 0 }: FriendItemProps) => {
  const handleClick = () => {
    onStartConversation(friend.user_id, friend.conversation_id);
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.3, delay }}
      className={`p-3 rounded-lg cursor-pointer transition-all duration-200 border ${
        isSelected
          ? 'bg-gradient-to-r from-hike-purple-500/20 to-hike-pink-500/20 border-hike-purple-400/50'
          : 'glass border-white/10 hover:bg-white/10'
      }`}
    >
      <div className="flex items-center space-x-3">
        <div className="relative" onClick={handleClick}>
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
        
        <div className="flex-1 min-w-0" onClick={handleClick}>
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-white truncate">{friend.username}</h3>
            <span className="text-xs text-white/50">{friend.timestamp}</span>
          </div>
          <p className="text-sm text-white/70 truncate mt-1">
            {friend.lastMessage || 'Click to start chatting'}
          </p>
        </div>

        <UserActionsMenu
          friendUserId={friend.user_id}
          friendUsername={friend.username}
          currentUserId={currentUserId}
          onFriendRemoved={onFriendRemoved}
        />
      </div>
    </motion.div>
  );
};
