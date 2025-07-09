
import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, Paperclip, Image, Smile, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { MessageBubble } from './MessageBubble';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

interface ChatWindowProps {
  chatId: string;
  currentUserId: string;
}

interface Message {
  id: string;
  content: string;
  sender_id: string;
  message_type: string;
  file_url?: string;
  file_name?: string;
  created_at: string;
  profiles: {
    username: string;
    avatar_url: string | null;
  };
}

interface ChatUser {
  username: string;
  avatar_url: string | null;
  online: boolean;
}

export const ChatWindow = ({ chatId, currentUserId }: ChatWindowProps) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [chatUser, setChatUser] = useState<ChatUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  // Check if chatId is a valid UUID
  const isValidUUID = (id: string) => {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    return uuidRegex.test(id);
  };

  const fetchMessages = async () => {
    if (!isValidUUID(chatId)) {
      console.log('Invalid chat ID, skipping message fetch:', chatId);
      setMessages([]);
      return;
    }

    try {
      console.log('Fetching messages for conversation:', chatId);
      
      const { data, error } = await supabase
        .from('messages')
        .select(`
          *,
          profiles!messages_sender_id_fkey(username, avatar_url)
        `)
        .eq('conversation_id', chatId)
        .order('created_at', { ascending: true });

      if (error) {
        console.error('Messages fetch error:', error);
        setMessages([]);
        return;
      }
      
      console.log('Fetched messages:', data);
      setMessages(data || []);
    } catch (error: any) {
      console.error('Failed to load messages:', error);
      setMessages([]);
    }
  };

  const fetchChatUser = async () => {
    if (!isValidUUID(chatId)) {
      console.log('Invalid chat ID, setting default chat user:', chatId);
      // Extract the other user ID from demo conversation ID
      if (chatId.startsWith('demo-')) {
        const parts = chatId.split('-');
        const otherUserId = parts.find(part => part !== currentUserId && isValidUUID(part));
        
        if (otherUserId) {
          try {
            const { data: profile, error } = await supabase
              .from('profiles')
              .select('username, avatar_url')
              .eq('id', otherUserId)
              .single();

            if (profile && !error) {
              setChatUser({
                username: profile.username || 'Unknown User',
                avatar_url: profile.avatar_url || null,
                online: Math.random() > 0.5,
              });
              setLoading(false);
              return;
            }
          } catch (error) {
            console.error('Failed to fetch user profile:', error);
          }
        }
      }
      
      setChatUser({
        username: 'Unknown User',
        avatar_url: null,
        online: false,
      });
      setLoading(false);
      return;
    }

    try {
      console.log('Fetching chat user for conversation:', chatId);
      
      // First get all participants in this conversation
      const { data: participants, error } = await supabase
        .from('conversation_participants')
        .select(`
          user_id,
          profiles!conversation_participants_user_id_fkey(username, avatar_url)
        `)
        .eq('conversation_id', chatId);

      if (error) {
        console.error('Participants fetch error:', error);
        setError('Failed to load chat participants');
        setLoading(false);
        return;
      }

      console.log('Fetched participants:', participants);
      
      // Find the other user (not the current user)
      const otherParticipant = participants?.find(p => p.user_id !== currentUserId);
      
      if (otherParticipant && otherParticipant.profiles) {
        setChatUser({
          username: otherParticipant.profiles.username || 'Unknown User',
          avatar_url: otherParticipant.profiles.avatar_url || null,
          online: Math.random() > 0.5, // Random online status for demo
        });
      } else {
        setError('Chat participant not found');
      }
    } catch (error: any) {
      console.error('Failed to fetch chat user:', error);
      setError('Failed to load chat user');
    } finally {
      setLoading(false);
    }
  };

  const handleSendMessage = async () => {
    if (!newMessage.trim()) return;

    // For demo conversations, show a message that they need to create a real conversation
    if (!isValidUUID(chatId)) {
      toast({
        variant: "destructive",
        title: "Cannot send message",
        description: "Please create a proper conversation first.",
      });
      return;
    }

    try {
      console.log('Sending message:', newMessage);
      
      const { error } = await supabase
        .from('messages')
        .insert({
          conversation_id: chatId,
          sender_id: currentUserId,
          content: newMessage,
          message_type: 'text',
        });

      if (error) {
        console.error('Send message error:', error);
        throw error;
      }

      setNewMessage('');
      console.log('Message sent successfully');
      // Message will be added via real-time subscription
    } catch (error: any) {
      console.error('Failed to send message:', error);
      toast({
        variant: "destructive",
        title: "Failed to send message",
        description: error.message,
      });
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!isValidUUID(chatId)) {
      toast({
        variant: "destructive",
        title: "Cannot upload file",
        description: "Please create a proper conversation first.",
      });
      return;
    }

    try {
      console.log('Uploading file:', file.name);
      const fileExt = file.name.split('.').pop();
      const fileName = `${Math.random()}.${fileExt}`;
      const filePath = `${currentUserId}/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('chat-files')
        .upload(filePath, file);

      if (uploadError) {
        console.error('File upload error:', uploadError);
        throw uploadError;
      }

      const { data: { publicUrl } } = supabase.storage
        .from('chat-files')
        .getPublicUrl(filePath);

      console.log('File uploaded, public URL:', publicUrl);

      const messageType = file.type.startsWith('image/') ? 'image' : 'file';

      const { error } = await supabase
        .from('messages')
        .insert({
          conversation_id: chatId,
          sender_id: currentUserId,
          content: file.name,
          message_type: messageType,
          file_url: publicUrl,
          file_name: file.name,
        });

      if (error) {
        throw error;
      }

      console.log('File message sent successfully');
      toast({
        title: "File uploaded",
        description: "Your file has been shared successfully.",
      });
    } catch (error: any) {
      console.error('File upload failed:', error);
      toast({
        variant: "destructive",
        title: "Upload failed",
        description: error.message,
      });
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  useEffect(() => {
    if (chatId) {
      console.log('Setting up chat for conversation:', chatId);
      setError(null);
      fetchMessages();
      fetchChatUser();

      // Only set up real-time subscription for valid UUIDs
      if (isValidUUID(chatId)) {
        const channel = supabase
          .channel(`messages-${chatId}`)
          .on(
            'postgres_changes',
            {
              event: 'INSERT',
              schema: 'public',
              table: 'messages',
              filter: `conversation_id=eq.${chatId}`,
            },
            (payload) => {
              console.log('Real-time message received:', payload);
              fetchMessages(); // Refresh messages when new one arrives
            }
          )
          .subscribe();

        console.log('Real-time subscription set up');

        return () => {
          console.log('Cleaning up real-time subscription');
          channel.unsubscribe();
        };
      }
    }
  }, [chatId, currentUserId]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-white">Loading...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-white text-center">
          <p className="text-red-400 mb-2">{error}</p>
          <p className="text-sm text-white/70">Please try selecting the conversation again</p>
        </div>
      </div>
    );
  }

  if (!chatUser) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-white text-center">
          <p className="text-red-400 mb-2">Chat user not found</p>
          <p className="text-sm text-white/70">Please try selecting the conversation again</p>
        </div>
      </div>
    );
  }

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
              <AvatarImage src={chatUser.avatar_url || ''} alt={chatUser.username} />
              <AvatarFallback className="bg-gradient-to-r from-hike-purple-400 to-hike-pink-400 text-white">
                {chatUser.username.charAt(0)}
              </AvatarFallback>
            </Avatar>
            <div className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-background ${
              chatUser.online ? 'bg-green-400' : 'bg-gray-400'
            }`} />
          </div>
          <div>
            <h2 className="font-semibold text-white">{chatUser.username}</h2>
            <p className="text-sm text-white/70">
              {chatUser.online ? 'Online' : 'Last seen recently'}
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
              message={{
                id: message.id,
                text: message.content,
                sender: message.sender_id === currentUserId ? 'me' : 'other',
                timestamp: new Date(message.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                avatar: message.profiles?.avatar_url,
                messageType: message.message_type,
                fileUrl: message.file_url,
                fileName: message.file_name,
              }}
              delay={index * 0.1}
            />
          ))}
        </AnimatePresence>
        
        {!isValidUUID(chatId) && (
          <div className="text-center py-4">
            <p className="text-white/70 text-sm">
              This is a preview. Create a proper conversation to send messages.
            </p>
          </div>
        )}
        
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
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            style={{ display: 'none' }}
          />
          <Button
            variant="ghost"
            size="icon"
            className="text-white/70 hover:text-white hover:bg-white/10"
            onClick={() => fileInputRef.current?.click()}
            disabled={!isValidUUID(chatId)}
          >
            <Paperclip size={20} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="text-white/70 hover:text-white hover:bg-white/10"
            onClick={() => fileInputRef.current?.click()}
            disabled={!isValidUUID(chatId)}
          >
            <Image size={20} />
          </Button>
          <div className="flex-1 relative">
            <Input
              placeholder={isValidUUID(chatId) ? "Type a message..." : "Create a conversation to start chatting..."}
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              onKeyPress={handleKeyPress}
              disabled={!isValidUUID(chatId)}
              className="glass border-white/20 text-white placeholder:text-white/50 focus:border-hike-purple-400 pr-12"
            />
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-1 top-1/2 transform -translate-y-1/2 text-white/70 hover:text-white"
              disabled={!isValidUUID(chatId)}
            >
              <Smile size={18} />
            </Button>
          </div>
          <motion.div whileTap={{ scale: 0.95 }}>
            <Button
              onClick={handleSendMessage}
              disabled={!newMessage.trim() || !isValidUUID(chatId)}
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
