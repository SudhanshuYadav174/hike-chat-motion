
import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, Paperclip, Image, Smile, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { MessageBubble } from './MessageBubble';

interface ChatWindowProps {
  chatId: string;
}

// Mock messages - replace with real data from Supabase
const mockMessages = [
  { id: '1', text: 'Hey! How are you doing today?', sender: 'other' as const, timestamp: '10:30 AM', avatar: 'https://images.unsplash.com/photo-1494790108755-2616c24ba21b?w=40&h=40&fit=crop&crop=face' },
  { id: '2', text: 'I\'m doing great! Just working on some exciting projects. How about you?', sender: 'me' as const, timestamp: '10:32 AM' },
  { id: '3', text: 'That sounds awesome! I\'d love to hear more about them sometime.', sender: 'other' as const, timestamp: '10:33 AM', avatar: 'https://images.unsplash.com/photo-1494790108755-2616c24ba21b?w=40&h=40&fit=crop&crop=face' },
  { id: '4', text: 'Absolutely! Let\'s catch up over coffee this weekend?', sender: 'me' as const, timestamp: '10:35 AM' },
];

const mockUser = {
  name: 'Alice Johnson',
  avatar: 'https://images.unsplash.com/photo-1494790108755-2616c24ba21b?w=50&h=50&fit=crop&crop=face',
  online: true
};

export const ChatWindow = ({ chatId }: ChatWindowProps) => {
  const [messages, setMessages] = useState(mockMessages);
  const [newMessage, setNewMessage] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSendMessage = () => {
    if (newMessage.trim()) {
      const message = {
        id: Date.now().toString(),
        text: newMessage,
        sender: 'me' as const,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      
      setMessages(prev => [...prev, message]);
      setNewMessage('');
      
      // Simulate typing indicator and response
      setIsTyping(true);
      setTimeout(() => {
        setIsTyping(false);
        const response = {
          id: (Date.now() + 1).toString(),
          text: 'Thanks for your message! This is a demo response.',
          sender: 'other' as const,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          avatar: mockUser.avatar
        };
        setMessages(prev => [...prev, response]);
      }, 2000);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  return (
    <div className="h-full flex flex-col bg-black/20 backdrop-blur-sm">
      {/* Header */}
      <motion.div 
        className="p-4 border-b border-white/10 glass"
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        <div className="flex items-center space-x-3">
          <div className="relative">
            <Avatar className="w-12 h-12">
              <AvatarImage src={mockUser.avatar} alt={mockUser.name} />
              <AvatarFallback className="bg-gradient-to-r from-hike-purple-400 to-hike-pink-400 text-white">
                {mockUser.name.charAt(0)}
              </AvatarFallback>
            </Avatar>
            <div className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-background ${
              mockUser.online ? 'bg-green-400' : 'bg-gray-400'
            }`} />
          </div>
          <div>
            <h2 className="font-semibold text-white">{mockUser.name}</h2>
            <p className="text-sm text-white/70">
              {mockUser.online ? 'Online' : 'Last seen 2 hours ago'}
            </p>
          </div>
        </div>
      </motion.div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <AnimatePresence>
          {messages.map((message, index) => (
            <MessageBubble
              key={message.id}
              message={message}
              delay={index * 0.1}
            />
          ))}
        </AnimatePresence>
        
        {/* Typing Indicator */}
        <AnimatePresence>
          {isTyping && (
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              className="flex items-center space-x-2"
            >
              <Avatar className="w-8 h-8">
                <AvatarImage src={mockUser.avatar} alt={mockUser.name} />
                <AvatarFallback className="bg-gradient-to-r from-hike-purple-400 to-hike-pink-400 text-white text-xs">
                  {mockUser.name.charAt(0)}
                </AvatarFallback>
              </Avatar>
              <div className="bg-white/10 glass px-4 py-2 rounded-2xl rounded-bl-sm">
                <div className="flex space-x-1">
                  <div className="w-2 h-2 bg-white/50 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                  <div className="w-2 h-2 bg-white/50 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                  <div className="w-2 h-2 bg-white/50 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        
        <div ref={messagesEndRef} />
      </div>

      {/* Message Input */}
      <motion.div 
        className="p-4 border-t border-white/10 glass"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.2 }}
      >
        <div className="flex items-center space-x-2">
          <Button
            variant="ghost"
            size="icon"
            className="text-white/70 hover:text-white hover:bg-white/10"
          >
            <Paperclip size={20} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="text-white/70 hover:text-white hover:bg-white/10"
          >
            <Image size={20} />
          </Button>
          <div className="flex-1 relative">
            <Input
              placeholder="Type a message..."
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              onKeyPress={handleKeyPress}
              className="glass border-white/20 text-white placeholder:text-white/50 focus:border-hike-purple-400 pr-12"
            />
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-1 top-1/2 transform -translate-y-1/2 text-white/70 hover:text-white"
            >
              <Smile size={18} />
            </Button>
          </div>
          <motion.div whileTap={{ scale: 0.95 }}>
            <Button
              onClick={handleSendMessage}
              disabled={!newMessage.trim()}
              className="bg-gradient-to-r from-hike-purple-500 to-hike-pink-500 hover:from-hike-purple-600 hover:to-hike-pink-600 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Send size={18} />
            </Button>
          </motion.div>
        </div>
      </motion.div>
    </div>
  );
};
