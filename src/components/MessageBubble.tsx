
import { motion } from 'framer-motion';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

interface Message {
  id: string;
  text: string;
  sender: 'me' | 'other';
  timestamp: string;
  avatar?: string;
}

interface MessageBubbleProps {
  message: Message;
  delay?: number;
}

export const MessageBubble = ({ message, delay = 0 }: MessageBubbleProps) => {
  const isMe = message.sender === 'me';

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.8 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ 
        duration: 0.4, 
        delay,
        type: "spring",
        stiffness: 100
      }}
      className={`flex items-end space-x-2 ${isMe ? 'flex-row-reverse space-x-reverse' : ''}`}
    >
      {!isMe && message.avatar && (
        <Avatar className="w-8 h-8 mb-1">
          <AvatarImage src={message.avatar} alt="User" />
          <AvatarFallback className="bg-gradient-to-r from-hike-purple-400 to-hike-pink-400 text-white text-xs">
            U
          </AvatarFallback>
        </Avatar>
      )}
      
      <div className={`max-w-xs lg:max-w-md ${isMe ? 'ml-auto' : 'mr-auto'}`}>
        <motion.div
          className={`chat-bubble ${
            isMe ? 'chat-bubble-sent' : 'chat-bubble-received'
          }`}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
        >
          <p className="text-sm leading-relaxed">{message.text}</p>
        </motion.div>
        <div className={`text-xs text-white/50 mt-1 ${isMe ? 'text-right' : 'text-left'}`}>
          {message.timestamp}
        </div>
      </div>
    </motion.div>
  );
};
