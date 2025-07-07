
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, X, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

interface FriendRequestsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUserId: string;
}

interface FriendRequest {
  id: string;
  requester_id: string;
  requested_id: string;
  status: string;
  created_at: string;
  profiles: {
    username: string;
    avatar_url: string | null;
  };
}

export const FriendRequestsModal = ({ isOpen, onClose, currentUserId }: FriendRequestsModalProps) => {
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  const fetchFriendRequests = async () => {
    setLoading(true);
    try {
      console.log('Fetching friend requests for user:', currentUserId);
      const { data, error } = await (supabase as any)
        .from('friend_requests')
        .select(`
          id,
          requester_id,
          requested_id,
          status,
          created_at,
          profiles!friend_requests_requester_id_fkey (
            username,
            avatar_url
          )
        `)
        .eq('requested_id', currentUserId)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Friend requests fetch error:', error);
        // Fallback to empty array if table doesn't exist yet
        setFriendRequests([]);
        return;
      }
      
      console.log('Fetched friend requests:', data);
      setFriendRequests(data || []);
    } catch (error: any) {
      console.error('Failed to load requests:', error);
      setFriendRequests([]);
    } finally {
      setLoading(false);
    }
  };

  const handleFriendRequest = async (requestId: string, action: 'accepted' | 'rejected', requesterId: string) => {
    try {
      console.log('Handling friend request:', requestId, action);
      
      const { error: updateError } = await (supabase as any)
        .from('friend_requests')
        .update({ status: action, updated_at: new Date().toISOString() })
        .eq('id', requestId);

      if (updateError) {
        console.error('Update friend request error:', updateError);
        throw updateError;
      }

      if (action === 'accepted') {
        // Create friendship
        const user1Id = currentUserId < requesterId ? currentUserId : requesterId;
        const user2Id = currentUserId < requesterId ? requesterId : currentUserId;

        console.log('Creating friendship between:', user1Id, user2Id);
        
        const { error: friendshipError } = await (supabase as any)
          .from('friendships')
          .insert({
            user1_id: user1Id,
            user2_id: user2Id,
          });

        if (friendshipError) {
          console.error('Create friendship error:', friendshipError);
          throw friendshipError;
        }
      }

      toast({
        title: action === 'accepted' ? "Friend request accepted!" : "Friend request rejected",
        description: action === 'accepted' ? "You are now friends!" : "Request has been rejected.",
      });

      fetchFriendRequests();
    } catch (error: any) {
      console.error('Action failed:', error);
      toast({
        variant: "destructive",
        title: "Action failed",
        description: error.message,
      });
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchFriendRequests();
    }
  }, [isOpen]);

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
          <h2 className="text-xl font-bold text-white">Friend Requests</h2>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="text-white hover:bg-white/10"
          >
            <X size={20} />
          </Button>
        </div>

        <div className="space-y-3 max-h-60 overflow-y-auto">
          <AnimatePresence>
            {friendRequests.map((request) => (
              <motion.div
                key={request.id}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className="flex items-center justify-between p-3 rounded-xl bg-white/5 hover:bg-white/10 transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <Avatar className="w-10 h-10">
                    <AvatarImage src={request.profiles?.avatar_url || ''} alt={request.profiles?.username || 'User'} />
                    <AvatarFallback className="bg-gradient-to-r from-hike-purple-400 to-hike-pink-400 text-white">
                      {request.profiles?.username?.charAt(0) || 'U'}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="text-white font-medium">{request.profiles?.username || 'Unknown User'}</p>
                    <p className="text-white/50 text-sm">wants to be friends</p>
                  </div>
                </div>
                <div className="flex space-x-2">
                  <Button
                    size="sm"
                    onClick={() => handleFriendRequest(request.id, 'accepted', request.requester_id)}
                    className="bg-green-500 hover:bg-green-600"
                  >
                    <Check size={14} />
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => handleFriendRequest(request.id, 'rejected', request.requester_id)}
                  >
                    <X size={14} />
                  </Button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
          
          {friendRequests.length === 0 && !loading && (
            <div className="text-center py-8">
              <Users className="mx-auto mb-2 text-white/50" size={32} />
              <p className="text-white/50">No pending friend requests</p>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};
