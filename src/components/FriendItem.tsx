
import { motion } from 'framer-motion';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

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
  delay: number;
}

export const FriendItem = ({ friend, isSelected, onStartConversation, delay }: FriendItemProps) => {
  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20 }}
      transition={{ duration: 0.3, delay }}
      className={`p-3 rounded-xl cursor-pointer transition-all duration-200 hover:bg-white/10 ${
        isSelected ? 'bg-hike-purple-500/30 border border-hike-purple-400/50' : ''
      }`}
      onClick={() => onStartConversation(friend.user_id, friend.conversation_id)}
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
  );
};
