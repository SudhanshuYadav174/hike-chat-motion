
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
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const fetchMessages = async () => {
    try {
      console.log('Fetching messages for conversation:', chatId);
      
      // Use fetch API to get messages
      const response = await fetch(`https://rvwepyxwelddwkgoaerz.supabase.co/rest/v1/messages?conversation_id=eq.${chatId}&select=*,profiles!messages_sender_id_fkey(username,avatar_url)&order=created_at.asc`, {
        headers: {
          'apikey': 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJ2d2VweXh3ZWxkZHdrZ29hZXJ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTE4MjA2MjMsImV4cCI6MjA2NzM5NjYyM30.cb2pF4Ni9pIoXuWvSEepokw_EAXSECewDen4xG3eHVw',
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        }
      });

      if (response.ok) {
        const data = await response.json();
        console.log('Fetched messages:', data);
        setMessages(data || []);
      } else {
        console.error('Messages fetch error:', response.status);
        setMessages([]);
      }
    } catch (error: any) {
      console.error('Failed to load messages:', error);
      setMessages([]);
    }
  };

  const fetchChatUser = async () => {
    try {
      console.log('Fetching chat user for conversation:', chatId);
      
      // Use fetch API to get conversation participants
      const response = await fetch(`https://rvwepyxwelddwkgoaerz.supabase.co/rest/v1/conversation_participants?conversation_id=eq.${chatId}&user_id=neq.${currentUserId}&select=user_id,profiles!conversation_participants_user_id_fkey(username,avatar_url)`, {
        headers: {
          'apikey': 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJ2d2VweXh3ZWxkZHdrZ29hZXJ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTE4MjA2MjMsImV4cCI6MjA2NzM5NjYyM30.cb2pF4Ni9pIoXuWvSEepokw_EAXSECewDen4xG3eHVw',
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        }
      });

      if (response.ok) {
        const participants = await response.json();
        console.log('Fetched participants:', participants);
        
        if (participants && participants.length > 0) {
          const otherUser = participants[0];
          setChatUser({
            username: otherUser.profiles?.username || 'Unknown User',
            avatar_url: otherUser.profiles?.avatar_url || null,
            online: Math.random() > 0.5, // Random online status for demo
          });
        } else {
          setChatUser({
            username: 'Demo User',
            avatar_url: null,
            online: true,
          });
        }
      } else {
        console.error('Participants fetch error:', response.status);
        setChatUser({
          username: 'Demo User',
          avatar_url: null,
          online: true,
        });
      }
    } catch (error: any) {
      console.error('Failed to fetch chat user:', error);
      setChatUser({
        username: 'Demo User',
        avatar_url: null,
        online: true,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSendMessage = async () => {
    if (!newMessage.trim()) return;

    try {
      console.log('Sending message:', newMessage);
      
      // Use fetch API to send message
      const response = await fetch(`https://rvwepyxwelddwkgoaerz.supabase.co/rest/v1/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJ2d2VweXh3ZWxkZHdrZ29hZXJ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTE4MjA2MjMsImV4cCI6MjA2NzM5NjYyM30.cb2pF4Ni9pIoXuWvSEepokw_EAXSECewDen4xG3eHVw',
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
          'Prefer': 'return=minimal'
        },
        body: JSON.stringify({
          conversation_id: chatId,
          sender_id: currentUserId,
          content: newMessage,
          message_type: 'text',
        })
      });

      if (response.ok) {
        setNewMessage('');
        console.log('Message sent successfully');
        // Refresh messages to show the new one
        fetchMessages();
      } else {
        const errorData = await response.text();
        console.error('Send message error:', errorData);
        throw new Error(`Failed to send message: ${response.status}`);
      }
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

      // Use fetch API to send file message
      const response = await fetch(`https://rvwepyxwelddwkgoaerz.supabase.co/rest/v1/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJ2d2VweXh3ZWxkZHdrZ29hZXJ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTE4MjA2MjMsImV4cCI6MjA2NzM5NjYyM30.cb2pF4Ni9pIoXuWvSEepokw_EAXSECewDen4xG3eHVw',
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
          'Prefer': 'return=minimal'
        },
        body: JSON.stringify({
          conversation_id: chatId,
          sender_id: currentUserId,
          content: file.name,
          message_type: messageType,
          file_url: publicUrl,
          file_name: file.name,
          file_size: file.size,
        })
      });

      if (response.ok) {
        console.log('File message sent successfully');
        toast({
          title: "File uploaded",
          description: "Your file has been shared successfully.",
        });
        fetchMessages();
      } else {
        throw new Error(`Failed to send file message: ${response.status}`);
      }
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
      fetchMessages();
      fetchChatUser();

      // Set up real-time subscription for messages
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

      // Set up polling as fallback for real-time updates
      const interval = setInterval(() => {
        fetchMessages();
      }, 3000); // Poll every 3 seconds

      return () => {
        console.log('Cleaning up real-time subscription');
        channel.unsubscribe();
        clearInterval(interval);
      };
    }
  }, [chatId]);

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

  return (
    <div className="h-full flex flex-col bg-black/20 backdrop-blur-sm">
      {/* Header */}
      {chatUser && (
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
      )}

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
          >
            <Paperclip size={20} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="text-white/70 hover:text-white hover:bg-white/10"
            onClick={() => fileInputRef.current?.click()}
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
