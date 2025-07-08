
import { useState } from 'react';
import { motion } from 'framer-motion';
import { Search, UserPlus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

interface AddFriendModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUserId: string;
}

interface User {
  id: string;
  username: string;
  avatar_url: string | null;
}

export const AddFriendModal = ({ isOpen, onClose, currentUserId }: AddFriendModalProps) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, username, avatar_url')
        .ilike('username', `%${searchQuery}%`)
        .neq('id', currentUserId)
        .limit(10);

      if (error) throw error;
      setSearchResults(data || []);
    } catch (error: any) {
      console.error('Search error:', error);
      toast({
        variant: "destructive",
        title: "Search failed",
        description: error.message,
      });
    } finally {
      setLoading(false);
    }
  };

  const sendFriendRequest = async (userId: string) => {
    try {
      console.log('Sending friend request from', currentUserId, 'to', userId);
      
      // Use fetch API to directly insert into friend_requests table
      const response = await fetch(`https://rvwepyxwelddwkgoaerz.supabase.co/rest/v1/friend_requests`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJ2d2VweXh3ZWxkZHdrZ29hZXJ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTE4MjA2MjMsImV4cCI6MjA2NzM5NjYyM30.cb2pF4Ni9pIoXuWvSEepokw_EAXSECewDen4xG3eHVw',
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
          'Prefer': 'return=minimal'
        },
        body: JSON.stringify({
          requester_id: currentUserId,
          requested_id: userId,
          status: 'pending'
        })
      });

      if (!response.ok) {
        const errorData = await response.text();
        console.error('Friend request API error:', errorData);
        throw new Error(`Failed to send friend request: ${response.status}`);
      }

      console.log('Friend request sent successfully');
      toast({
        title: "Friend request sent!",
        description: "Your friend request has been sent successfully.",
      });
    } catch (error: any) {
      console.error('Failed to send friend request:', error);
      toast({
        variant: "destructive",
        title: "Failed to send request",
        description: error.message || "An error occurred while sending the friend request.",
      });
    }
  };

  if (!isOpen) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        className="bg-black/20 backdrop-blur-sm border border-white/10 rounded-2xl p-6 w-full max-w-md"
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold text-white">Add Friends</h2>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="text-white hover:bg-white/10"
          >
            <X size={20} />
          </Button>
        </div>

        <div className="space-y-4">
          <div className="flex gap-2">
            <Input
              placeholder="Search by username..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
              className="glass border-white/20 text-white placeholder:text-white/50"
            />
            <Button
              onClick={handleSearch}
              disabled={loading}
              className="bg-hike-purple-500 hover:bg-hike-purple-600"
            >
              <Search size={16} />
            </Button>
          </div>

          <div className="space-y-2 max-h-60 overflow-y-auto">
            {searchResults.map((user) => (
              <div
                key={user.id}
                className="flex items-center justify-between p-3 rounded-xl bg-white/5 hover:bg-white/10 transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <Avatar className="w-10 h-10">
                    <AvatarImage src={user.avatar_url || ''} alt={user.username || ''} />
                    <AvatarFallback className="bg-gradient-to-r from-hike-purple-400 to-hike-pink-400 text-white">
                      {user.username?.charAt(0) || 'U'}
                    </AvatarFallback>
                  </Avatar>
                  <span className="text-white font-medium">{user.username}</span>
                </div>
                <Button
                  size="sm"
                  onClick={() => sendFriendRequest(user.id)}
                  className="bg-hike-purple-500 hover:bg-hike-purple-600"
                >
                  <UserPlus size={14} className="mr-1" />
                  Add
                </Button>
              </div>
            ))}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};
