
import { motion } from 'framer-motion';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Download, FileText, Reply } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MessageActions } from './MessageActions';

interface Message {
  id: string;
  text: string;
  sender: 'me' | 'other';
  timestamp: string;
  avatar?: string | null;
  messageType?: string;
  fileUrl?: string;
  fileName?: string;
  replyTo?: {
    id: string;
    text: string;
  };
}

interface MessageBubbleProps {
  message: Message;
  delay?: number;
  onReply?: (messageId: string) => void;
  onDelete?: (messageId: string) => void;
}

export const MessageBubble = ({ message, delay = 0, onReply, onDelete }: MessageBubbleProps) => {
  const isMe = message.sender === 'me';

  const handleDownload = (url: string, filename: string) => {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const renderMessageContent = () => {
    if (message.messageType === 'image' && message.fileUrl) {
      return (
        <div className="space-y-2">
          <img
            src={message.fileUrl}
            alt={message.fileName || 'Shared image'}
            className="max-w-[200px] sm:max-w-xs rounded-lg cursor-pointer"
            onClick={() => window.open(message.fileUrl, '_blank')}
          />
          {message.text && <p className="text-xs sm:text-sm leading-relaxed">{message.text}</p>}
        </div>
      );
    }

    if (message.messageType === 'file' && message.fileUrl) {
      return (
        <div className="space-y-2">
          <div className="flex items-center space-x-2 p-2 bg-white/10 rounded-lg">
            <FileText size={16} className="text-white/70 sm:w-5 sm:h-5" />
            <div className="flex-1 min-w-0">
              <p className="text-xs sm:text-sm font-medium text-white truncate">{message.fileName || 'File'}</p>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => handleDownload(message.fileUrl!, message.fileName || 'file')}
              className="text-white/70 hover:text-white hover:bg-white/10 h-6 w-6 sm:h-8 sm:w-8"
            >
              <Download size={12} className="sm:w-4 sm:h-4" />
            </Button>
          </div>
          {message.text !== message.fileName && message.text && (
            <p className="text-xs sm:text-sm leading-relaxed">{message.text}</p>
          )}
        </div>
      );
    }

    return <p className="text-xs sm:text-sm leading-relaxed break-words">{message.text}</p>;
  };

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
      className={`group flex items-end space-x-2 ${isMe ? 'flex-row-reverse space-x-reverse' : ''}`}
    >
      {!isMe && message.avatar && (
        <Avatar className="w-6 h-6 sm:w-8 sm:h-8 mb-1 shrink-0">
          <AvatarImage src={message.avatar} alt="User" />
          <AvatarFallback className="bg-gradient-to-r from-hike-purple-400 to-hike-pink-400 text-white text-xs">
            U
          </AvatarFallback>
        </Avatar>
      )}
      
      <div className={`max-w-[280px] sm:max-w-xs lg:max-w-md ${isMe ? 'ml-auto' : 'mr-auto'}`}>
        {/* Reply indicator */}
        {message.replyTo && (
          <div className={`mb-1 text-xs ${isMe ? 'text-right' : 'text-left'}`}>
            <div className="inline-flex items-center space-x-1 text-white/50 bg-white/10 rounded px-2 py-1 max-w-full">
              <Reply size={10} className="shrink-0" />
              <span className="truncate text-xs">{message.replyTo.text.substring(0, 30)}...</span>
            </div>
          </div>
        )}

        <div className="flex items-start space-x-2">
          <motion.div
            className={`chat-bubble ${
              isMe ? 'chat-bubble-sent' : 'chat-bubble-received'
            }`}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            {renderMessageContent()}
          </motion.div>

          {/* Message Actions */}
          {(onReply || onDelete) && (
            <MessageActions
              messageId={message.id}
              isOwnMessage={isMe}
              onReply={onReply || (() => {})}
              onDelete={onDelete || (() => {})}
              messageText={message.text}
            />
          )}
        </div>

        <div className={`text-xs text-white/50 mt-1 ${isMe ? 'text-right' : 'text-left'}`}>
          {message.timestamp}
        </div>
      </div>
    </motion.div>
  );
};
