import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, User, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { MessageBubble } from './MessageBubble';
import { EmojiPicker } from './EmojiPicker';
import { FileUploadButton } from './FileUploadButton';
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
  reply_to?: string;
  deleted_at?: string;
  profiles: {
    username: string;
    avatar_url: string | null;
  };
  reply_message?: {
    id: string;
    content: string;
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
  const [replyingTo, setReplyingTo] = useState<{ id: string; text: string } | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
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
      
      // First, fetch all messages for this conversation
      const { data: messagesData, error: messagesError } = await supabase
        .from('messages')
        .select(`
          *,
          profiles!messages_sender_id_fkey(username, avatar_url)
        `)
        .eq('conversation_id', chatId)
        .is('deleted_at', null)
        .order('created_at', { ascending: true });

      if (messagesError) {
        console.error('Messages fetch error:', messagesError);
        setMessages([]);
        return;
      }
      
      console.log('Fetched messages:', messagesData);
      
      // Transform the data and handle reply messages
      const transformedMessages: Message[] = messagesData?.map(msg => {
        let replyMessage: { id: string; content: string; } | undefined;
        
        // If this message is a reply, find the original message
        if (msg.reply_to) {
          const originalMessage = messagesData.find(m => m.id === msg.reply_to);
          if (originalMessage) {
            replyMessage = {
              id: originalMessage.id,
              content: originalMessage.content,
            };
          }
        }

        return {
          id: msg.id,
          content: msg.content,
          sender_id: msg.sender_id,
          message_type: msg.message_type,
          file_url: msg.file_url || undefined,
          file_name: msg.file_name || undefined,
          created_at: msg.created_at,
          reply_to: msg.reply_to || undefined,
          deleted_at: msg.deleted_at || undefined,
          profiles: {
            username: msg.profiles?.username || 'Unknown User',
            avatar_url: msg.profiles?.avatar_url || null,
          },
          reply_message: replyMessage
        };
      }) || [];
      
      setMessages(transformedMessages);
    } catch (error: any) {
      console.error('Failed to load messages:', error);
      setMessages([]);
    }
  };

  const fetchChatUser = async () => {
    if (!isValidUUID(chatId)) {
      console.log('Invalid chat ID, setting default chat user:', chatId);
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
        setError(null);
      } else {
        console.error('Other participant not found or missing profile');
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

    // Only allow sending messages for valid conversation IDs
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
      
      const messageData: any = {
        conversation_id: chatId,
        sender_id: currentUserId,
        content: newMessage,
        message_type: 'text',
      };

      if (replyingTo) {
        messageData.reply_to = replyingTo.id;
      }

      const { error } = await supabase
        .from('messages')
        .insert(messageData);

      if (error) {
        console.error('Send message error:', error);
        throw error;
      }

      setNewMessage('');
      setReplyingTo(null);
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

  const handleFileUploaded = async (fileUrl: string, fileName: string, fileType: 'image' | 'file') => {
    if (!isValidUUID(chatId)) {
      toast({
        variant: "destructive",
        title: "Cannot send file",
        description: "Please create a proper conversation first.",
      });
      return;
    }

    try {
      const { error } = await supabase
        .from('messages')
        .insert({
          conversation_id: chatId,
          sender_id: currentUserId,
          content: fileName,
          message_type: fileType,
          file_url: fileUrl,
          file_name: fileName,
        });

      if (error) throw error;

      console.log('File message sent successfully');
    } catch (error: any) {
      console.error('Failed to send file message:', error);
      toast({
        variant: "destructive",
        title: "Failed to send file",
        description: error.message,
      });
    }
  };

  const handleEmojiSelect = (emoji: string) => {
    setNewMessage(prev => prev + emoji);
  };

  const handleReply = (messageId: string) => {
    const message = messages.find(m => m.id === messageId);
    if (message) {
      setReplyingTo({
        id: messageId,
        text: message.content,
      });
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    try {
      const { error } = await supabase
        .from('messages')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', messageId);

      if (error) throw error;

      // Remove message from local state
      setMessages(prev => prev.filter(m => m.id !== messageId));
      
      toast({
        title: "Message deleted",
        description: "The message has been deleted successfully.",
      });
    } catch (error: any) {
      console.error('Failed to delete message:', error);
      toast({
        variant: "destructive",
        title: "Failed to delete message",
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
        console.log('Setting up real-time subscription for chat:', chatId);
        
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
            async (payload) => {
              console.log('Real-time INSERT received:', payload);
              
              // Fetch the complete message with profile data
              const { data: newMessageData, error } = await supabase
                .from('messages')
                .select(`
                  *,
                  profiles!messages_sender_id_fkey(username, avatar_url)
                `)
                .eq('id', payload.new.id)
                .single();

              if (!error && newMessageData) {
                const transformedMessage: Message = {
                  id: newMessageData.id,
                  content: newMessageData.content,
                  sender_id: newMessageData.sender_id,
                  message_type: newMessageData.message_type,
                  file_url: newMessageData.file_url || undefined,
                  file_name: newMessageData.file_name || undefined,
                  created_at: newMessageData.created_at,
                  reply_to: newMessageData.reply_to || undefined,
                  deleted_at: newMessageData.deleted_at || undefined,
                  profiles: {
                    username: newMessageData.profiles?.username || 'Unknown User',
                    avatar_url: newMessageData.profiles?.avatar_url || null,
                  },
                };

                // Handle reply message
                if (newMessageData.reply_to) {
                  setMessages(currentMessages => {
                    const originalMessage = currentMessages.find(m => m.id === newMessageData.reply_to);
                    if (originalMessage) {
                      transformedMessage.reply_message = {
                        id: originalMessage.id,
                        content: originalMessage.content,
                      };
                    }
                    return [...currentMessages, transformedMessage];
                  });
                } else {
                  setMessages(currentMessages => [...currentMessages, transformedMessage]);
                }
              }
            }
          )
          .on(
            'postgres_changes',
            {
              event: 'UPDATE',
              schema: 'public',
              table: 'messages',
              filter: `conversation_id=eq.${chatId}`,
            },
            (payload) => {
              console.log('Real-time UPDATE received:', payload);
              
              // Handle message updates (like deletions)
              if (payload.new.deleted_at) {
                setMessages(currentMessages => 
                  currentMessages.filter(m => m.id !== payload.new.id)
                );
              }
            }
          )
          .subscribe((status) => {
            console.log('Real-time subscription status:', status);
          });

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
      {/* Header - Improved responsive design */}
      <motion.div 
        className="p-3 sm:p-4 border-b border-white/10 glass"
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        <div className="flex items-center space-x-3">
          <div className="relative">
            <Avatar className="w-10 h-10 sm:w-12 sm:h-12">
              <AvatarImage src={chatUser.avatar_url || ''} alt={chatUser.username} />
              <AvatarFallback className="bg-gradient-to-r from-hike-purple-400 to-hike-pink-400 text-white text-sm">
                {chatUser.username.charAt(0)}
              </AvatarFallback>
            </Avatar>
            <div className={`absolute -bottom-1 -right-1 w-3 h-3 sm:w-4 sm:h-4 rounded-full border-2 border-background ${
              chatUser.online ? 'bg-green-400' : 'bg-gray-400'
            }`} />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold text-white text-sm sm:text-base truncate">{chatUser.username}</h2>
            <p className="text-xs sm:text-sm text-white/70">
              {chatUser.online ? 'Online' : 'Last seen recently'}
            </p>
          </div>
        </div>
      </motion.div>

      {/* Reply Bar - Improved responsive design */}
      <AnimatePresence>
        {replyingTo && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="px-3 sm:px-4 py-2 bg-white/5 border-b border-white/10 flex items-center justify-between"
          >
            <div className="flex items-center space-x-2 text-xs sm:text-sm text-white/70 min-w-0 flex-1">
              <span className="shrink-0">Replying to:</span>
              <span className="font-medium truncate">{replyingTo.text.substring(0, 50)}...</span>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setReplyingTo(null)}
              className="w-6 h-6 text-white/50 hover:text-white shrink-0"
            >
              <X size={14} />
            </Button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Messages - Improved responsive padding */}
      <div className="flex-1 overflow-y-auto p-2 sm:p-4 space-y-3 sm:space-y-4">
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
                replyTo: message.reply_message ? {
                  id: message.reply_message.id,
                  text: message.reply_message.content,
                } : undefined,
              }}
              delay={index * 0.1}
              onReply={handleReply}
              onDelete={handleDeleteMessage}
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

      {/* Message Input - Improved responsive design */}
      <motion.div 
        className="p-2 sm:p-4 border-t border-white/10 glass"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.2 }}
      >
        <div className="flex items-center space-x-2">
          <FileUploadButton
            onFileUploaded={handleFileUploaded}
            disabled={!isValidUUID(chatId)}
          />

          <div className="flex-1 relative">
            <Input
              placeholder={isValidUUID(chatId) ? "Type a message..." : "Create a conversation to start chatting..."}
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              onKeyPress={handleKeyPress}
              disabled={!isValidUUID(chatId)}
              className="glass border-white/20 text-white placeholder:text-white/50 focus:border-hike-purple-400 pr-12 text-sm sm:text-base"
            />
            <div className="absolute right-1 top-1/2 transform -translate-y-1/2">
              <EmojiPicker onEmojiSelect={handleEmojiSelect} />
            </div>
          </div>

          <motion.div whileTap={{ scale: 0.95 }}>
            <Button
              onClick={handleSendMessage}
              disabled={!newMessage.trim() || !isValidUUID(chatId)}
              className="bg-gradient-to-r from-hike-purple-500 to-hike-pink-500 hover:from-hike-purple-600 hover:to-hike-pink-600 disabled:opacity-50 disabled:cursor-not-allowed w-10 h-10 sm:w-auto sm:h-auto sm:px-4"
            >
              <Send size={16} className="sm:w-[18px] sm:h-[18px]" />
            </Button>
          </motion.div>
        </div>
      </motion.div>
    </div>
  );
};
